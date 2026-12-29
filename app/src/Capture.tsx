import { workbook, bibliography } from "./imports";
import { useEffect, useState, useRef } from "react";
import {
  Search,
  ArrowUpRight,
  ArrowRight,
  Paperclip,
  Undo2,
  CalendarClock,
  Bot,
  Plus,
  X,
  Check,
  FileText,
  CornerDownLeft,
} from "lucide-react";
import {
  dateKey,
  Item,
  labels,
  Attachment,
  makeItem,
  searchable,
} from "./model";
import { Modal, Glyph } from "./ui";
import { Actions } from "./types";
import {
  intent,
  localServer,
  plan,
  profile,
  dayOf,
  Proposal,
} from "./commands";
import { readFile, storeFile } from "./bridge";
import { DateInput } from "./DateInput";
import { toast } from "sonner";
type Context = {
  origin: Item;
  file: Attachment;
  data: ReturnType<typeof profile>;
};
type Props = {
  initialFile?: File;
  a: Actions;
  ws: string;
  project?: string;
  last?: Item;
  seed?: Partial<Item>;
  close: () => void;
  ask: (text: string) => void;
  settings: () => void;
  search: boolean;
  undo: () => void;
  focus: (x: Item) => void;
};
const available = Object.keys(labels).filter(
  (k) => !["run", "snapshot","experiment","sample","question","external"].includes(k),
);
const soft = (s: string) => s.toLowerCase().replace(/\s/g, "");
const table = (f: { name: string }) => /\.(csv|tsv)$/i.test(f.name);
const trim = (v: string, n = 100) => v.trim().slice(0, n);
export function Capture({
  initialFile,
  a,
  ws,
  last,
  seed,
  project,
  close,
  ask,
  settings,
  search,
  undo,
  focus,
}: Props) {
  const key = "capture." + ws + "." + (project || "");
  const queue = "pending." + ws + "." + (project || "");
  const [paused, remember] = useState(() => localStorage.getItem(queue));
  function forget() {
    localStorage.removeItem(queue);
    remember(null);
  }
  const [text, set] = useState(() =>
    search || seed || initialFile ? "" : localStorage.getItem(key) || "",
  );
  const [override, adjust] = useState<Proposal>(),
    [busy, work] = useState(false),
    [err, error] = useState(""),
    [cursor, point] = useState(0);
  const [ctx, show] = useState<Context>(),
    [choice, choose] = useState(false),
    [changes, preview] = useState<Item[]>([]),
    [excluded, exclude] = useState<string[]>([]);
  const [pendingFile, hold] = useState<File>(),
    [targets, prompt] = useState<Item[]>([]);
  const file = useRef<HTMLInputElement>(null),
    field = useRef<HTMLTextAreaElement>(null),
    active = useRef(true);
  const q = text.trim();
  const matches = q
    ? a.items.filter((x) => soft(searchable(x)).includes(soft(q))).slice(0, 40)
    : a.items.slice(0, 10);
  const kinds = available.filter(
    (k) => q.startsWith("/") && (labels[k]+(k==="meeting"?"会议":"")).includes(q.slice(1)),
  );
  const primary =
    search &&
    matches.length > 0 &&
    !q.startsWith("/") &&
    !/^(晚|推迟|提前|早|延后|撤销)/.test(q);
  const tables = a.items
    .filter(
      (x) => (!project || x.projectId === project) && x.files?.some(table),
    )
    .flatMap((x) => x.files!.filter(table).map((f) => ({ x, f })));
  let op = override,
    warning = "";
  try {
    if (q && !op) op = intent(q, last, new Date(), seed);
  } catch (e) {
    warning = String(e);
  }
  const keep = () => {
    if (!search && !seed && !initialFile && !ctx) {
      if (q) localStorage.setItem(key, text);
      else localStorage.removeItem(key);
    }
  };
  useEffect(() => {
    keep();
  }, [text]);
  useEffect(() => {
    if (initialFile) void handle(() => receive(initialFile));
    return () => {
      active.current = false;
    };
  }, []);
  function done() {
    if (!search && !seed && !initialFile) localStorage.removeItem(key);
    close();
  }
  function change(t: string) {
    set(t);
    adjust(undefined);
    error("");
    point(0);
    choose(false);
    prompt([]);
    preview([]);
    exclude([]);
  }
  function cancel() {
    if (busy) return;
    if (changes.length) {
      preview([]);
      exclude([]);
      forget();
    } else if (ctx) {
      show(undefined);
      hold(undefined);
      change("");
    } else close();
  }
  const handle = async (fn: () => Promise<void>) => {
    if (busy) return;
    work(true);
    error("");
    try {
      await fn();
    } catch (e) {
      error(String(e));
    } finally {
      work(false);
    }
  };
  const save = async (rows: Item[]) => {
    const chosen = rows.filter((t) => !excluded.includes(t.id));
    if (!chosen.length) throw Error("请先选择变更");
    await a.save(
      chosen,
      chosen.length > 1
        ? "已同步 " + chosen.length + " 项"
        : chosen[0].lead != null
          ? "已保存 · 应用打开时提醒"
          : "已保存 · " + chosen[0].title.slice(0, 30),
    );
    if (changes.length) forget();
    focus(chosen.at(-1)!);
    done();
  };
  async function run(c: Proposal, raw = false) {
    if (c.name === "change_undo") {
      done();
      undo();
      return;
    }
    if (
      c.name === "record_create" &&
      (!c.args.title ||
        !["event", "meeting", "task", "note"].includes(c.args.kind) ||
        (q.includes("\n") && !raw))
    ) {
      done();
      a.create(c.args.kind, {
        ...c.args,
        projectId: c.args.kind === "project" ? undefined : project,
      });
      return;
    }
    if (c.name === "asset_profile") {
      const meetings = tables.filter((t) => t.x.kind === "meeting");
      const list = /组会|会议|讨论/.test(q) ? meetings : tables;
      if (!list.length)
        throw Error("当前范围没有 CSV 或 TSV 附件，可直接拖入表格。");
      if (list.length > 1) {
        choose(true);
        return;
      }
      await inspect(list[0].x, list[0].f);
      return;
    }
    const server = localServer({
      items: a.items,
      project,
      read: readFile,
      review: async (rows, signal) => {
        if (signal.aborted || !active.current) throw Error("已取消");
        await save(rows);
      },
    });
    await server({ jsonrpc: "2.0", id: 1, method: "initialize" });
    const result = await server({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: c.name, arguments: c.args },
    });
    if (result.error) throw Error(result.error.message);
  }
  async function inspect(x: Item, f: Attachment) {
    if (f.size > 2097152) throw Error("预览仅支持 2 MiB 以内的表格");
    const server = localServer({
      items: a.items,
      project,
      read: readFile,
      review: async () => {
        throw Error("仅供读取");
      },
    });
    await server({ jsonrpc: "2.0", id: 1, method: "initialize" });
    const res = await server({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "asset_profile",
        arguments: { id: x.id, rev: x.rev, hash: f.hash },
      },
    });
    if (res.error) throw Error(res.error.message);
    show({ origin: x, file: f, data: JSON.parse(res.result.content[0].text) });
    change("");
    field.current?.focus();
  }
  const [sheets, book] = useState<Awaited<ReturnType<typeof workbook>>>([]);
  const [refs, importRefs] = useState<ReturnType<typeof bibliography>>();
  const original = useRef<File | undefined>(undefined);
  async function receive(f: File, derived = false) {
    if (!derived) {
      original.current = undefined;
      book([]);
      importRefs(undefined);
      hold(undefined);
      show(undefined);
    }
    if (/\.xlsx$/i.test(f.name)) {
      const w = await workbook(f);
      original.current = f;
      book(w);
      return;
    }
    if (/\.(ris|bib)$/i.test(f.name)) {
      if (f.size > 1048576) throw Error("请拆分为 1 MiB 内的小文件");
      const data = bibliography(await f.text(), a.items, project);
      original.current = f;
      importRefs(data);
      exclude([]);
      return;
    }
    if (table(f)) {
      if (f.size > 2097152) throw Error("预览仅支持 2 MiB 以内的表格");
      const meta = { name: f.name, size: f.size, hash: "" };
      show({
        origin: makeItem("note", f.name, project),
        file: meta,
        data: profile(new Uint8Array(await f.arrayBuffer()), meta),
      });
      hold(f);
      change("");
      return;
    }
    const attachment = await storeFile(f);
    a.create(/\.pdf$/i.test(f.name) ? "reference" : "note", {
      title: f.name,
      files: [attachment],
      projectId: project,
      body: q,
    });
  }
  async function write(target?: Item) {
    if (!ctx) return;
    const { origin: x, file: f, data } = ctx;
    if (pendingFile) {
      const saved = await storeFile(pendingFile);
      await save([
        {
          ...x,
          files: original.current
            ? [saved, await storeFile(original.current)]
            : [saved],
          body: data.summary,
        },
      ]);
      return;
    }
    if (!["meeting", "note", "task"].includes(x.kind))
      throw Error("请将该表带入独立分析，或在记录、讨论和任务中写回概况");
    const date = /只整理|不改日期|不改期/.test(q) ? undefined : dayOf(q);
    if (date && !target) {
      const tasks = a.items.filter(
        (t) =>
          t.projectId === x.projectId &&
          t.kind === "task" &&
          t.origin?.id === x.id &&
          t.status !== "done",
      );
      if (!tasks.length) throw Error("没有关联待办，请先从纪要选句转为任务");
      if (tasks.length > 1) {
        prompt(tasks);
        return;
      }
      target = tasks[0];
    }
    const revised = plan(
      "record_append",
      {
        id: x.id,
        rev: x.rev,
        body: "### 缺失概况 · 来源 v" + x.rev + "\n" + data.summary,
      },
      a.items,
      project,
    )[0];
    revised.profiles = [
      ...(x.profiles || []),
      {
        file: f,
        source: x.id,
        rev: x.rev,
        columns: data.columns,
        rows: data.count,
        rule: "empty/NA/N/A/null/NaN",
      },
    ];
    const changes = [revised];
    if (target && date) {
      if (!target.date && target.plan) throw Error("请在准备与排程中修改");
      changes.push(
        target.date
          ? plan(
              "calendar_reschedule",
              { id: target.id, rev: target.rev, date },
              a.items,
              project,
            )[0]
          : { ...target, date },
      );
    }
    const task = changes[1];
    const proposal = JSON.stringify({
      id: x.id,
      rev: x.rev,
      hash: f.hash,
      task: task ? { id: task.id, rev: task.rev, date: task.date } : null,
    });
    localStorage.setItem(queue, proposal);
    remember(proposal);
    preview(changes);
    prompt([]);
  }
  const viaDesk =
    !ctx &&
    !search &&
    !seed &&
    /^(?:工作区概览|打开|列出待办|汇总项目|完成任务|生成计划|查附件|查看历史|检查论文|运行分析|检查准备|提取模板|复算|今天的空档|读取|归档项目|置顶项目|查看批注)|^(新建|创建).+；/.test(
      q,
    );
  function enter() {
    if (sheets.length || refs) return;
    if (viaDesk && !changes.length) {
      ask(q);
      return;
    }
    if (changes.length) return handle(() => save(changes));
    if (ctx) return handle(() => write());
    if (choice || (warning && !cursor)) return;
    if (q.startsWith("/") && kinds.length) {
      done();
      a.create(kinds[cursor] || kinds[0]);
      return;
    }
    const found = matches[cursor - (primary ? 0 : 1)];
    if (found && (primary || cursor > 0)) {
      a.open(found);
      return;
    }
    if (op) void handle(() => run(op!));
    else if (!q) {
      done();
      a.create(seed ? "event" : "note", seed);
    }
  }
  async function resume() {
    const p = JSON.parse(paused!);
    const x = a.items.find((t) => t.id === p.id && t.rev === p.rev);
    const f = x?.files?.find((f) => f.hash === p.hash);
    const t =
      p.task &&
      a.items.find(
        (y) =>
          y.id === p.task.id && y.rev === p.task.rev && y.origin?.id === p.id,
      );
    if (!x || !f || (p.task && !t)) {
      forget();
      throw Error("来源或待办版本已变化，请重新选择表格");
    }
    await inspect(x, f);
    change(t ? "写回纪要并改期到 " + p.task.date : "写回纪要");
  }
  async function analyze() {
    if (!ctx) return;
    const f = pendingFile ? await storeFile(pendingFile) : ctx.file;
    const draft = {
      ...makeItem("analysis", ctx.file.name + " · 分析", ctx.origin.projectId),
      files: original.current ? [f, await storeFile(original.current)] : [f],
      origin: ctx.origin.rev
        ? { id: ctx.origin.id, rev: ctx.origin.rev }
        : undefined,
    };
    await a.save([draft], "已登记分析输入");
    done();
    a.open(draft);
  }
  const view = ctx?.data;
  return (
    <Modal cls="capture" label="统一输入" onClose={cancel}>
      <div className="row captureLine">
        <Search size={19} />
        <textarea
          data-focus
          data-command
          ref={field}
          aria-label="统一输入"
          rows={Math.min(5, text.split("\n").length)}
          value={text}
          disabled={busy || !!changes.length}
          placeholder={
            ctx
              ? "写回纪要，或同时把核对任务改到下周一"
              : search
                ? "搜索标题、正文、附件或输入命令"
                : "记一笔，安排日程，或输入 / 选择工具"
          }
          onChange={(e) => change(e.target.value)}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              const f = e.clipboardData.files[0];
              void handle(() => receive(f));
            }
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              enter();
            }
            if (
              ["ArrowDown", "ArrowUp"].includes(e.key) &&
              !text.includes("\n")
            ) {
              e.preventDefault();
              const n = kinds.length || matches.length + (primary ? 0 : 1);
              point(
                (cursor + (e.key === "ArrowDown" ? 1 : -1) + n) %
                  Math.max(n, 1),
              );
            }
          }}
        />
        <button className="icon" onClick={cancel} aria-label="关闭">
          <X size={16} />
        </button>
      </div>
      <div
        className="scroll captureBody"
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f && !busy) void handle(() => receive(f));
        }}
        onDragOver={(e) => e.preventDefault()}
      >
        {paused && !ctx && !initialFile && (
          <div className="row pending">
            <span className="grow">有一项表格写回尚未提交</span>
            <button className="btn" onClick={() => void handle(resume)}>
              继续核对
            </button>
            <button className="btn" onClick={forget}>
              丢弃
            </button>
          </div>
        )}
        {err || warning ? <p className="notice">{err || warning}</p> : null}
        {sheets.length ? (
          <>
            <h3>选择工作表</h3>
            <details className="compact12"><summary>原工作簿 + CSV</summary>仅取已保存的值，日期可能是序列号。公式和样式不参与计算。</details>
            {sheets.map((t) => (
              <button
                key={t.path}
                disabled={busy}
                className="cmdRow"
                onClick={() =>
                  void handle(async () => {
                    await receive(t.csv(), true);
                    book([]);
                  })
                }
              >
                {t.name}
              </button>
            ))}
          </>
        ) : refs ? (
          <>
            <h3>
              导入题录 · {refs.result.length} 条 · 跳过 {refs.skipped}{" "}
              条重复或缺标题项
            </h3>
            {refs.result.map((r) => (
              <label key={r.id} className="cmdRow">
                <input
                  type="checkbox"
                  checked={!excluded.includes(r.id)}
                  onChange={(e) =>
                    exclude(
                      e.target.checked
                        ? excluded.filter((id) => id !== r.id)
                        : [...excluded, r.id],
                    )
                  }
                />
                {r.title}
                <small>{r.doi}</small>
              </label>
            ))}
            <button
              className="btn primary"
              disabled={busy || refs.result.length === excluded.length}
              onClick={() =>
                void handle(async () => {
                  const f = await storeFile(original.current!);
                  await save(refs.result.map((t) => ({ ...t, files: [f] })));
                })
              }
            >
              导入所选题录
            </button>
          </>
        ) : changes.length ? (
          <>
            <h3>确认变更</h3>
            {changes.map((t) => (
              <label className="cmdRow" key={t.id}>
                <input
                  type="checkbox"
                  checked={!excluded.includes(t.id)}
                  onChange={(e) =>
                    exclude(
                      e.target.checked
                        ? excluded.filter((i) => i !== t.id)
                        : [...excluded, t.id],
                    )
                  }
                />
                {t.title} · v{t.rev}{" "}
                <small>
                  {t.id === ctx?.origin.id
                    ? "追加本次缺失概况"
                    : (a.items.find((i) => i.id === t.id)?.date || "未排期") +
                      " → " +
                      t.date}
                </small>
              </label>
            ))}
            <div className="row">
              <button disabled={busy} className="btn primary" onClick={enter}>
                确认并保存
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  if (!search && !seed) localStorage.removeItem(key);
                  close();
                }}
              >
                稍后继续
              </button>
              <button className="btn" disabled={busy} onClick={cancel}>
                取消变更
              </button>
            </div>
          </>
        ) : ctx && view ? (
          <>
            <div className="cmdRow">
              <FileText />
              {ctx.file.name}
              <small>
                {ctx.origin.rev ? "v" + ctx.origin.rev : "仅预览"} ·{" "}
                {view.count} 行
              </small>
              {ctx.origin.rev > 0 && (
                <button className="btn" onClick={() => a.open(ctx.origin)}>
                  打开原文
                </button>
              )}
            </div>
            <div className="sheet">
              <table>
                <thead>
                  <tr>
                    {view.columns.map((c) => (
                      <th key={c.name}>
                        {c.name}
                        <br />
                        <small>缺失 {c.missing}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {view.sample.map((r) => (
                    <tr key={r.line}>
                      {view.columns.map((c, i) => (
                        <td key={c.name}>{r.cells[i]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details className="compact12"><summary>前 8 行 · 全表统计</summary>空白、NA、N/A、null 和 NaN 计为缺失，保留零值。</details>
            {targets.map((t) => (
              <button
                className="cmdRow"
                key={t.id}
                onClick={() => void handle(() => write(t))}
              >
                {t.title}
              </button>
            ))}
            <button className="btn primary" disabled={busy} onClick={enter}>
              {pendingFile ? "复制入库并保存概况" : "预览写回变更"}
            </button>{" "}
            <button
              className="btn"
              disabled={busy}
              onClick={() => void handle(analyze)}
            >
              带入独立分析
            </button>
          </>
        ) : choice ? (
          tables.map(({ x, f }) => (
            <button
              className="cmdRow"
              key={x.id + f.hash}
              onClick={() => void handle(() => inspect(x, f))}
            >
              {x.title} · {f.name}
              <small>
                {a.projects.find((t) => t.id === x.projectId)?.title} v{x.rev}
              </small>
            </button>
          ))
        ) : kinds.length ? (
          <div className="kindGrid">
            {kinds.map((k, i) => (
              <button
                className={i === cursor ? "hot" : ""}
                key={k}
                onClick={() => {
                  done();
                  a.create(k);
                }}
              >
                <Glyph kind={k} />
                {labels[k]}
              </button>
            ))}
          </div>
        ) : (
          <>
            {op && (
              <>
                <button
                  disabled={busy}
                  className={"cmdRow " + (!primary && !cursor ? "hot" : "")}
                  onClick={() => void handle(() => run(op!))}
                >
                  <ArrowRight />
                  <b>{viaDesk ? "在工作台规划" : op.label}</b>
                  <small>{op.args.title}</small>
                  <CornerDownLeft />
                </button>
                {op.args.date && (
                  <div className="row tweaks">
                    <DateInput
                      type="date"
                      value={op.args.date}
                      onChange={(e) =>
                        adjust({
                          ...op!,
                          args: { ...op!.args, date: e.target.value },
                          label: "按调整后的时间保存",
                        })
                      }
                    />
                    <DateInput
                      type="time"
                      value={op.args.time || ""}
                      onChange={(e) =>
                        adjust({
                          ...op!,
                          args: {
                            ...op!.args,
                            time: e.target.value,
                            endTime: undefined,
                          },
                          label: "按调整后的时间保存",
                        })
                      }
                    />
                    {op.args.lead != null && (
                      <button
                        onClick={() =>
                          adjust({
                            ...op!,
                            args: { ...op!.args, lead: undefined },
                            label: "保存日程",
                          })
                        }
                      >
                        取消提醒
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
            {!q && (
              <div className="row shortcuts">
                <button
                  className="btn"
                  onClick={() => {
                    done();
                    a.create(seed ? "event" : "note", seed);
                  }}
                >
                  <Plus />
                  {seed ? "详细日程" : "空白记录"}
                </button>
                {!seed&&<button className="btn" onClick={()=>a.create("idea",{body:q})}>随手记</button>}
                <button
                  className="btn"
                  onClick={() => {
                    change("/");
                    field.current?.focus();
                  }}
                >
                  全部类型
                </button>
                <button className="btn" onClick={settings}>
                  设置
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    close();
                    undo();
                  }}
                >
                  <Undo2 />
                  撤销
                </button>
              </div>
            )}
            {matches.length > 0 && (
              <div className="cue">{q ? "搜索结果" : "最近打开与编辑"}</div>
            )}
            {matches.map((x, i) => (
              <button
                key={x.id}
                className={
                  "cmdRow " + (i === cursor - (primary ? 0 : 1) ? "hot" : "")
                }
                ref={(el) => {
                  if (el?.classList.contains("hot"))
                    el.scrollIntoView({ block: "nearest" });
                }}
                onClick={() => a.open(x)}
              >
                <Glyph kind={x.kind} />
                <b>{x.title}</b>
                <small>
                  {trim(
                    x.body
                      .split("\n")
                      .find((s) => q && soft(s).includes(soft(q))) ||
                      x.files?.map((f) => f.name).join(" ") ||
                      x.body,
                    65,
                  )}
                </small>
                <span>{labels[x.kind]}</span>
              </button>
            ))}
          </>
        )}
      </div>
      <div className="row captureFoot">
        <input
          ref={file}
          type="file"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handle(() => receive(f));
            e.target.value = "";
          }}
        />
        <button disabled={busy} onClick={() => file.current?.click()}>
          <Paperclip />
          选择文件
        </button>
        <button onClick={() => ask(q)}>
          <Bot />
          研究助手
        </button>
        <span className="spacer" />
        {q && !ctx && (
          <button
            onClick={() =>
              void handle(() =>
                run(
                  {
                    name: "record_create",
                    args: {
                      kind: "note",
                      title: trim(q.split("\n")[0]),
                      body: q,
                    },
                    label: "",
                  },
                  true,
                ),
              )
            }
          >
            按原文保存
          </button>
        )}
        <kbd>Esc</kbd>
      </div>
    </Modal>
  );
}
