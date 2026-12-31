import { useEffect, useRef, useState } from "react";
import { diffArrays, diffChars } from "diff";
import { Check, X, Pencil, ArrowRight, Undo2 } from "lucide-react";
import { Item, labels, makeItem, dateKey, refOf } from "../model";
import { Actions } from "../types";
import { Pop } from "../ui";
import { exportText } from "../bridge";
import { restricted } from "../evidence/record";
import { editors8 } from "../edit8";
import { Answer } from "./Answer";
export function ExternalReview({ message }: { message: string }) {
  const [service, operation, endpoint, ...rest] = message.split("\n");
  let rows: [string, unknown][] = [];
  if (service && operation && endpoint && rest.length) {
    try {
      const values = JSON.parse(rest.join("\n"));
      if (!values || Array.isArray(values) || typeof values !== "object") return <pre>{message}</pre>;
      rows = Object.entries(values);
    } catch { return <pre>{message}</pre>; }
    return <>
      <dl className="sendPreview">
        <dt>服务</dt><dd>{service}</dd>
        <dt>操作</dt><dd>{operation}</dd>
        <dt>地址</dt><dd>{endpoint}</dd>
        {rows.map(([key,value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{typeof value==="string" && value.trim() ? value : JSON.stringify(value, null, 2)}</dd>
          </div>
        ))}
      </dl>
      <details className="agentDetails">
        <summary>原始参数</summary>
        <pre>{rest.join("\n")}</pre>
      </details>
    </>;
  }
  if (service && operation && endpoint===undefined)
    return <dl className="sendPreview"><dt>服务</dt><dd>{service}</dd><dt>检索</dt><dd>{operation}</dd></dl>;
  return <pre>{message}</pre>;
}
export type ActionMode = "询问" | "建议" | "执行";
export type Piece = {
  before: string;
  after: string;
  keep: boolean;
  decided?: boolean;
  fixed: boolean;
};
export function chunks(before: string, after: string) {
  const pieces: Piece[] = [];
  const add = (a: string, b: string, fixed = false) =>
    pieces.push({ before: a, after: b, keep: true, fixed });
  const split = (s: string) => s.match(/[^\n]*\n|[^\n]+$/g) || [];
  // An appended paragraph owns its leading separators. Asking for a second
  // decision on the blank line can leave unwanted whitespace after rejection.
  if (before && after.startsWith(before)) {
    const suffix = after.slice(before.length);
    if (/^\r?\n/.test(suffix) && suffix.trim()) {
      add(before, before, true);
      for (const paragraph of suffix.split(/(?=(?:\r?\n){2}[^\r\n])/)) add("", paragraph);
      return pieces;
    }
  }
  if (before.length + after.length > 160000) {
    add(before, after);
    return pieces;
  }
  const parts = diffArrays(split(before), split(after), {
    maxEditLength: 1200,
  });
  if (!parts) {
    add(before, after);
    return pieces;
  }
  for (let i = 0; i < parts.length; i++) {
    const v = parts[i];
    if (!v.added && !v.removed) {
      add(v.value.join(""), v.value.join(""), true);
      continue;
    }
    const left = v.removed ? v.value : [],
      right = v.added ? v.value : parts[i + 1]?.added ? parts[++i].value : [];
    if (Math.max(left.length, right.length) > 100)
      add(left.join(""), right.join(""));
    else
      for (let j = 0; j < Math.max(left.length, right.length); j++)
        add(left[j] || "", right[j] || "");
  }
  return pieces;
}
export function protected8(old: Item | undefined, x: Item) {
  if (!old) return;
  if (old.locked8 || ["snapshot", "run"].includes(old.kind))
    throw Error("该版本已冻结，请另存副本");
  if (
    old.kind === "dataset" &&
    (x.body !== old.body ||
      x.deleted ||
      JSON.stringify(x.files) !== JSON.stringify(old.files))
  )
    throw Error("原始数据受保护，请保留原件并新建派生结果");
  if (old.files?.some((f) => !x.files?.some((t) => t.hash === f.hash)))
    throw Error("请保留原始附件");
}
type Pending = {
  rows: Item[];
  old: Item[];
  pieces: Piece[][];
  resolve: (v: Item[]) => void;
  reject: (e: Error) => void;
  external?: string;
  interrupted?: boolean;
};
function field81(key: string, value: any, items: Item[]) {
  if (value == null || value === "") return "—";
  if (["projectId", "parentId"].includes(key))
    return items.find((x) => x.id === value)?.title || "未关联";
  if (key === "status")
    return (
      (
        {
          todo: "待办",
          done: "已完成",
          doing: "进行中",
          waiting: "等待",
        } as Record<string, string>
      )[value] || value
    );
  return typeof value === "boolean" ? (value ? "是" : "否") : String(value);
}
function Mark({ p }: { p: Piece }) {
  const preview = !p.before && p.after.trim() ? p.after.replace(/^(?:\r?\n)+/, "") : p.after;
  const changes =
    p.before.length + p.after.length < 2500
      ? diffChars(p.before, preview, { maxEditLength: 800 })
      : undefined;
  return (
    <div className="diff8">
      {changes ? (
        changes.map((c, i) =>
          c.added ? (
            <ins key={i}>{c.value}</ins>
          ) : c.removed ? (
            <del key={i}>{c.value}</del>
          ) : (
            <span key={i}>{c.value}</span>
          ),
        )
      ) : (
        <>
          <del>{p.before}</del>
          <ins>{preview}</ins>
        </>
      )}
    </div>
  );
}
export function useReview8(a: Actions) {
  const [review, show] = useState<Pending>(),
    [edit, set] = useState("");
  const pending = useRef<Pending | undefined>(undefined);
  function finish(v?: Item[]) {
    const job = pending.current;
    pending.current = undefined;
    show(undefined);
    set("");
    if (v) job?.resolve(v);
    else job?.reject(Error("已取消，未应用本次建议"));
  }
  useEffect(() => () => pending.current?.reject(Error("会话已关闭")), []);
  function propose(rows: Item[], signal?: AbortSignal, external?: string, interrupted?: boolean) {
    signal?.throwIfAborted();
    if (pending.current) throw Error("请先处理当前修改");
    return new Promise<Item[]>((resolve, reject) => {
      const old = a.items;
      const pieces = rows.map((x) =>
        chunks(old.find((t) => t.id === x.id)?.body || "", x.body || ""),
      );
      const job = { rows, old, pieces, resolve, reject, external, interrupted };
      pending.current = job;
      show(job);
      a.reveal8?.();
      signal?.addEventListener(
        "abort",
        () => {
          if (pending.current === job) finish();
        },
        { once: true },
      );
    });
  }
  function accept() {
    if (!review) return;
    const rows = review.rows.map((x, i) => ({
      ...x,
      body: review.pieces[i].map((p) => (p.keep ? p.after : p.before)).join(""),
    }));
    if (
      rows.length &&
      rows.every((x, i) => {
        const t = review.old.find((t) => t.id === x.id);
        const changed = review.pieces[i].filter((p) => !p.fixed);
        return (
          t &&
          t.body === x.body &&
          t.title === x.title &&
          t.deleted === x.deleted &&
          changed.length &&
          !changed.some((p) => p.keep)
        );
      })
    ) {
      finish();
      return;
    }
    finish(rows);
  }
  const pieces = review?.pieces.flat().filter((p) => !p.fixed) || [];
  const handled = pieces.filter((p) => p.decided).length;
  const remaining = pieces.length - handled;
  const title = review && (
    <div className="bar8 reviewTitle81">
      <strong>{review.external ? "发送至外部工具" : review.interrupted ? "任务中断 · 核对已完成部分" : "审阅修改"}</strong>
      {pieces.length > 0 && (
        <span aria-live="polite">
          {remaining ? "待处理 " + remaining : "已处理"}
        </span>
      )}
    </div>
  );
  const view = review && (
    <section className="review8 stack8" aria-label="审阅修改">
      <div className="scroll8">
        {review.external && <ExternalReview message={review.external} />}
        {review.rows.map((x, i) => {
          const old = review.old.find((t) => t.id === x.id);
          return (
            <section key={x.id}>
              <h4>
                {x.deleted
                  ? "移至回收站"
                  : !old
                    ? "新增"
                    : x.archived
                      ? "归档"
                      : "修改"}{" "}
                · {labels[x.kind]}　{x.title}
              </h4>
              {old && old.title !== x.title && <del>{old.title}</del>}
              {(["design10","results10"] as const).map(k=>x[k]!==old?.[k]&&<div key={k}><strong>{k==="design10"?"实验设计":"结果与讨论"}</strong><p>{x[k]?.startsWith(old?.[k]||"")?x[k].slice((old?.[k]||"").length):x[k]}</p></div>)}
              {x.contacts10?.length!==old?.contacts10?.length&&x.contacts10?.length>0&&<p>沟通记录　{x.contacts10.at(-1).text}</p>}
              {x.links10?.filter((id:string)=>!old?.links10?.includes(id)).map((id:string)=><p key={id}>关联　{[...review.rows,...review.old].find(v=>v.id===id)?.title}</p>)}
              {[
                "status",
                "date",
                "time",
                "endTime",
                "projectId",
                "activity",
                "follow","dueOn","contactTime","waitingFor","priority",
                "tags",
                "parentId",
                "archived",
              ].map((k) =>
                JSON.stringify(old?.[k]) !== JSON.stringify(x[k]) ? (
                  <div className="bar8" key={k}>
                    {
                      (
                        {
                          status: "状态",
                          date: "日期",
                          time: "开始",
                          endTime: "结束",
                          projectId: "项目",
                          activity: "类别",
                          follow:"下次联系",dueOn:"预计交付",contactTime:"提醒时间",waitingFor:"联系人",priority: "优先级",
                          tags: "标签",
                          parentId: "归属",
                          archived: "归档",
                        } as Record<string, string>
                      )[k]
                    }
                    {field81(k, old?.[k], a.items)}
                    <ArrowRight />
                    {field81(k, x[k], [...review.rows, ...a.items])}
                  </div>
                ) : null,
              )}
              {review.pieces[i].map((p, j) => {
                const key = i + "-" + j;
                if (p.fixed) return null;
                const decide = (value?: boolean) => {
                  p.decided = value !== undefined;
                  p.keep = value !== false;
                  if (edit === key) set("");
                  show({ ...review });
                };
                if (p.decided)
                  return (
                    <div className="processed81" key={key}>
                      <span className="outcome81">
                        {p.keep ? <Check /> : <X />}
                        {p.keep ? "已采用" : "已拒绝"}
                      </span>
                      <span className="crop grow">
                        {(p.keep ? p.after : p.before).trim() || "删除此段"}
                      </span>
                      <button
                        title="撤回决定"
                        aria-label="撤回决定"
                        onClick={() => decide()}
                      >
                        <Undo2 />
                      </button>
                    </div>
                  );
                return (
                  <div className="hunk8" key={key}>
                    {edit === key ? (
                      <textarea
                        autoFocus
                        aria-label="修改建议"
                        value={p.after}
                        onChange={(e) => {
                          p.after = e.target.value;
                          p.keep = true;
                          show({ ...review });
                        }}
                      />
                    ) : (
                      <Mark p={p} />
                    )}
                    <div className="bar8 hunkActions81">
                      <button
                        className="icon"
                        aria-label={edit === key ? "完成编辑" : "编辑"}
                        title={edit === key ? "完成编辑" : "编辑"}
                        onClick={() => set(edit === key ? "" : key)}
                      >
                        {edit === key ? <Check /> : <Pencil />}
                      </button>
                      <button
                        className="reject81"
                        onClick={() => decide(false)}
                      >
                        <X />
                        拒绝
                      </button>
                      <button className="adopt81" onClick={() => decide(true)}>
                        <Check />
                        采用
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
      <div className="bar8 reviewFooter81">
        {pieces.length > 0 && (
          <div className="progress81">
            <span>
              已处理 {handled} / {pieces.length}
            </span>
            <div
              role="progressbar"
              aria-label="审阅进度"
              aria-valuenow={handled}
              aria-valuemin={0}
              aria-valuemax={pieces.length}
            >
              <i
                style={{ transform: "scaleX(" + handled / pieces.length + ")" }}
              />
            </div>
          </div>
        )}
        <span className="spacer" />
        <button className="btn ghost81" onClick={() => finish()}>
          取消
        </button>
        <button className="btn primary" onClick={accept}>
          {review.external
            ? "允许本次发送"
            : review.interrupted ? "保存已完成部分" : review.pieces.flat().some((p) => !p.keep)
              ? "应用所选"
              : "全部接受"}
        </button>
      </div>
    </section>
  );
  return { propose, view, title };
}
export type Review8 = ReturnType<typeof useReview8>;
export function Result8({
  forecast,
  text,
  title,
  a,
  target,
  project,
  guard,
  id,
  jobs,
  source,
  rev,
  selection,
}: {
  forecast?: boolean;
  text: string;
  title: string;
  a: Actions;
  target?: Item;
  project?: Item;
  guard: Review8;
  id?: string;
  jobs: ReturnType<typeof import("../Journal").jobsFor>;
  source?: string;
  rev?: number;
  selection?: string;
}) {
  const [job, mark] = useState(id || ""),
    [busy, lock] = useState(false);
  const doc = target && editors8.get(target.id),
    can = !!doc && (!source || source === target?.id);
  const actions = [
    "插入正文",
    "追加至文末",
    "替换选区",
    "生成修订",
    "保存为新版本",
    "创建任务",
    "加入日历",
    "保存为方法",
    "关联至项目",
    "导出",
  ].filter(
    (s) =>
      ![
        "插入正文",
        "替换选区",
        "生成修订",
        "追加至文末",
        "保存为新版本",
      ].includes(s) ||
      (can && !(s === "替换选区" && !selection)),
  );
  async function apply(s: string) {
    if (busy) return;
    lock(true);
    try {
      const ctx = target || project;
      if (s === "导出") {
        if (!ctx || restricted(ctx, a.items))
          throw Error("请先关联到可导出的项目");
        await exportText("AI-" + dateKey() + ".md", text, ctx);
        return;
      }
      const key = crypto.randomUUID(),
        pid = project?.id || target?.projectId;
      let rows: Item[] = [];
      if (["创建任务", "加入日历", "保存为方法", "关联至项目"].includes(s)) {
        if (s === "关联至项目" && !pid) throw Error("请先选择项目");
        const t = {
          ...makeItem(
            s === "保存为方法"
              ? "method"
              : s === "关联至项目"
                ? "note"
                : "task",
            title.slice(0, 80) || "助手记录",
            pid,
          ),
          body: text,
          origin: ctx ? refOf(ctx) : undefined,
        };
        if (s === "加入日历") {
          const owner = target?.kind === "task" && !target.locked8 ? target : t;
          const slot = {
            ...makeItem("event", t.title, pid),
            date: dateKey(),
            parentId: owner.id,
            body: text,
          };
          rows = await guard.propose(owner === t ? [t, slot] : [slot]);
        } else rows = [t];
      } else if (target && doc) {
        const before = await doc.flush();
        if (
          rev &&
          before.rev !== rev &&
          !["追加至文末", "保存为新版本"].includes(s)
        )
          throw Error("原文已更新，请基于当前版本重新审阅");
        let body =
          s === "追加至文末"
            ? [before.body, text].filter(Boolean).join("\n\n")
            : s === "插入正文" || s === "替换选区"
              ? doc.compose(text, s === "替换选区" ? selection : undefined)
              : text;
        const row = { ...before, body };
        protected8(before, row);
        rows =
          s === "生成修订" || s === "替换选区" || s === "保存为新版本"
            ? await guard.propose([row])
            : [row];
      }
      if (!rows.length) return;
      if (
        doc &&
        rows[0].id === target?.id &&
        (await doc.flush()).rev !== rows[0].rev
      )
        throw Error("原文已变化，请重新审阅");
      await a.save(
        rows.map((x) => ({
          ...x,
          aiChange8: { job: key, op: s, source, rev, at: Date.now() },
        })),
        "已" + s,
        key,
      );
      mark(key);
    } catch (e) {
      a.error(e);
    } finally {
      lock(false);
    }
  }
  const primary = id || forecast ? [] : can
    ? [selection ? "替换选区" : "追加至文末", "生成修订"]
    : target?.kind==="reference"?["关联至项目"]
    : target?.kind==="meeting" || /待办清单|行动项|拆解任务/.test(title) ? ["创建任务"]
    : /建议排期|可用时段|安排时间|规划下周/.test(title) ? ["加入日历"] : [];
  return (
    <div className="bar8 result8">
      {forecast && a.route10&&<button onClick={()=>a.route10?.("tasks","计划",project?.id||a.scope10)}>查看计划</button>}
      {primary.map((s) => (
        <button key={s} disabled={busy} onClick={() => void apply(s)}>
          {s==="关联至项目"&&target?.kind==="reference"?"保存笔记":s}
        </button>
      ))}
      <Pop title="更多回答操作" cls="icon" button={<>···</>}>
        {(close) => (
          <div className="menu8">
            {actions
              .filter((t) => !primary.includes(t))
              .map((s) => (
                <button
                  key={s}
                  disabled={busy}
                  onClick={() => {
                    close();
                    void apply(s);
                  }}
                >
                  {s}
                </button>
              ))}
          </div>
        )}
      </Pop>
      {job && job!==id &&
        jobs.some(
          (j) =>
            j.id === job &&
            j.status === "已保存" &&
            j.targets.every((t) =>
              a.items.some((x) => x.id === t.id && x.rev === t.old + 1),
            ),
        ) && (
          <button
            disabled={busy}
            onClick={async () => {
              lock(true);
              try {
                await a.undo8?.(job);
              } finally {
                lock(false);
              }
            }}
          >
            撤销本次操作
          </button>
        )}
    </div>
  );
}
