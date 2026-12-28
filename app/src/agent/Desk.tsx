import { editors8 } from "../edit8";
import { useReview8, protected8, ActionMode } from "./review8";
import { useContext8 } from "./context8";
import { modeAllowed } from "./graph";
import { MessageSquarePlus } from "lucide-react";
import { Sequence } from "../Signals";
import { useConversation } from "./Conversation";
import { allowed, audit } from "./runtime";
import { useEffect, useRef, useState } from "react";
import { Command } from "cmdk";
import {
  ArrowUp,
  Plus,
  Paperclip,
  FolderOpen,
  Square,
  Check,
  History,
  Pause,
  Play,
  Search,
  Trash2,
  X,
  ChevronRight,
  ListPlus,
  Orbit,
  BookMarked,
  RotateCcw,
  ChevronsUpDown,
} from "lucide-react";
import { Select } from "../Select";
import { DateInput } from "../DateInput";
import { labels, Item, dateKey } from "../model";
import { specs, tools } from "../commands";
import { Actions } from "../types";
import { Call, reads, views } from "./actions";
import {
  Batch,
  captions,
  describe,
  fields,
  localPlan,
  NeedChoice,
  moveStep,
  prepare,
  safeName,
  side,
  valid,
} from "./engine";
import { Glyph, Pop } from "../ui";
type Props = {
  chrome: React.ReactNode;
  onBusy?: (v: boolean) => void;
  settings?: () => void;
  a: Actions;
  project?: Item;
  target?: Item;
  initial?: string;
  offered?: Call[];
  clear: () => void;
  close: () => void;
  pdf?: import("../types").PdfHandoff;
};
type Stash = {
  id: string;
  calls: Call[];
  at: number;
  skipped?: number[];
  expected?: Record<string, number>;
};
type Entry = {
  id: string;
  at: number;
  steps: string[];
  ids: string[];
  status: string;
};
const readStore = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "[]");
  } catch {
    return [];
  }
};
export function Desk({
  chrome,
  onBusy,
  settings,
  a,
  target,
  project,
  initial,
  offered,
  clear,
  close,
  pdf,
}: Props) {
  const key = "desk.3." + a.ws + "." + (project?.id || "all");
  const rows = a.items.filter(
    (x) => !project || x.projectId === project.id || x.id === project.id,
  );
  const [action, act] = useState<ActionMode>("执行");
  const guard = useReview8(a);
  const [editing, editStep] = useState(-1);
  const [expanded, expand] = useState(false);
  const [retry, again] = useState(false);
  const [q, set] = useState(
      initial === "@pending-automation" ? "" : initial || "",
    ),
    [active, bind] = useState(target?.id || ""),
    [pending, queue] = useState<Call[]>(offered || []),
    [batch, display] = useState<Batch>(),
    [err, error] = useState(""),
    [choice, choose] = useState<NeedChoice>(),
    [form, tool] = useState(""),
    [opts, options] = useState<Record<string, any>>({}),
    [catalog, show] = useState(false),
    [saving, lock] = useState(false),
    [excluded, exclude] = useState<string[]>([]),
    [stage, mode] = useState("任务"),
    [busy, progress] = useState(-1);
  const [suspended, pause] = useState<Stash[]>(() => readStore(key)),
    [memory, remember] = useState<string[]>(() => readStore(key + ".mem")),
    [jobs, journal] = useState<Entry[]>(() => readStore(key + ".events"));
  const task = useRef<AbortController | null>(null),
    chosen = rows.find((x) => x.id === active),
    used = useRef(false);
  const sync = (x: Stash[]) => {
    localStorage.setItem(key, JSON.stringify(x));
    pause(x);
  };
  const record = (j: Entry) => {
    const x = [j, ...jobs.filter((t) => t.id !== j.id)].slice(0, 60);
    localStorage.setItem(key + ".events", JSON.stringify(x));
    journal(x);
  };
  const stop = () => {
    task.current?.abort();
    task.current = null;
    progress(-1);
  };
  useEffect(() => () => task.current?.abort(), []);
  function reset() {
    stop();
    error("");
    display(undefined);
    expand(false);
    choose(undefined);
    exclude([]);
    again(false);
    used.current = false;
  }
  function assign(c: Call[]) {
    reset();
    editStep(-1);
    queue(c);
    clear();
  }
  function reorder(from: number, to: number) {
    try {
      const list = moveStep(pending, from, to);
      tool("");
      assign(list);
    } catch (e) {
      error(String(e));
    }
  }
  const composer = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = composer.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(164, Math.max(52, el.scrollHeight)) + "px";
  }, [q]);
  function change(v: string) {
    set(v);
    assign([]);
  }
  function jump(x: Item) {
    a.open(x);
  }
  function addTool(n: string) {
    const obj: Record<string, any> = {};
    if (fields(n).includes("id") && chosen) {
      obj.id = chosen.id;
      obj.rev = chosen.rev;
    }
    if (n === "pdf_excerpt") obj.kind = "note";
    if (fields(n).includes("page")) obj.page = 1;
    if (n === "task_prioritize") obj.priority = "常规";
    if (n === "analysis_configure") {
      obj.design = "unknown";
      obj.test = "仅描述";
    }
    if (n === "record_create") obj.kind = "note";
    if (n === "view_open") obj.view = "周";
    if (n === "calendar_repeat") obj.count = 3;
    if (n === "calendar_remind") obj.lead = 30;
    if (fields(n).includes("date") && specs[n][1].includes("date"))
      obj.date = dateKey();
    if (n === "project_color") obj.color = "#698b96";
    if (n === "task_extract" && initial) obj.quote = initial;
    options(obj);
    tool(n);
    show(false);
    reset();
  }
  function component(k: string) {
    const setVal = (v: any) => options({ ...opts, [k]: v });
    if (
      ["rev", "projectRev", "sourceRev"].includes(k) &&
      !(form === "document_version" && k === "sourceRev")
    )
      return null;
    const u = opts[k] ?? "";
    const selects: Record<string, string[]> = {
      design: ["unknown", "independent", "paired"],
      test: ["仅描述", "比较"],
      priority: ["高", "常规", "低"],
      kind: [
        "note",
        "task",
        "event",
        "meeting",
        "analysis",
        "dataset",
        "idea",
        "paper",
        "experiment",
        "sample",
        "reference",
        "sourcefile",
        "method",
      ],
      view: [
        "日",
        "周",
        "月",
        "年",
        "状态",
        "记录",
        "资产库",
        "时间轴",
        "时间线",
        "今日",
        "项目",
        "文献",
        "实验",
        "数据",
        "写作",
        "日历",
        "方法",
      ],
    };
    const targets = ["id", "source", "project"].includes(k);
    return (
      <label key={k} data-field={k}>
        {captions[k] || k}
        {specs[form][1].includes(k) ? " *" : ""}
        {targets ? (
          <Select
            aria-label={captions[k]}
            value={u}
            onChange={(e) => {
              if (e.target.value.startsWith("$")) {
                options({
                  ...opts,
                  [k]: e.target.value,
                  [k === "id" ? "rev" : k + "Rev"]: 0,
                });
                return;
              }
              const t = rows.find((i) => i.id === e.target.value);
              options({
                ...opts,
                [k]: t?.id,
                [k === "id" ? "rev" : k + "Rev"]: t?.rev,
                ...(k === "id" ? { hash: undefined } : {}),
              });
            }}
          >
            <option value="">选择记录</option>
            {pending.map((p, i) => (
              <option key={i} value={"$" + (i + 1)}>
                第 {i + 1} 步的结果 · {safeName(p.name)}
              </option>
            ))}
            {rows
              .filter((i) => k !== "project" || i.kind === "project")
              .slice(0, 200)
              .map((i) => (
                <option value={i.id} key={i.id}>
                  {labels[i.kind]} · {i.title} ·{" "}
                  {a.projects.find((p) => p.id === i.projectId)?.title ||
                    "独立"}{" "}
                  v{i.rev}
                </option>
              ))}
          </Select>
        ) : selects[k] ? (
          <Select
            aria-label={captions[k]}
            value={u}
            onChange={(e) => setVal(e.target.value)}
          >
            {(form === "pdf_excerpt" && k === "kind"
              ? ["note", "task"]
              : selects[k]
            ).map((t) => (
              <option key={t} value={t}>
                {{ unknown: "待核对", independent: "独立分组", paired: "配对" }[
                  t as "unknown"
                ] ||
                  labels[t] ||
                  t}
              </option>
            ))}
          </Select>
        ) : k === "hash" ? (
          <Select
            aria-label="附件"
            value={u}
            onChange={(e) => setVal(e.target.value)}
          >
            <option value="">
              {form.startsWith("pdf_") ? "选择 PDF" : "选择 CSV 或 TSV"}
            </option>
            {rows
              .find((t) => t.id === opts.id)
              ?.files?.filter((f) =>
                form.startsWith("pdf_")
                  ? /\.pdf$/i.test(f.name)
                  : /\.(csv|tsv)$/i.test(f.name),
              )
              .map((f) => (
                <option key={f.hash} value={f.hash}>
                  {f.name}
                </option>
              ))}
          </Select>
        ) : ["date", "through", "time", "endTime"].includes(k) ? (
          <DateInput
            type={k === "date" || k === "through" ? "date" : "time"}
            value={u}
            onChange={(e) => setVal(e.target.value || undefined)}
          />
        ) : ["body", "quote", "caption"].includes(k) ? (
          <textarea
            value={u}
            onChange={(e) => setVal(e.target.value)}
            rows={3}
          />
        ) : (
          <input
            value={u}
            onChange={(e) =>
              setVal(
                ["lead", "count", "page", "sourceRev"].includes(k)
                  ? Number(e.target.value)
                  : e.target.value,
              )
            }
          />
        )}
      </label>
    );
  }
  async function preview(value = q, calls = pending, resume?: Stash) {
    reset();
    const token = new AbortController();
    task.current = token;
    progress(0);
    try {
      const steps = calls.length
        ? calls
        : localPlan(value, rows, chosen, project);
      if (steps.some((c) => !modeAllowed(action, c.name)))
        throw Error("请切换工作模式");
      allowed(steps, a.ws);
      audit(a.ws, "本机工具", steps.map((t) => safeName(t.name)).join("、"));
      const b = await prepare(steps, a.items, project, token.signal, progress);
      if (token.signal.aborted) return;
      if (resume) {
        if (resume.expected)
          valid({ ...b, expected: resume.expected }, a.items);
        b.id = resume.id;
        exclude(
          b.changes
            .filter((x, i) => resume.skipped?.includes(i))
            .map((x) => x.id),
        );
      }
      display(b);
      if (
        !offered &&
        !b.changes.length &&
        b.effects.length === 1 &&
        b.steps.length === 1
      )
        effect(b);
    } catch (e) {
      if (!token.signal.aborted) {
        if (e instanceof NeedChoice) choose(e);
        else error(String(e));
      }
    } finally {
      if (!token.signal.aborted) progress(-1);
    }
  }
  useEffect(() => {
    if (offered?.length) void preview("", offered);
    else if (initial === "@pending-automation" && suspended[0]) {
      const t = suspended[0];
      assign(t.calls);
      void preview("", t.calls, t);
    }
  }, []);
  function effect(b: Batch) {
    for (const e of b.effects) {
      if (e.show) {
        a.view?.(e.show.view, e.show.date);
      }
      if (e.open) {
        const x =
          rows.find((x) => x.id === e.open) ||
          b.changes.find((t) => t.id === e.open && !excluded.includes(t.id));
        if (x) jump(x);
      }
    }
  }
  function stash() {
    try {
      const calls = batch?.steps.map((t) => t.call) || pending;
      if (!calls.length) throw Error("请先生成操作计划");
      sync(
        [
          {
            id: batch?.id || crypto.randomUUID(),
            at: Date.now(),
            calls,
            expected: batch?.expected,
            skipped: batch?.changes
              .map((x, i) => (excluded.includes(x.id) ? i : -1))
              .filter((i) => i >= 0),
          },
          ...suspended.filter((t) => t.id !== batch?.id),
        ].slice(0, 10),
      );
      change("");
      mode("历史");
    } catch (e) {
      error(String(e));
    }
  }
  async function commit() {
    if (!batch || (used.current && !retry) || saving) return;
    const changes = batch.changes.filter((t) => !excluded.includes(t.id));
    if (!changes.length) return;
    if (
      excluded.length &&
      batch.steps.some(
        (s) =>
          s.deps.some((id) => excluded.includes(id)) &&
          s.ids.some((id) => !excluded.includes(id)),
      )
    ) {
      error("所选变更依赖已取消的来源，请分开执行");
      return;
    }
    const entry = {
      id: batch.id,
      steps: batch.steps.map((t) => t.call.name),
      at: Date.now(),
      ids: changes.map((t) => t.id),
      status: "待核对",
    };
    try {
      allowed(
        batch.steps.map((t) => t.call),
        a.ws,
      );
      valid(batch, a.items);
      if (action === "询问") throw Error("询问模式仅可阅读");
      for (const x of changes)
        protected8(
          a.items.find((t) => t.id === x.id),
          x,
        );
      used.current = true;
      lock(true);
      record(entry);
      await a.save(
        changes,
        "已提交 " + changes.length + " 项 · 可撤销",
        batch.id,
        batch.expected,
      );
      const current = a.verify?.(changes) || [];
      if (current.length !== changes.length)
        throw Error("未取得完整回执，请核对历史");
      record({ ...entry, status: "已读回" });
      sync(suspended.filter((j) => j.id !== batch.id));
      change("");
      mode("历史");
      effect(batch);
    } catch (e) {
      error(String(e));
      again(true);
    } finally {
      lock(false);
    }
  }
  const pinned = (list: string[]) => {
    localStorage.setItem(key + ".mem", JSON.stringify(list));
    remember(list);
  };
  const ctx = useContext8(
    a,
    project,
    chosen,
    pdf,
    q,
    change,
    () => {
      bind("");
      reset();
    },
    saving,
    action,
  );
  const chat = useConversation(
    action,
    ctx,
    guard,
    a,
    project,
    chosen,
    pdf,
    q,
    change,
    preview,
    error,
    async (batch, signal) => {
      const calls = batch.steps.map((t) => t.call);
      signal.throwIfAborted();
      valid(batch, a.items);
      for (let i = 0; i < calls.length; i += 32)
        allowed(calls.slice(i, i + 32), a.ws);
      if (action === "询问") throw Error("本轮仅可阅读");
      let changes = batch.changes;
      const lookup = (x: Item) => a.items.find((t) => t.id === x.id);
      for (const x of changes) protected8(lookup(x), x);
      if (
        changes.length &&
        (action === "建议" ||
          changes.some((x) => {
            const old = lookup(x);
            return (
              !!old &&
              (x.deleted ||
                x.archived ||
                x.body !== old.body ||
                x.title !== old.title ||
                old.kind === "reference" ||
                old.kind === "paper")
            );
          }))
      ) {
        changes = await guard.propose(changes, signal);
        signal.throwIfAborted();
      }
      for (const x of changes) {
        const ed = editors8.get(x.id);
        if (ed && (await ed.flush()).rev !== x.rev)
          throw Error("原文已变化，请重新审阅");
      }
      signal.throwIfAborted();
      changes = changes.map((x) => ({
        ...x,
        aiChange8: {
          job: batch.id,
          at: Date.now(),
          mode: action,
          tools: calls.map((c) => c.name),
        },
      }));

      const lines: string[] = [];
      if (changes.length) {
        lock(true);
        try {
          await a.save(
            changes,
            "助手已更新 " + changes.length + " 项",
            batch.id,
            batch.expected,
          );
          const verified = a.verify?.(changes.filter((x) => !x.deleted)) || [];
          if (verified.length !== changes.filter((x) => !x.deleted).length)
            throw Error("请在操作历史核对结果");
          record({
            id: batch.id,
            at: Date.now(),
            ids: changes.map((t) => t.id),
            steps: calls.map((t) => t.name),
            status: "已读回",
          });
          lines.push("✓ 已保存 " + changes.length + " 项");
        } finally {
          lock(false);
        }
      }

      effect(batch);
      return lines.join("\n\n") || "已打开";
    },
    jump,
    close,
    settings,
  );

  useEffect(() => {
    bind(target?.id || "");
    if (
      !chat.pending &&
      initial &&
      initial !== "@pending-automation" &&
      !offered?.length
    ) {
      mode("任务");
      change(initial);
    }
  }, [target?.id, a.launch8]);
  useEffect(() => {
    onBusy?.(chat.pending || saving || !!guard.view);
  }, [chat.pending, saving, !!guard.view]);
  const priorLaunch = useRef(a.launch8);
  useEffect(() => {
    if (priorLaunch.current === a.launch8) return;
    priorLaunch.current = a.launch8;
    if (offered?.length && !chat.pending) {
      mode("任务");
      void preview("", offered);
    }
  }, [a.launch8]);
  const submit = () =>
    saving
      ? undefined
      : chat.pending
        ? chat.canSteer
          ? chat.steer()
          : undefined
        : pending.length
          ? preview()
          : chat.run();
  const filtered = batch?.changes.filter((t) => !excluded.includes(t.id)) || [];
  return (
    <section
      className="desk"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          e.stopPropagation();
          if (stage === "任务" && !chat.pending && !batch && !form)
            void chat.drop(e.dataTransfer);
        }
      }}
    >
      <header className="bar8 aiTop8">
        {guard.view ? (
          guard.title
        ) : (
          <div className="row session81">
            <strong>助手</strong>
            <button
              className="icon"
              disabled={chat.pending}
              title="新建会话"
              aria-label="新建会话"
              onClick={() => {
                chat.fresh();
                change("");
                mode("任务");
              }}
            >
              <MessageSquarePlus />
            </button>
            {stage !== "任务" && (
              <button onClick={() => mode("任务")}>返回对话</button>
            )}
            <button
              className="icon"
              title="历史"
              disabled={chat.pending}
              aria-label="历史"
              onClick={() => mode("历史")}
            >
              <History size={17} />
            </button>
            <button
              className="icon"
              title="常用"
              disabled={chat.pending}
              aria-label="常用"
              onClick={() => mode("常用")}
            >
              <BookMarked size={17} />
            </button>
          </div>
        )}
        <span className="spacer titleDrag" />
        {chrome}
      </header>
      {guard.view}
      <div className="conversation81" inert={!!guard.view}>
        {stage === "任务" ? (
          <>
            {!batch && !form && !catalog && !pending.length && (
              <div className="chatThread">{chat.dialog}</div>
            )}
            {!batch && !form && (
              <div className="agentInput">
                {!chat.pending && chat.attachment}
                <div className="entryModes81">
                  {!chat.pending && ctx.bar}
                  <span className="spacer" />
                  <div
                    className="seg8 mode81"
                    role="group"
                    aria-label="助手模式"
                  >
                    {(["询问", "建议", "执行"] as const).map((s) => (
                      <button
                        key={s}
                        aria-pressed={s === action}
                        disabled={
                          chat.pending || saving || !!batch || !!pending.length
                        }
                        onClick={() => act(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  aria-label="任务描述"
                  ref={composer}
                  rows={2}
                  placeholder={
                    chat.pending
                      ? "补充要求或调整方向…"
                      : "输入需求，使用 / 调用技能，@ 添加科研资料……"
                  }
                  value={q}
                  disabled={saving}
                  data-focus
                  onPaste={(e) => {
                    if (!chat.pending && e.clipboardData.files.length) {
                      e.preventDefault();
                      void chat.paste(Array.from(e.clipboardData.files));
                    }
                  }}
                  onChange={(e) => {
                    change(e.target.value);
                    ctx.trigger(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      e.keyCode !== 229
                    ) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                />
                <div className="row composerActions71">
                  {chat.pending ? (
                    <span className="interjectStatus71">
                      {chat.canSteer ? "执行中" : "生成中"}
                    </span>
                  ) : (
                    <>
                      <Pop
                        cls="icon composerPlus71"
                        title="添加资料与工具"
                        button={<Plus size={21} />}
                      >
                        {(dismiss) => (
                          <div className="leafMenu composerMenu71">
                            <button
                              onClick={() => {
                                dismiss();
                                chat.openFile();
                              }}
                            >
                              <Paperclip size={17} />
                              添加文件
                            </button>
                            <button
                              disabled={chat.localBusy}
                              onClick={() => {
                                dismiss();
                                void chat.connectFolder();
                              }}
                            >
                              <FolderOpen size={17} />
                              连接本地项目目录
                            </button>
                            <button
                              disabled={!q.trim() || !!pending.length}
                              onClick={() => {
                                dismiss();
                                pinned(
                                  [...new Set([q, ...memory])].slice(0, 30),
                                );
                                mode("常用");
                              }}
                            >
                              <BookMarked size={17} />
                              保存为常用
                            </button>
                          </div>
                        )}
                      </Pop>
                      {ctx.buttons}
                      <button
                        aria-label="选择工具"
                        title="选择工具"
                        className="toolsChip71"
                        aria-pressed={catalog}
                        onClick={() => {
                          editStep(-1);
                          show(!catalog);
                          tool("");
                        }}
                      >
                        <ListPlus size={15} />
                        工具
                      </button>
                    </>
                  )}
                  <span className="spacer" />
                  {!chat.pending && (
                    <div className="composerModel71">{chat.controls}</div>
                  )}
                  {chat.pending && (
                    <button
                      type="button"
                      className="icon stop71"
                      title="停止"
                      aria-label="停止"
                      disabled={saving}
                      onClick={chat.cancel}
                    >
                      <Square size={13} fill="currentColor" />
                    </button>
                  )}
                  {busy >= 0 ? (
                    <button className="btn" onClick={stop}>
                      停止 · {busy}
                    </button>
                  ) : (
                    <button
                      disabled={
                        saving ||
                        (chat.pending && !chat.canSteer) ||
                        (!q.trim() && !pending.length)
                      }
                      className={
                        "btn primary send7" + (pending.length ? " plan71" : "")
                      }
                      aria-label={
                        chat.pending
                          ? "补充要求"
                          : pending.length
                            ? "生成计划"
                            : "发送"
                      }
                      title={
                        chat.pending
                          ? "补充要求"
                          : pending.length
                            ? "生成计划"
                            : "发送"
                      }
                      onClick={() => void submit()}
                    >
                      {pending.length ? "生成计划" : null}
                      <ArrowUp size={19} strokeWidth={1.8} />
                    </button>
                  )}
                </div>
              </div>
            )}
            {catalog && (
              <Command label="选择工具" className="toolList">
                <Command.Input autoFocus placeholder="查找动作，例如「图版」" />
                <Command.List>
                  <Command.Empty>没有匹配项</Command.Empty>
                  {tools
                    .filter((t) => modeAllowed(action, t.name))
                    .map((t) => (
                      <Command.Item
                        key={t.name}
                        value={t.name + " " + t.description}
                        onSelect={() => addTool(t.name)}
                      >
                        {t.description}
                        <small>{side(t.name)}</small>
                      </Command.Item>
                    ))}
                </Command.List>
              </Command>
            )}
            {form && (
              <div className="toolForm">
                <div className="row">
                  <b>{safeName(form)}</b>
                  <span className="spacer" />
                  <button onClick={() => tool("")}>
                    <X size={16} />
                  </button>
                </div>
                {form === "analysis_configure" ? (
                  <>
                    {component("id")}
                    {component("title")}
                    <div className="mappingGrid">
                      {[
                        "valueColumn",
                        "unit",
                        "unitColumn",
                        "groupColumn",
                        "design",
                        "test",
                      ].map(component)}
                    </div>
                    <details
                      className="extraFields"
                      open={Boolean(opts.hash || opts.batchColumn)}
                    >
                      <summary>指定附件或批次列</summary>
                      {component("hash")}
                      {component("batchColumn")}
                    </details>
                  </>
                ) : (
                  fields(form).map(component)
                )}
                <button
                  className="btn primary"
                  onClick={() => {
                    const args = Object.fromEntries(
                      fields(form)
                        .filter((k) => opts[k] !== undefined)
                        .map((k) => [k, opts[k]]),
                    );
                    const op = { name: form, arguments: args };
                    assign(
                      editing >= 0
                        ? pending.map((t, i) => (i === editing ? op : t))
                        : [...pending, op],
                    );
                    tool("");
                  }}
                >
                  {editing < 0 ? "加入计划" : "更新步骤"}
                </button>
              </div>
            )}
            {pending.length > 0 && !form && !batch && (
              <div className="toolSteps">
                {pending.map((c, i) => (
                  <div className="row" key={i}>
                    <small>{i + 1}</small>
                    {safeName(c.name)}
                    <span className="grow crop">
                      {c.arguments.title ||
                        c.arguments.query ||
                        rows.find((t) => t.id === c.arguments.id)?.title}
                    </span>
                    <button
                      className="btn"
                      onClick={() => {
                        addTool(c.name);
                        options({ ...c.arguments });
                        editStep(i);
                      }}
                    >
                      编辑
                    </button>
                    <button
                      className="icon"
                      title="上移"
                      disabled={!i}
                      onClick={() => reorder(i, i - 1)}
                    >
                      ↑
                    </button>
                    <button
                      className="icon"
                      title="下移"
                      disabled={i === pending.length - 1}
                      onClick={() => reorder(i, i + 1)}
                    >
                      ↓
                    </button>
                    <button
                      aria-label="移除步骤"
                      onClick={() => reorder(i, -1)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {choice?.choices.map((t) => (
              <button
                className="cmdRow"
                key={t.id}
                onClick={() => {
                  const text = q.replace(choice.phrase, t.id);
                  change(text);
                  void preview(text, []);
                }}
              >
                {t.title}
                <small>
                  {a.projects.find((p) => p.id === t.projectId)?.title ||
                    "独立记录"}{" "}
                  · v{t.rev}
                </small>
              </button>
            ))}
            {choice && <small>{choice.message}</small>}
            {batch && (
              <>
                {!!batch.changes.length && (
                  <div className="planHeading">
                    <b>核对 {batch.changes.length} 项变更</b>
                    <button
                      className="stepsButton"
                      aria-expanded={expanded}
                      onClick={() => expand(!expanded)}
                    >
                      {expanded ? "收起" : "查看"} {batch.steps.length} 个步骤{" "}
                      <ChevronRight size={15} />
                    </button>
                  </div>
                )}
                {(!batch.changes.length || expanded) && (
                  <div className="toolSteps">
                    {batch.steps.map((s, i) => (
                      <div className="agentStep" key={i}>
                        <div className="row">
                          <Check size={15} />
                          <b>
                            {i + 1}　
                            {s.call.name === "record_create"
                              ? "新建" +
                                (labels[s.call.arguments.kind] || "记录")
                              : safeName(s.call.name)}
                          </b>
                          {Object.values(s.call.arguments)
                            .filter(
                              (v) => typeof v === "string" && /^\$\d+$/.test(v),
                            )
                            .map((v, j) => (
                              <small key={j}>← 步骤 {v.slice(1)}</small>
                            ))}
                          <span className="spacer" />
                          <small>
                            {reads.has(s.call.name) ? "已读取" : "预览"}
                          </small>
                        </div>
                        {reads.has(s.call.name) && <pre>{s.info}</pre>}
                        {reads.has(s.call.name) &&
                          s.ids.slice(0, 12).map((id, j) => {
                            const x = rows.find((t) => t.id === id);
                            return x ? (
                              <button
                                key={j}
                                className="bound"
                                onClick={() => jump(x)}
                              >
                                {x.title} ↗
                              </button>
                            ) : null;
                          })}
                      </div>
                    ))}
                  </div>
                )}
                {!!batch.changes.length && (
                  <div className="reviewRows">
                    <Sequence
                      rows={batch.changes.filter(
                        (t) => !excluded.includes(t.id),
                      )}
                    />
                    {batch.changes.map((x) => (
                      <label className="diff3" key={x.id}>
                        <input
                          type="checkbox"
                          disabled={saving || retry}
                          checked={!excluded.includes(x.id)}
                          onChange={(e) =>
                            exclude(
                              e.target.checked
                                ? excluded.filter((i) => i !== x.id)
                                : [...excluded, x.id],
                            )
                          }
                        />
                        <div>
                          <b>
                            {x.title} · {x.rev ? "更新" : "新建"}
                            {labels[x.kind]}
                          </b>
                          <pre>
                            {describe(
                              x,
                              rows.find((t) => t.id === x.id),
                              [...batch.changes, ...rows],
                            )}
                          </pre>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
                <div className="row commitBar">
                  <button
                    className="btn"
                    disabled={saving || retry}
                    onClick={() => assign(batch.steps.map((t) => t.call))}
                  >
                    编辑步骤
                  </button>
                  <button
                    className="btn"
                    disabled={saving}
                    onClick={() => change("")}
                  >
                    取消
                  </button>
                  <button
                    className="btn"
                    disabled={saving || retry}
                    onClick={stash}
                  >
                    <Pause size={15} />
                    稍后
                  </button>
                  <span className="spacer" />
                  {batch.changes.length > 0 && (
                    <button
                      className="btn primary"
                      disabled={
                        saving || !filtered.length || (used.current && !retry)
                      }
                      onClick={commit}
                    >
                      {retry ? "复用原编号重试" : "确认执行"} ·{" "}
                      {filtered.length}
                    </button>
                  )}
                  {!batch.changes.length && batch.effects.length > 0 && (
                    <button
                      className="btn primary"
                      onClick={() => effect(batch)}
                    >
                      打开
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        ) : stage === "历史" ? (
          <>
            {chat.history8(() => mode("任务"))}
            {suspended.map((t) => (
              <div className="cmdRow" key={t.id}>
                <Pause size={15} />
                <b>{t.calls.map((c) => safeName(c.name)).join("、")}</b>
                <button
                  onClick={() => {
                    if (jobs.some((j) => j.id === t.id)) {
                      error("该计划已有提交记录，请先检查操作历史，避免重复");
                      return;
                    }
                    assign(t.calls);
                    mode("任务");
                    void preview("", t.calls, t);
                  }}
                >
                  继续核对
                </button>
                <button
                  onClick={() => sync(suspended.filter((i) => i.id !== t.id))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {jobs.map((j) => (
              <details key={j.id} className="agentStep">
                <summary>
                  {j.status} · {j.steps.map(safeName).join("、")} ·{" "}
                  {new Date(j.at).toLocaleString()}
                </summary>
                {j.ids.map((id) => {
                  const x = a.items.find((t) => t.id === id);
                  return x ? (
                    <button key={id} className="cmdRow" onClick={() => jump(x)}>
                      {x.title} v{x.rev} ↗
                    </button>
                  ) : (
                    <p key={id}>记录已移除</p>
                  );
                })}
              </details>
            ))}
          </>
        ) : (
          <>
            <p>只保存你主动收藏的本地指令。点击可重新编辑。</p>
            {memory.map((t) => (
              <div className="row" key={t}>
                <button
                  className="cmdRow crop"
                  onClick={() => {
                    change(t);
                    mode("任务");
                  }}
                >
                  {t}
                </button>
                <button onClick={() => pinned(memory.filter((v) => v !== t))}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </>
        )}
        {err && (
          <div role="alert" className="notice">
            {err}
          </div>
        )}
      </div>
    </section>
  );
}
