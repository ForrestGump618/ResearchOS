import {resultLabel,why} from "./results";
import { lazy, Suspense, useLayoutEffect } from "react";
import { Relations } from "./RelationPanel";
import { finalize } from "./relations";
const RichBody = lazy(() => import("./RichBody"));
import { TaskParts, Fold } from "./TaskParts";
import { related, normalize, child, checks } from "./tasks";
import { MoreHorizontal, Orbit } from "lucide-react";
import { Reader } from "./Reader";
import { readFile as asset } from "./bridge";
import { dayOf } from "./commands";
import { Select } from "./Select";
import { useEffect, useRef, useState } from "react";
import { useDropzone } from "react-dropzone";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import {
  AlignLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  History,
  LockKeyhole,
  NotebookPen,
  Paperclip,
  Plus,
  RotateCcw,
  Trash2,
  X,
  CalendarDays,
  FileCheck2,
  Link2,
  BookOpen,
} from "lucide-react";
import {
  Item,
  Attachment,
  labels,
  plannable,
  statuses,
  colors,
  refOf,
  makeItem,
  actionFor,
  frozen,
  labKind,
  dateKey,
} from "./model";
import { Glyph, IconBtn, Modal, Pop } from "./ui";
import { Planning, repeatItem, prepareSave } from "./planning";
import { restricted as locked } from "./evidence/record";
import { draftWrite } from "./drafts";
import { DateInput } from "./DateInput";
import { Evidence, Frozen } from "./evidence";
import { history, storeFile, exportFile, exportText, load } from "./bridge";
import type { Actions } from "./types";

type Props = {
  a: Actions;
  initial: Item;
  close: () => void;
  after: (x: Item) => void;
};
const stamp = (iso: string) =>
  new Date(iso).toLocaleString("zh-CN", { hour12: false });
const size = (f: Attachment) =>
  f.size < 1024 ? f.size + " B" : (f.size / 1024).toFixed(1) + " KiB";
function Photo({ file }: { file: Attachment }) {
  const [url, set] = useState(""),
    [large, enlarge] = useState(false);
  useEffect(() => {
    let live = true,
      path = "";
    asset(file.hash)
      .then((bytes) => {
        if (live) {
          path = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
          set(path);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
      if (path) URL.revokeObjectURL(path);
    };
  }, [file.hash]);
  return url ? (
    <>
      <button
        onClick={() => enlarge(true)}
        className="thumb"
        aria-label="查看图片"
      >
        <img src={url} alt={file.name} />
      </button>
      {large && (
        <Modal label="图片预览" cls="photoView" onClose={() => enlarge(false)}>
          <button onClick={() => enlarge(false)}>
            <img src={url} alt={file.name} />
          </button>
        </Modal>
      )}
    </>
  ) : null;
}
function Files({
  a,
  handoff,
  x,
  onChange,
  fail,
  restricted,
  busy,
  setBusy,
}: {
  x: Item;
  a: Actions;
  handoff: (question: string, ctx: import("./types").PdfHandoff) => void;
  onChange: (patch: Partial<Item>) => void;
  fail: (s: string) => void;
  restricted: boolean;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const files = x.files || [];
  async function attach(list: File[]) {
    fail("");
    setBusy(true);
    try {
      const copy = [...files];
      for (const file of list) {
        const entry = await storeFile(file);
        if (entry.duplicate || copy.some((f) => f.hash === entry.hash))
          toast("已复用相同文件");
        if (!copy.some((f) => f.hash === entry.hash)) copy.push(entry);
      }
      onChange({ files: copy });
    } catch (e) {
      fail(String(e));
    } finally {
      setBusy(false);
    }
  }
  const drop = useDropzone({
    onDropAccepted: attach,
    disabled: busy,
    noClick: true,
    noKeyboard: true,
  });
  return (
    <div
      className={"fileArea " + (drop.isDragActive ? "over" : "")}
      {...drop.getRootProps()}
    >
      <input {...drop.getInputProps()} />
      {files.map((f) => (
        <div className="row fileItem" key={f.hash}>
          {/\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name) && f.size < 12582912 ? (
            <Photo file={f} />
          ) : (
            <Paperclip size={14} />
          )}
          <span className="grow" title={f.hash}>
            {f.name}
          </span>
          <small>{size(f)}</small>
          {/\.pdf$/i.test(f.name) && (
            <Reader
              a={a}
              handoff={handoff}
              x={x}
              allowExport={!restricted}
              needsSave={
                !x.rev ||
                !a.items.find((t) => t.id === x.id && t.rev === x.rev) ||
                restricted
              }
              file={f}
              change={onChange}
            />
          )}
          {!restricted && (
            <IconBtn
              title="导出原件"
              onClick={() =>
                exportFile(f, x)
                  .then((p) => p && toast("原件已导出"))
                  .catch((e) => fail(String(e)))
              }
            >
              <Download />
            </IconBtn>
          )}
          {f.hash !== x.lab?.source?.hash && (
            <IconBtn
              title="移除关联"
              onClick={() =>
                onChange({ files: files.filter((y) => y.hash !== f.hash) })
              }
            >
              <X />
            </IconBtn>
          )}
        </div>
      ))}
      <button type="button" onClick={drop.open} disabled={busy}>
        <Paperclip />
        添加附件或拖到这里
      </button>
    </div>
  );
}
function Compare({ left, right }: { left: Item; right: Item }) {
  return (
    <div className="compare">
      {[left, right].map((x, i) => (
        <section key={i}>
          <small>
            {["历史 / 磁盘版本", "当前草稿"][i]} · v{x.rev}
          </small>
          <h3>{x.title}</h3>
          <pre>{x.body}</pre>
          <details>
            <summary>结构字段</summary>
            <pre>
              {JSON.stringify(
                { ...x, body: undefined, title: undefined },
                null,
                2,
              )}
            </pre>
          </details>
        </section>
      ))}
    </div>
  );
}
export function Editor({ a, initial, close, after }: Props) {
  const [x, set] = useState(() => normalize(initial)),
    [tab, view] = useState(initial.kind === "snapshot" ? "冻结稿" : "正文"),
    [preview, render] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [question, ask] = useState(""),
    [conflict, clash] = useState<Item>(),
    [versions, versionsSet] = useState<Item[]>([]),
    [past, compare] = useState<Item>(),
    [selected, select] = useState(""),
    [expanded, expand] = useState(
      (!["task", "meeting"].includes(initial.kind) && !!initial.date) ||
        initial.kind === "event" ||
        initial.kind === "delivery",
    );
  const body = useRef<HTMLTextAreaElement>(null),
    editTitle = useRef<HTMLInputElement>(null);
  const { items, projects } = a,
    k = x.kind,
    existing = !!x.rev,
    readOnly = frozen(x),
    project = k === "project",
    task = k === "task",
    plan = plannable(x) || task,
    research =
      plan ||
      [
        "method",
        "paper",
        "reference",
        "sample",
        "idea",
        "sourcefile",
        "question",
        "external",
        "note",
        "dataset",
      ].includes(k);
  const restricted = locked(initial, items) || locked(x, items);
  const dirty = JSON.stringify(initial) !== JSON.stringify(x);
  const [draftState, mark] = useState("");
  const queued = useRef(0);
  useEffect(() => {
    if (!dirty || readOnly || busy) return;
    mark("编辑中");
    queued.current = window.setTimeout(() => {
      void draftWrite(x)
        .then(() => mark("本机草稿"))
        .catch((e) => fail("草稿保存失败 · " + String(e)));
    }, 650);
    return () => clearTimeout(queued.current);
  }, [x, busy]);
  async function clearDraft() {
    clearTimeout(queued.current);
    try {
      await draftWrite(initial, true);
    } catch (e) {
      toast.error("清理草稿失败 · " + String(e));
    }
  }
  const patch = (p: Partial<Item>) => {
    set((o) => ({ ...o, ...p }));
    fail("");
    ask("");
  };
  async function ingest(list: File[]) {
    if (busy) return;
    lock(true);
    try {
      const entries = [...(x.files || [])];
      for (const f of list) {
        const asset = await storeFile(f);
        if (!entries.some((i) => i.hash === asset.hash)) entries.push(asset);
      }
      patch({ files: entries });
    } catch (e) {
      fail(String(e));
    } finally {
      lock(false);
    }
  }
  const cancel = () => {
    if (busy) return;
    if (question) {
      ask("");
      return;
    }
    if (dirty && !readOnly) {
      ask("discard");
      return;
    }
    close();
  };
  const changeKind = (kind: string) => {
    const data: Item = {
      ...makeItem(kind, x.title, kind === "project" ? undefined : x.projectId),
      id: x.id,
      body: x.body,
      files: x.files,
    };
    if (kind === "project")
      data.color = colors[projects.length % colors.length];
    if (kind === "event" || kind === "meeting") data.date = x.date || dateKey();
    if (kind === "task" && x.kind === "event") data.date = x.date;
    set(data);
    expand(!!data.date || kind === "delivery");
    view("正文");
    fail("");
    editTitle.current?.focus();
  };
  const links = related(x, items);
  const [insertMenu, toggleInsert] = useState(false);
  const [imagePicker, showImages] = useState(false);
  const images = (x.files || []).filter(
    (f) => /\.(png|jpe?g|gif|webp)$/i.test(f.name) && f.size < 12582912,
  );

  const [modules, parts] = useState<string[]>(() => [
    ...(checks(initial).length || initial.prepDraft ? ["准备事项"] : []),
    ...(initial.draftChildren?.some((t: Item) => t.parentId) ? ["子任务"] : []),
    ...(initial.remindAt ? ["提醒"] : []),
    ...(initial.waitingFor ||
    initial.expectedOn ||
    initial.nextStep ||
    initial.follow
      ? ["等待与跟进"]
      : []),
    ...(initial.outcome ||
    initial.draftChildren?.some((t: Item) => t.artifactOf)
      ? ["结果与产出"]
      : []),
    ...(initial.files?.length ? ["附件"] : []),
  ]);
  const [at, mention] = useState(false);
  function remove(n: string) {
    parts((s) => s.filter((v) => v !== n));
    mention(false);
  }
  function add(n: string) {
    if (n === "时间安排") {
      document.querySelector(".editor .editorBody")?.scrollTo({ top: 0 });
    }
    if (n === "时间安排") {
      expand(true);
      return;
    }
    if (n === "方法引用" && x.methodId) mention(false);
    if (n === "附件" || n === "结果与产出" || n === "子任务") {
      if (n === "子任务" && !x.draftChildren?.some((t: Item) => t.parentId))
        patch({ draftChildren: [...(x.draftChildren || []), child(x, "")] });
    }
    parts((s) => [
      ...s.filter(
        (t) => t !== n && !["引用对象", "方法引用", "资源引用"].includes(t),
      ),
      n,
    ]);
    requestAnimationFrame(() => {
      const inner = document.querySelector<HTMLElement>(".editor .editorBody");
      const el =
        n === "附件"
          ? inner?.querySelector(".fileArea")
          : Array.from(inner?.querySelectorAll(".leafHeading") || [])
              .find((t) => t.textContent === n)
              ?.closest(".leafPart");
      if (inner && el) {
        const top =
          el.getBoundingClientRect().top - inner.getBoundingClientRect().top;
        if (top + el.clientHeight > inner.clientHeight || top < 0)
          inner.scrollTop +=
            top - Math.max(0, inner.clientHeight - el.clientHeight - 56);
      }
    });
  }
  const [cmd, showCmd] = useState(false);
  const richInsert = useRef<
    ((v: string, replace: boolean) => void) | undefined
  >(undefined);
  const [rich, formatRich] = useState(
    () =>
      initial.kind !== "project" &&
      !/!\[|<\/?[A-Za-z]|^---\r?\n|\$\$|^\[\^/m.test(initial.body),
  );
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || rich) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
  }, [x.body, rich, preview, tab]);
  const insert = (v: string, replaceAt = false) => {
    if (rich && richInsert.current && !v.startsWith("![")) {
      richInsert.current(v, cmd || replaceAt);
      showCmd(false);
      toggleInsert(false);
      return;
    }
    if (rich) {
      formatRich(false);
      patch({ body: x.body + "\n" + v });
      return;
    }
    const el = body.current;
    if (!el) return;
    const start = Math.max(0, el.selectionStart - (cmd || replaceAt ? 1 : 0));
    patch({ body: x.body.slice(0, start) + v + x.body.slice(el.selectionEnd) });
    showCmd(false);
    toggleInsert(false);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + v.length;
    });
  };
  const title =
    x.title.trim() ||
    x.body
      .trim()
      .split(/\r?\n/)[0]
      .replace(/^#+\s*/, "")
      .slice(0, 80);
  function navigate(next: Item, edit = false) {
    if (dirty) {
      fail("请先保存当前修改，再打开其他记录");
      return;
    }
    if (edit) a.edit(next);
    else a.open(next);
  }
  async function save(
    confirmed = false,
    send?: { question: string; ctx: import("./types").PdfHandoff },
  ) {
    if (busy || readOnly) return;
    fail("");
    if (!title || ((task || project) && !x.title.trim())) {
      fail(
        project
          ? "请填写项目名称"
          : task
            ? "请填写任务标题"
            : "写下标题或一行记录即可保存",
      );
      editTitle.current?.focus();
      return;
    }
    if (
      (x.time && x.endTime && x.time >= x.endTime) ||
      (x.endTime && !x.time)
    ) {
      fail("结束时间应晚于开始时间");
      return;
    }
    if (x.dueOn && x.date && x.dueOn < x.date) {
      fail("截止日期应在开始日当天或之后");
      return;
    }
    if (x.through && (!x.date || x.through < x.date)) {
      fail("周期末日需在开始日当天或之后");
      return;
    }
    if (x.time && !x.date) {
      fail("指定时间时请选择日期");
      return;
    }
    if (
      existing &&
      initial.fixed &&
      (x.time !== initial.time ||
        x.date !== initial.date ||
        x.endTime !== initial.endTime ||
        !x.fixed) &&
      !confirmed
    ) {
      ask("fixed");
      return;
    }
    if (
      existing &&
      initial.restricted &&
      !x.restricted &&
      project &&
      !confirmed
    ) {
      ask("unrestrict");
      return;
    }
    if (
      k === "reference" &&
      items.some(
        (t) =>
          t.id !== x.id &&
          t.kind === "reference" &&
          t.projectId === x.projectId &&
          ((x.doi && t.doi?.toLowerCase() === x.doi.toLowerCase()) ||
            (x.pmid && t.pmid === x.pmid)),
      )
    ) {
      fail("项目内已有相同 DOI 或 PMID，请搜索原文献并补充版本");
      return;
    }
    if (
      initial.projectId &&
      x.projectId !== initial.projectId &&
      projects.find((p) => p.id === initial.projectId)?.restricted
    ) {
      fail("受限项目内的记录保留原有归属");
      return;
    }
    lock(true);
    try {
      const { draftChildren, prepDraft, ...base } = x;
      const data: Item = {
        ...finalize(base, items),
        title,
        ...(prepDraft?.trim()
          ? {
              checklist: [
                ...checks(x),
                { id: crypto.randomUUID(), text: prepDraft.trim() },
              ],
            }
          : {}),
      };
      const children = (draftChildren || [])
        .filter((t: Item) => t.title.trim())
        .map((t: Item) => ({
          ...t,
          projectId: x.projectId,
          origin: { ...refOf(data), rev: data.rev + 1 },
        }));
      if (
        data.lead != null &&
        (!Number.isInteger(data.lead) ||
          data.lead < 0 ||
          data.lead > 10080 ||
          !data.time)
      )
        throw Error("提前提醒需指定开始时间和 0 至 10080 分钟");

      await a.save(
        [...prepareSave(data, items), ...children],
        existing ? "修改已保存" : "已创建" + labels[k],
      );
      await clearDraft();
      if (send)
        a.agent?.(send.question, { ...data, rev: data.rev + 1 }, send.ctx);
      else after(data);
    } catch (e) {
      fail(String(e));
      if (String(e).includes("CONFLICT")) {
        try {
          const disk = (await load()).items.find((t) => t.id === x.id);
          clash(disk);
        } catch (ex) {
          fail(String(ex));
        }
      }
    } finally {
      lock(false);
      ask("");
    }
  }
  const latestSave = useRef(save);
  latestSave.current = save;
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelectorAll("[data-modal]").length > 1) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "s" || e.key === "Enter") &&
        !e.isComposing
      ) {
        e.preventDefault();
        void latestSave.current();
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  async function historyTab() {
    try {
      const h = await history(x.id);
      versionsSet(h);
      compare(h.find((v) => v.rev !== x.rev) || h[0]);
    } catch (e) {
      fail(String(e));
    }
  }
  const metadata = (
    {
      reference: [
        ["doi", "DOI"],
        ["pmid", "PMID"],
      ],
      paper: [
        ["journal", "目标期刊"],
        ["date", "目标投稿日", "date"],
      ],
      external: [
        ["jobId", "作业号"],
        ["platform", "平台或环境"],
        ["params", "参数与输入"],
        ["log", "日志位置"],
        ["stage", "实际状态"],
        ["missing", "复算还需要什么"],
      ],
      sample: [
        ["identifier", "样本标识"],
        ["unitId", "独立来源"],
        ["location", "位置"],
        ["batch", "批次"],
        ["quantity", "余量"],
        ["unit", "单位"],
      ],
    } as Record<string, string[][]>
  )[k];
  const openAction = () => {
    const line =
      selected || x.body.trim().split("\n").at(-1)?.trim() || x.title;
    const next = actionFor(x, line, items);
    if (!next.rev) {
      try {
        next.date = dayOf(line);
      } catch {}
    }
    navigate(next, !next.rev);
  };
  async function trash() {
    lock(true);
    try {
      await a.save([{ ...initial, deleted: true }], "已移至回收站");
      await clearDraft();
      close();
    } catch (e) {
      fail(String(e));
      ask("");
    } finally {
      lock(false);
    }
  }
  function footer() {
    if (question)
      return (
        <footer className="row confirm">
          <span className="grow">
            {
              {
                discard: "这次编辑尚未提交",
                trash: "移至回收站？"+(items.some(t=>t.analysisId===x.id)?"将保留 "+items.filter(t=>t.analysisId===x.id).length+" 次冻结运行，来源需恢复后查看。":""),
                fixed:
                  "锁定时间，防止误拖将变更为 " +
                  (x.date || "未定") +
                  " " +
                  (x.time || ""),
                restore: "将旧版载入草稿，保存后生成新版本。",
                unrestrict: "解除限制后，项目中的原件将允许本地导出。",
              }[question]
            }
          </span>
          {question === "discard" && (
            <button
              className="btn"
              onClick={() => {
                clearTimeout(queued.current);
                void draftWrite(x)
                  .then(close)
                  .catch((e) => fail(String(e)));
              }}
            >
              保留草稿
            </button>
          )}
          <button className="btn" onClick={() => ask("")}>
            {question==="discard"?"继续编辑":"返回"}
          </button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => {
              if (question === "discard") {
                void clearDraft();
                close();
              } else if (question === "trash") void trash();
              else if (question === "restore" && past) {
                set({ ...past, rev: x.rev, deleted: false });
                ask("");
                view("正文");
              } else void save(true);
            }}
          >
            {question === "discard" ? "丢弃草稿" : "确认"}
          </button>
        </footer>
      );
    return (
      <footer className="row">
        {existing && !project && !readOnly && (
          <IconBtn title="移至回收站" onClick={() => ask("trash")}>
            <Trash2 />
          </IconBtn>
        )}
        {existing && k === "method" && (
          <button
            className="btn"
            onClick={() =>
              navigate(
                {
                  ...repeatItem(x),
                  kind: "task",
                  body: x.body,
                  methodId: x.id,
                },
                true,
              )
            }
          >
            <BookOpen />
            套用到任务
          </button>
        )}
        {existing &&
          ["meeting", "note", "question", "reference", "paper"].includes(k) && (
            <button className="btn" onClick={openAction}>
              <FileCheck2 />
              {selected ? "选区转任务" : "转为任务"}
            </button>
          )}
        {existing && k === "project" && (
          <button
            className="btn"
            onClick={() => patch({ archived: !x.archived })}
          >
            {x.archived ? "恢复项目" : "归档项目"}
          </button>
        )}
        {existing &&
          !project &&
          !readOnly &&
          !restricted &&
          !dirty &&
          k !== "paper" && (
            <IconBtn
              title="导出 Markdown 正文"
              onClick={() =>
                exportText(x.title + ".md", "# " + x.title + "\n\n" + x.body, x)
                  .then((p) => p && toast("正文已导出"))
                  .catch((e) => fail(String(e)))
              }
            >
              <Download />
            </IconBtn>
          )}
        <div className="spacer" />
        {restricted && <LockKeyhole size={15} aria-label="受限项目" />}
        <button className="btn" onClick={cancel}>
          {readOnly ? "关闭" : "取消"}
        </button>
        {!readOnly && (
          <button
            className="btn primary"
            disabled={busy || !!conflict}
            onClick={() => save()}
          >
            {existing ? <Check /> : <Plus />}
            {busy
              ? "处理中…"
              : existing
                ? "保存"
                : labKind(x)
                  ? "创建并打开"
                  : task
                    ? "创建任务"
                    : project
                      ? "创建项目"
                      : "创建"}
          </button>
        )}
      </footer>
    );
  }
  return (
    <Modal
      onClose={cancel}
      label={existing ? labels[k] : "新建"}
      cls={
        "editor column leafEditor " +
        (task ? "leafTask " : project ? "leafProject " : "") +
        (existing || tab !== "正文" || (expanded && k === "experiment")
          ? "wide"
          : "")
      }
    >
      <div className="row editorHead">
        {!project && !task && (
          <span className="blackIcon">
            <Glyph kind={k} size={19} />
          </span>
        )}
        <h2>{existing ? labels[k] : "新建" + labels[k]}</h2>
        {project && (
          <Pop
            cls="leafColor"
            title="选择项目颜色"
            button={<i style={{ background: x.color || colors[0] }} />}
          >
            {(close) => (
              <div className="palette">
                {colors.map((c, i) => (
                  <button
                    key={c}
                    style={{ background: c }}
                    aria-label={"项目颜色 " + (i + 1)}
                    onClick={() => {
                      patch({ color: c });
                      close();
                    }}
                  >
                    {c === x.color && <Check size={14} />}
                  </button>
                ))}
              </div>
            )}
          </Pop>
        )}
        <div className="spacer" />
        {!project && !readOnly && (
          <Select
            aria-label="所属项目"
            className="projectChoice"
            value={x.projectId || ""}
            onChange={(e) => patch({ projectId: e.target.value || undefined })}
          >
            <option value="">无项目</option>
            {projects.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </Select>
        )}
        {existing && !dirty && !readOnly && (
          <IconBtn title="问助手" onClick={() => a.agent?.(selected || "", x)}>
            <Orbit />
          </IconBtn>
        )}
        {existing && !readOnly && (
          <Pop title="更多操作" cls="icon" button={<MoreHorizontal />}>
            {(hide) => (
              <div className="menu">
                <button
                  onClick={() => {
                    hide();
                    view("历史版本");
                    void historyTab();
                  }}
                >
                  历史版本
                </button>
                {research && (
                  <button
                    onClick={() => {
                      hide();
                      add("来源详情");
                    }}
                  >
                    查看来源
                  </button>
                )}
                {task && (
                  <>
                    <button
                      onClick={() => {
                        hide();
                        navigate({ ...repeatItem(x), kind: "task" }, true);
                      }}
                    >
                      再做一次
                    </button>
                    {x.inactive ? (
                      <button
                        onClick={() => {
                          hide();
                          patch({ inactive: undefined, status: "todo" });
                        }}
                      >
                        重新打开
                      </button>
                    ) : (
                      ["取消任务", "归档任务"].map((t) => (
                        <button
                          key={t}
                          onClick={() => {
                            hide();
                            patch({ inactive: t });
                          }}
                        >
                          {t}
                        </button>
                      ))
                    )}
                  </>
                )}
              </div>
            )}
          </Pop>
        )}
        <IconBtn title="关闭" onClick={cancel}>
          <X />
        </IconBtn>
      </div>
      <div className="editorBody scroll">
        {readOnly ? (
          <Frozen item={x} a={a} />
        ) : (
          <>
            <input
              className="titleField"
              aria-label="标题"
              placeholder={project ? "项目名称" : task ? "任务标题" : "标题"}
              data-focus
              ref={editTitle}
              value={x.title}
              maxLength={220}
              onChange={(e) => patch({ title: e.target.value })}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  void save();
                }
              }}
            />
            {!project && tab === "正文" && (
              <Relations
                ws={a.ws}
                x={x}
                items={items}
                patch={patch}
                navigate={navigate}
                fail={fail}
              />
            )}
            {project && existing && (
              <details className="leafPrivacy">
                <summary>项目隐私</summary>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={!!x.restricted}
                    onChange={(e) => patch({ restricted: e.target.checked })}
                  />
                  限制导出与模型
                </label>
              </details>
            )}
            {tab === "历史版本" && (
              <button className="btn" onClick={() => view("正文")}>
                返回正文
              </button>
            )}
            {plan && tab !== "历史版本" && (
              <div className="timing">
                {x.lead != null && (
                  <button
                    className="btn small"
                    onClick={() => patch({ lead: undefined })}
                  >
                    提前 {x.lead} 分钟 · 应用内提醒 ×
                  </button>
                )}
                <div className="row">
                  {x.inactive ? (
                    <button
                      className="btn"
                      onClick={() =>
                        patch({ inactive: undefined, status: "todo" })
                      }
                    >
                      {x.inactive} · 重新打开
                    </button>
                  ) : (
                    <Select
                      aria-label="活动状态"
                      className="statusSelect"
                      value={x.status || "todo"}
                      onChange={(e) =>
                        patch({ status: e.target.value as Item["status"] })
                      }
                    >
                      {Object.entries(statuses).filter(([id])=>id==="todo"||id==="done"||id===x.status).map(([id, v]) => (
                        <option key={id} value={id}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  )}
                  <button
                    className="metaToggle"
                    onClick={() => expand(!expanded)}
                  >
                    <CalendarDays size={16} />
                    {k === "delivery" ? "交付与跟进" : "安排时间"}
                    {!expanded && x.date
                      ? " · " +
                        x.date +
                        (x.time ? " " + x.time : "") +
                        (x.through ? " 至 " + x.through : "")
                      : ""}
                    {expanded ? (
                      <ChevronDown size={14} />
                    ) : (
                      <ChevronRight size={14} />
                    )}
                  </button>
                  {x.activity && <small>{x.activity}</small>}
                  {x.dueOn && !expanded && <small>截止 {x.dueOn}</small>}{" "}
                </div>
                {expanded && (
                  <div className="fields">
                    <label>
                      {k === "delivery" ? "预计交付日" : "日期"}
                      <DateInput
                        type="date"
                        value={x.date || ""}
                        onChange={(e) =>
                          patch({
                            date: e.target.value,
                            ...(!e.target.value && {
                              time: "",
                              endTime: "",
                              through: "",
                            }),
                          })
                        }
                      />
                    </label>
                    {k !== "delivery" && (
                      <>
                        <label>
                          开始
                          <DateInput
                            type="time"
                            value={x.time || ""}
                            onChange={(e) =>
                              patch({
                                time: e.target.value,
                                ...(!e.target.value && { endTime: "" }),
                              })
                            }
                          />
                        </label>
                        <label>
                          结束
                          <DateInput
                            type="time"
                            value={x.endTime || ""}
                            onChange={(e) => patch({ endTime: e.target.value })}
                          />
                        </label>
                      </>
                    )}
                    {!task && k!=="event" && (
                      <label>
                        下次跟进
                        <DateInput
                          type="date"
                          value={x.follow || ""}
                          onChange={(e) => patch({ follow: e.target.value })}
                        />
                      </label>
                    )}
                    {[
                      "experiment",
                      "task",
                      "meeting",
                      "analysis",
                    ].includes(k) && (
                      <label>
                        周期末日
                        <DateInput
                          type="date"
                          min={x.date}
                          value={x.through || ""}
                          onChange={(e) => patch({ through: e.target.value })}
                        />
                      </label>
                    )}
                    {task && (
                      <label>
                        截止日
                        <DateInput
                          type="date"
                          value={x.dueOn || ""}
                          onChange={(e) => patch({ dueOn: e.target.value })}
                        />
                      </label>
                    )}
                    {task && (x.startedAt || x.completedAt) && (
                      <small>
                        {x.startedAt && "开始 " + stamp(x.startedAt)}{" "}
                        {x.completedAt && "完成 " + stamp(x.completedAt)}
                      </small>
                    )}
                    {k !== "delivery" && (
                      <label className="row fixedChoice">
                        <input
                          type="checkbox"
                          checked={!!x.fixed}
                          onChange={(e) => patch({ fixed: e.target.checked })}
                        />
                        锁定时间，防止误拖
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}
            {k==="reference"&&tab==="正文"&&<div className="ref7">
              <div className="bar7">
              <Select aria-label="文献筛选" value={x.screening||"待定"} onChange={e=>patch({screening:e.target.value})}>{["待定","纳入","排除"].map(s=><option value={s} key={s}>{s}</option>)}</Select>
              <input className="grow" aria-label="筛选理由" placeholder="筛选理由" value={x.screenReason||""} onChange={e=>patch({screenReason:e.target.value})}/>
              {existing&&<button className="btn" disabled={dirty} onClick={()=>a.create("note",{projectId:x.projectId,origin:refOf(x),title:"阅读笔记 · "+x.title.slice(0,80),restricted})}>写笔记</button>}</div>
              <small>{[x.journal,x.year,x.pmid&&"PMID "+x.pmid,x.doi].filter(Boolean).join(" · ")}</small>
              <details><summary>题录详情</summary>{[["authors","作者"],["journal","期刊"],["year","年份"],["doi","DOI"],["pmid","PMID"],["url","来源链接"]].map(([key,label])=><label className="bar7" key={key}>{label}<input className="grow" value={x[key]||""} onChange={e=>patch({[key]:e.target.value})}/></label>)}</details>
              {items.filter(t=>t.origin?.id===x.id&&t.kind==="note").map(t=><button key={t.id} className="list7" onClick={()=>navigate(t)}>{t.title}</button>)}
            </div>}
            {tab === "正文" && (
              <>
                {metadata && (
                  <div className="fields">
                    {metadata.map(([key, name, type]) => (
                      <label key={key}>
                        {name}
                        {type === "date" ? (
                          <DateInput
                            type="date"
                            value={x[key] || ""}
                            onChange={(e) => patch({ [key]: e.target.value })}
                          />
                        ) : (
                          <input
                            type="text"
                            value={x[key] || ""}
                            onChange={(e) => patch({ [key]: e.target.value })}
                          />
                        )}
                      </label>
                    ))}
                  </div>
                )}
                {(!project || existing) && (
                  <div
                    className={
                      "row bodyToggle" + (rich && !preview ? " visual6" : "")
                    }
                  >
                    <button onClick={() => render(!preview)}>
                      {preview ? (
                        <>
                          <AlignLeft />
                          编辑
                        </>
                      ) : (
                        <>
                          <Eye />
                          预览
                        </>
                      )}
                    </button>
                    {!preview && (
                      <button
                        aria-label={rich ? "Markdown 源码" : "所见即所得"}
                        disabled={
                          !rich &&
                          /!\[|<\/?[A-Za-z]|^---\r?\n|\$\$|^\[\^/m.test(x.body)
                        }
                        onClick={() => {
                          formatRich(!rich);
                          select("");
                          showCmd(false);
                          toggleInsert(false);
                        }}
                      >
                        {rich ? "Markdown" : "富文本"}
                      </button>
                    )}
                    {!preview && !rich && (
                      <button
                        aria-expanded={insertMenu}
                        onClick={() => toggleInsert(!insertMenu)}
                      >
                        格式
                      </button>
                    )}
                    {!preview && images.length > 0 && (
                      <button onClick={() => showImages(!imagePicker)}>
                        插入图片
                      </button>
                    )}
                    {!preview && !rich && selected && (
                      <button onClick={() => insert("*" + selected + "*")}>
                        斜体
                      </button>
                    )}
                    {!preview && !rich && selected && (
                      <button
                        onClick={() => {
                          const el = body.current;
                          if (el) insert("**" + selected + "**");
                        }}
                      >
                        加粗
                      </button>
                    )}
                    <span className="spacer" />
                    {dirty && !question && <small>{draftState || "尚未保存"}</small>}
                  </div>
                )}
                {imagePicker && !preview && (
                  <div className="row inserts">
                    {images.map((f) => (
                      <button
                        key={f.hash}
                        onClick={() => {
                          insert("![图片](#asset-" + f.hash + ")");
                          showImages(false);
                        }}
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                )}
                {preview ? (
                  <article className="prose">
                    <Markdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        img: ({ alt, src }) => {
                          const f = images.find(
                            (t) => "#asset-" + t.hash === src,
                          );
                          return f ? (
                            <Photo file={f} />
                          ) : (
                            <span>[图片 · {alt}]</span>
                          );
                        },
                        a: ({ children, href }) => {
                          const t = links.find((t) => href === "#ros-" + t.id);
                          return t ? (
                            <button
                              className="leafLink"
                              onClick={() => navigate(t)}
                            >
                              {children} ↗
                            </button>
                          ) : (
                            <span>{children}</span>
                          );
                        },
                      }}
                    >
                      {x.body || "暂无正文"}
                    </Markdown>
                  </article>
                ) : rich ? (
                  <Suspense
                    fallback={<div className="richWait">正在打开正文…</div>}
                  >
                    <RichBody
                      key={x.id}
                      value={x.body}
                      selected={select}
                      change={(body) => patch({ body })}
                      insert={richInsert}
                      mention={() => {
                        mention(true);
                        add("引用对象");
                      }}
                      slash={showCmd}
                      files={(f) => void ingest(f)}
                      hint={
                        k === "meeting"
                          ? "记录讨论、决定和待跟进事项…"
                          : k === "idea"
                            ? "记下此刻的灵感…"
                            : "写下内容，输入 @ 引用或 / 插入…"
                      }
                    />
                  </Suspense>
                ) : (
                  <textarea
                    onPaste={(e) => {
                      const files = Array.from(e.clipboardData.files);
                      if (files.length) {
                        e.preventDefault();
                        void ingest(files);
                      }
                    }}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes("Files"))
                        e.preventDefault();
                    }}
                    onDrop={(e) => {
                      const files = Array.from(e.dataTransfer.files);
                      if (files.length) {
                        e.preventDefault();
                        void ingest(files);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.nativeEvent.isComposing ||
                        !(e.metaKey || e.ctrlKey)
                      )
                        return;
                      const mark =
                        e.key.toLowerCase() === "b"
                          ? "**"
                          : e.key.toLowerCase() === "i"
                            ? "*"
                            : "";
                      if (mark && selected) {
                        e.preventDefault();
                        insert(mark + selected + mark);
                      }
                    }}
                    ref={body}
                    className="writing"
                    aria-label="正文"
                    placeholder={
                      project
                        ? "添加项目描述…"
                        : task
                          ? "记录你想做的事情…  输入 @ 引用，/ 插入格式"
                          : k === "meeting"
                            ? "记录讨论、决定和待办，选中一句话可转为任务"
                            : "写下观察或想法，输入 / 插入内容"
                    }
                    value={x.body}
                    onSelect={(e) =>
                      select(
                        x.body
                          .slice(
                            e.currentTarget.selectionStart,
                            e.currentTarget.selectionEnd,
                          )
                          .trim(),
                      )
                    }
                    onChange={(e) => {
                      patch({ body: e.target.value });
                      if (
                        !project &&
                        e.target.value[e.target.selectionStart - 1] === "@" &&
                        /(^|\s)@$/.test(
                          e.target.value.slice(0, e.target.selectionStart),
                        )
                      ) {
                        mention(true);
                        add("引用对象");
                      }
                      showCmd(
                        e.target.value[e.target.selectionStart - 1] === "/",
                      );
                    }}
                  />
                )}
                {(cmd || insertMenu) && !preview && (
                  <div className="row inserts">
                    {[
                      [
                        "代码块",
                        "\n" +
                          String.fromCharCode(96).repeat(3) +
                          "\n\n" +
                          String.fromCharCode(96).repeat(3) +
                          "\n",
                      ],
                      ["清单", "- [ ] "],
                      ["表格", "\n| 项目 | 记录 |\n| --- | --- |\n|  |  |\n"],
                      ["小标题", "\n## "],
                      ["时间", stamp(new Date().toISOString()) + " "],
                    ].map(([label, value]) => (
                      <button
                        key={label}
                        onClick={() => {
                          insert(value);
                          toggleInsert(false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                {!project && (
                  <TaskParts
                    x={x}
                    items={items}
                    patch={patch}
                    modules={modules}
                    remove={remove}
                    insert={insert}
                    at={at}
                  />
                )}
                {((!task && !project) ||
                  (existing && project) ||
                  !!x.files?.length ||
                  modules.includes("附件")) && (
                  <Files
                    a={a}
                    handoff={(question, ctx) => {
                      if (dirty || !existing)
                        void save(false, { question, ctx });
                      else a.agent?.(question, x, ctx);
                    }}
                    x={x}
                    onChange={patch}
                    fail={fail}
                    restricted={restricted || dirty || !existing}
                    busy={busy}
                    setBusy={lock}
                  />
                )}
                {x.origin?.page &&
                  x.origin.hash &&
                  links
                    .filter(
                      (t) =>
                        t.id === x.origin.id &&
                        t.files?.some((f) => f.hash === x.origin.hash),
                    )
                    .map((t) => (
                      <button
                        key={"pdf" + t.id}
                        className="btn"
                        disabled={dirty}
                        onClick={() =>
                          a.openPaper?.(t, x.origin.hash, x.origin.page)
                        }
                      >
                        <Link2 size={14} />
                        回到 PDF 第 {x.origin.page} 页
                      </button>
                    ))}
                {links
                  .filter(
                    (t) => !task || t.kind !== "event" || t.parentId !== x.id,
                  )
                  .map((t) => (
                    <button
                      key={t.id}
                      className="listLine"
                      onClick={() => navigate(t)}
                    >
                      <Link2 />
                      <b>{t.title}</b>
                      <small>
                        {t.parentId === x.id
                          ? t.kind === "event"
                            ? "日程"
                            : "子任务"
                          : t.artifactOf === x.id
                            ? "产出"
                            : x.origin?.id === t.id
                              ? "来源"
                              : x.methodId === t.id
                                ? "方法"
                                : ""}
                      </small>
                      <span className="spacer" />
                      {labels[t.kind]} · {t.run?<span className="runStatus7">{resultLabel(t)}<small>{why(t)}</small></span>:statuses[t.status || "todo"]}
                    </button>
                  ))}
                {modules.includes("高级排程") && (
                  <Fold title="高级排程" remove={() => remove("高级排程")}>
                    <Planning item={x} items={items} onChange={patch} />
                  </Fold>
                )}
                {modules.includes("来源详情") && (
                  <Fold title="来源详情" remove={() => remove("来源详情")}>
                    <Evidence
                      item={x}
                      a={a}
                      onChange={patch}
                      openDraft={(t) => navigate(t, true)}
                    />
                  </Fold>
                )}
              </>
            )}
            {!project && tab === "正文" && (
              <Pop
                title="添加内容"
                cls="leafAdd"
                button={
                  <>
                    <Plus size={16} />
                    添加内容
                  </>
                }
              >
                {(close) => (
                  <div className="menu leafMenu">
                    {[
                      ...(plan
                        ? [
                            "准备事项",
                            "子任务",
                            "时间安排",
                            "提醒",
                            "等待与跟进",
                            "方法引用",
                            "资源引用",
                            "结果与产出",
                          ]
                        : []),
                      "引用对象",
                      "附件",
                      ...(plan || k === "method" ? ["高级排程"] : []),
                      ...(research ? ["来源详情"] : []),
                    ].map((n) => (
                      <button
                        key={n}
                        onClick={() => {
                          close();
                          render(false);
                          add(n);
                        }}
                      >
                        {n}
                        {modules.includes(n) && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                )}
              </Pop>
            )}
            {tab === "历史版本" && (
              <div className="history">
                <div className="row">
                  <Select
                    aria-label="选择版本"
                    onChange={(e) =>
                      compare(versions.find((i) => i.rev === +e.target.value))
                    }
                    value={past?.rev || ""}
                  >
                    {versions.map((v) => (
                      <option key={v.rev} value={v.rev}>
                        v{v.rev}　{stamp(v.updatedAt)}
                      </option>
                    ))}
                  </Select>
                  <button
                    className="btn"
                    disabled={!past || past.rev === x.rev}
                    onClick={() => ask("restore")}
                  >
                    <RotateCcw />
                    载入旧版
                  </button>
                </div>
                {past && <Compare left={past} right={x} />}
              </div>
            )}
            {conflict && (
              <div className="conflict">
                <h3>磁盘版本已变更</h3>
                <Compare left={conflict} right={x} />
                <div className="row">
                  <button
                    className="btn"
                    onClick={() => {
                      set({
                        ...x,
                        id: crypto.randomUUID(),
                        rev: 0,
                        origin: refOf(x),
                        title: x.title + " 副本",
                      });
                      clash(undefined);
                      fail("");
                    }}
                  >
                    另存副本
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      set({
                        ...conflict,
                        body: conflict.body + "\n\n" + x.body,
                      });
                      clash(undefined);
                      fail("");
                      view("正文");
                    }}
                  >
                    合并正文后编辑
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      {footer()}
    </Modal>
  );
}
