import {Meeting11} from "./Meeting11";
import {Cover11} from "./Files10";
import {foldersOf,folderPath} from "./workspace11";
import { useState, useEffect, useRef, ReactNode } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  CalendarDays,
  ChevronRight,
  Check,
  Clock3,
  Clipboard,
  Database,
  Ellipsis,
  File,
  FilePenLine,
  FlaskConical,
  FolderOpen,
  GripVertical,
  LayoutGrid,
  Link2,
  List,
  ListTodo,
  Orbit,
  Pencil,
  Plus,
  Presentation,
  Search,
  Settings2,
  Star,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { Actions } from "./types";
import { dateKey, makeItem, Item, labels, refOf, searchable } from "./model";
import { Select } from "./Select";
import { Pop } from "./ui";
import { DateInput } from "./DateInput";
import { useInline } from "./edit8";
import { Plan10, Task10 } from "./Plan10";
import { Files10, Attach10 } from "./Files10";
import { sections10 } from "./Shell10";
import {
  attached10,
  bindings,
  isData,
  owner10,
  scoped,
  openTasks,
  fallsIn,
  descendants,
  group10,
  personal10,
  recent10,
} from "./workspace10";
export const views10 = [
  "tasks",
  "today",
  "calendar",
  "overview",
  "inbox",
  "experiments",
  "meetings",
  "files",
  "records",
  "folder",
  "favorites",
  "recent",
  "templates",
  "methods",
  "knowledge",
];
type Props = { a: Actions; page: string; entry: string; calendar: ReactNode };
const date = (x: Item) =>
  new Date(x.updatedAt).toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
  });
const matches = (t: Item, q: string) =>
  [
    searchable(t),
    t.number10,
    t.date,
    t.design10,
    t.results10,
    t.sourceLocal?.name,
  ]
    .join(" ")
    .toLowerCase()
    .includes(q.toLowerCase());
function Star10({ a, x }: { a: Actions; x: Item }) {
  return (
    <button
      className="icon10"
      aria-label={x.favorite10 ? "取消收藏" : "收藏"}
      onClick={() =>
        void a.save([{ ...x, favorite10: !x.favorite10 }], "").catch(a.error)
      }
    >
      <Star fill={x.favorite10 ? "currentColor" : "none"} />
    </button>
  );
}
function Row10({ a, x, extra }: { a: Actions; x: Item; extra?: ReactNode }) {
  return (
    <div className="record10">
      <button className="title10" onClick={() => a.open(x)}>
        <span>{x.template8 ? "模板" : labels[x.kind]}</span>
        <strong>{x.title}</strong>
      </button>
      {extra}
      <span>{date(x)}</span>
      {x.kind !== "run" && !x.locked8 && <Star10 x={x} a={a} />}
    </div>
  );
}
function Text10({
  a,
  x,
  field,
  hint,
}: {
  a: Actions;
  x: Item;
  field: string;
  hint: string;
}) {
  const { x: t, patch, state } = useInline(a, x);
  return (
    <div className="text10">
      <textarea
        aria-label={hint}
        placeholder={hint}
        value={t[field] || ""}
        onChange={(e) => patch({ [field]: e.target.value })}
      />
      {state && <span>{state}</span>}
    </div>
  );
}
const modules = [
  "简介",
  "研究目标",
  "近期实验",
  "今日任务",
  "等待与跟进",
  "里程碑",
  "最近更新",
  "研究成果",
  "项目简报",
];
function Overview10({ a, rows }: { a: Actions; rows: Item[] }) {
  const p = a.projects.find((y) => y.id === a.scope10),
    key = "dashboard10." + a.ws + a.scope10;
  const [order, set] = useState<string[]>(
    () => JSON.parse(localStorage.getItem(key) || "null") || modules,
  );
  const tasks = openTasks(rows);
  const data: Record<string, Item[]> = {
    近期实验: rows.filter((t) => t.kind === "experiment" && !t.experimentId),
    今日任务: tasks.filter((t) => !group10(t) && fallsIn(t, "今日", "", "")),
    等待与跟进: tasks.filter((t) => group10(t) === 1),
    里程碑: tasks.filter(
      (t) => t.milestone10 || (t.dueOn && t.status !== "done"),
    ),
    最近更新: rows.filter((t) => t.kind !== "task"),
    研究成果: rows.filter(
      (t) => ["run", "paper", "snapshot"].includes(t.kind) || t.results10,
    ),
  };
  function save(v: string[]) {
    localStorage.setItem(key, JSON.stringify(v));
    set(v);
  }
  return (
    <div className="scroll10 overview10">
      <div className="toolbar10">
        <h1>{p?.title || (a.scope10 ? "个人空间" : "全部项目")}</h1>
        <div className="row10">
          {p && (
            <button title="编辑项目" onClick={() => a.edit(p)}>
              <Pencil />
            </button>
          )}
          <Pop title="自定义总览" cls="icon10" button={<Settings2 />}>
            {(close) => (
              <div className="menu10">
                {[...order, ...modules.filter((t) => !order.includes(t))].map(
                  (s, i) => (
                    <div className="row10" key={s}>
                      <button
                        onClick={() =>
                          save(
                            order.includes(s)
                              ? order.filter((t) => s !== t)
                              : [...order, s],
                          )
                        }
                      >
                        {order.includes(s) && <Check />}
                        {s}
                      </button>
                      {i > 0 && order.includes(s) && (
                        <button
                          title="上移"
                          onClick={() => {
                            const o = [...order];
                            o.splice(i, 1);
                            o.splice(i - 1, 0, s);
                            save(o);
                          }}
                        >
                          <ArrowUp />
                        </button>
                      )}
                    </div>
                  ),
                )}
              </div>
            )}
          </Pop>
        </div>
      </div>
      <div className="overviewGrid10">
        {[0, 1].map((column) => (
          <div key={column}>
            {order
              .filter(
                (s) =>
                  Number(
                    ["今日任务", "等待与跟进", "里程碑", "项目简报"].includes(
                      s,
                    ),
                  ) === column,
              )
              .map((s) => {
                const list = data[s];
                if (!list && !p && s !== "项目简报") return null;
                if (s === "简介")
                  return p?.body ? <p key={s}>{p.body}</p> : null;
                if (s === "研究目标" && p)
                  return (
                    <section key={s}>
                      <h3>{s}</h3>
                      <Text10 a={a} x={p} field="goals10" hint="写下研究目标" />
                    </section>
                  );
                if (s === "项目简报")
                  return (
                    <button
                      key={s}
                      className="action10"
                      onClick={() =>
                        a.agent?.(
                          "结合项目目标、近期实验和待办，整理一份简报。列出进展、需要跟进的事和下一步，注明相关记录。",
                          p,
                        )
                      }
                    >
                      <Orbit />
                      生成项目简报
                    </button>
                  );
                if (!list?.length && !["近期实验", "今日任务"].includes(s))
                  return null;
                return (
                  <section key={s}>
                    <div className="row10">
                      <h3>{s}</h3>
                      <span>{list.length}</span>
                      {s === "近期实验" || s === "今日任务" ? (
                        <button
                          title={"添加" + s}
                          onClick={() =>
                            a.create(s === "近期实验" ? "experiment" : "task", {
                              date: dateKey(),
                            })
                          }
                        >
                          <Plus />
                        </button>
                      ) : null}
                    </div>
                    {list
                      .slice(0, 5)
                      .map((t) =>
                        ["task", "event"].includes(t.kind) ? (
                          <Task10 key={t.id} a={a} t={t} />
                        ) : (
                          <Row10 key={t.id} a={a} x={t} />
                        ),
                      )}
                    {!list.length && (
                      <button
                        className="empty10"
                        onClick={() =>
                          a.route10?.(
                            s === "近期实验" ? "experiments" : "tasks",
                            "",
                            a.scope10,
                          )
                        }
                      >
                        {s === "近期实验" ? "查看实验" : "安排今天"}
                        <ChevronRight />
                      </button>
                    )}
                  </section>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
function Detail10({
  a,
  item,
  rows,
  back,
}: {
  a: Actions;
  item: Item;
  rows: Item[];
  back: () => void;
}) {
  const meeting = item.kind === "meeting",
    parent = rows.find((t) => t.id === item.experimentId);
  const [tab, go] = useState("总览");
  const { x, state, patch, flush } = useInline(a, item);
  const linked = attached10(a.items, x),
    batches = linked.filter(
      (t) => t.kind === "experiment" && t.experimentId === x.id,
    );
  const tasks = openTasks(linked).filter((t) => t.kind !== "meeting"),
    notes = linked.filter((t) => ["idea", "note", "method"].includes(t.kind));
  const tabs = meeting
    ? ["总览", "会议记录", "汇报材料"]
    : ["总览", "实验设计", "实验记录", "实验数据", "结果与讨论"];
  const add = (kind: string) =>
    a.create(kind, {
      ...bindings(x),
      ...(kind === "task" ? { date: dateKey() } : {}),
      ...(kind === "note" ? { part10: tab } : {}),
    });
  const open = (t: Item) =>
    void flush()
      .then(() => a.open(t))
      .catch(a.error);
  return (
    <div className="frame10 detail10">
      <div className="toolbar10">
        <div className="row10">
          <button aria-label="返回列表" onClick={back}>
            <ArrowLeft />
            {meeting ? "会议与汇报" : "实验"}
          </button>
          {parent && (
            <button onClick={() => a.open(parent)}>
              <ChevronRight />
              {parent.title}
            </button>
          )}
          <span>{x.number10}</span>
        </div>
        <div className="row10">
          <span>{state}</span>
          <button
            title="请助手整理"
            onClick={() =>
              void flush()
                .then((t) =>
                  a.agent?.(
                    "请概括当前记录的进展，按日期整理相关资料和待办。",
                    t,
                  ),
                )
                .catch(a.error)
            }
          >
            <Orbit />
          </button>
          <button
            title={x.favorite10 ? "取消收藏" : "收藏"}
            onClick={() => patch({ favorite10: !x.favorite10 })}
          >
            <Star fill={x.favorite10 ? "currentColor" : "none"} />
          </button>
          {meeting && <button onClick={() => open(x)}>编辑会议</button>}
        </div>
      </div>
      <input
        className="name10"
        aria-label="记录名称"
        value={x.title}
        onChange={(e) => patch({ title: e.target.value })}
        onBlur={() => void flush().catch(a.error)}
      />
      <div className="row10 meta10">
        <DateInput
          type="date"
          placeholder={meeting?"会议日期":"记录日期"}
          aria-label="记录日期"
          value={x.date || ""}
          onChange={(e) => patch({ date: e.target.value })}
        />
        {meeting && (
          <DateInput
            type="time"
            placeholder="开始"
            aria-label="会议开始"
            value={x.time || ""}
            onChange={(e) => patch({ time: e.target.value })}
          />
        )}
        {meeting&&<DateInput type="time" aria-label="会议结束" placeholder="结束" value={x.endTime||""} onChange={e=>patch({endTime:e.target.value})}/>}
        {!meeting&&!parent&&<input aria-label="实验文件夹" placeholder="文件夹 / 子目录" value={x.folder11||""} onChange={e=>patch({folder11:e.target.value})} onBlur={e=>patch({folder11:folderPath(e.target.value)})}/>}
        <input
          placeholder="标签"
          key={x.id}
          defaultValue={(x.tags || []).join(" ")}
          onBlur={(e) =>
            patch({ tags: e.target.value.split(/[#，,、\s]+/).filter(Boolean) })
          }
        />
        <Attach10
          a={a}
          target={x}
          types={
            meeting
              ? [
                  "experiment",
                  "task",
                  "sourcefile",
                  "paper",
                  "note",
                  "dataset",
                  "reference",
                ]
              : ["task", "method", "meeting", "note", "reference"]
          }
        />
      </div>
      <div className="tabs10">
        {tabs.map((s) => (
          <button
            key={s}
            className={s === tab ? "sel10" : ""}
            onClick={() => go(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {tab === "实验数据" || tab === "汇报材料" ? (
        <Files10 a={a} target={x} />
      ) : (
        <div className="scroll10">
          {tab === "总览" ? (
            <>
              {meeting&&<Meeting11 a={a} x={x} flush={flush}/>}
              <div className="summary10">
                <button onClick={() => go(meeting ? "汇报材料" : "实验数据")}>
                  <Database />
                  {linked.filter(isData).length} 份资料
                </button>
                <span>
                  {tasks.filter((t) => t.status === "done").length} /{" "}
                  {tasks.length} 项完成
                </span>
                {!meeting && !parent && (
                  <button
                    onClick={() =>
                      a.create("experiment", {
                        projectId: x.projectId,
                        experimentId: x.id,
                      })
                    }
                  >
                    <Plus />
                    新建批次
                  </button>
                )}
              </div>
              {batches.map((t) => (
                <Row10
                  key={t.id}
                  a={a}
                  x={t}
                  extra={
                    <span>
                      {t.number10} · {t.date}
                    </span>
                  }
                />
              ))}
              <section>
                <div className="row10">
                  <h3>{meeting ? "行动项" : "关联任务"}</h3>
                  <button onClick={() => add("task")}>
                    <Plus />
                    添加任务
                  </button>
                </div>
                {["待办", "等待与跟进", "已完成"].map((s, i) => {
                  const list = tasks.filter((t) => group10(t) === i);
                  return !list.length ? null : (
                    <div key={s}>
                      <h4>
                        {s} · {list.length}
                      </h4>
                      {list.map((t) => (
                        <Task10 key={t.id} a={a} t={t} />
                      ))}
                    </div>
                  );
                })}
              </section>
              <section>
                <div className="row10">
                  <h3>记录与资料</h3>
                  <button onClick={() => add("note")}>
                    <Plus />
                    添加记录
                  </button>
                </div>
                {linked
                  .filter((t) => !tasks.includes(t) && !batches.includes(t))
                  .map((t) => (
                    <Row10 key={t.id} a={a} x={t} />
                  ))}
              </section>
            </>
          ) : (
            <>
              <textarea
                className="body10"
                placeholder={tab + "…"}
                aria-label={tab}
                value={
                  x[
                    tab === "实验设计"
                      ? "design10"
                      : tab === "结果与讨论"
                        ? "results10"
                        : "body"
                  ] || ""
                }
                onChange={(e) =>
                  patch({
                    [tab === "实验设计"
                      ? "design10"
                      : tab === "结果与讨论"
                        ? "results10"
                        : "body"]: e.target.value,
                  })
                }
              />
              {notes
                .filter(
                  (t) => !t.part10 || t.part10 === tab || t.part10 === "总览",
                )
                .map((t) => (
                  <Row10 key={t.id} a={a} x={t} />
                ))}
              <button className="action10" onClick={() => add("note")}>
                <Plus />
                添加富文本记录
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
function Catalog10({ a, rows, page, entry }: Props & { rows: Item[] }) {
  const meeting = page === "meetings",
    name = meeting ? "会议与汇报" : "实验";
  const [q, type] = useState(""),
    [sort, order] = useState("最近更新"),
    [folder, locate] = useState(""),
    [grid, tiles] = useState(false),
    [limit, more] = useState(50),
    [tag, filter] = useState("");
  const scroll = useRef(0),
    box = useRef<HTMLDivElement>(null);
  const item = rows.find((t) => t.id === entry);
  useEffect(() => {
    if (!entry && box.current) box.current.scrollTop = scroll.current;
  }, [entry]);
  if (item)
    return (
      <Detail10
        key={item.id}
        item={item}
        a={a}
        rows={rows}
        back={() => a.route10?.(page, "", a.scope10)}
      />
    );
  const source = rows.filter((t) =>
    meeting ? t.kind === "meeting" : t.kind === "experiment" && !t.experimentId,
  );
  const tags = Array.from(new Set<string>(source.flatMap((t) => t.tags || [])));
  const paths=foldersOf(source)
  const current=paths.includes(folder)?folder:""
  const list = source.filter(
    (t) =>
      (!current||folderPath(t.folder11)===current||folderPath(t.folder11).startsWith(current+"/"))&&
      (!tag || t.tags?.includes(tag)) &&
      (!q ||
        matches(t, q) ||
        rows.some((v) => v.experimentId === t.id && matches(v, q))),
  );
  if (sort !== "最近更新")
    list.sort((x, y) =>
      sort === "编号"
        ? (x.serial10 || 0) - (y.serial10 || 0)
        : sort === "日期"
          ? (y.date || "").localeCompare(x.date || "")
          : x.title.localeCompare(y.title),
    );
  const legacy = rows.filter(
    (t) =>
      !meeting && t.kind === "task" && t.activity === "实验" && matches(t, q),
  );
  return (
    <div className="frame10">
      <div className="toolbar10">
        <h2>{name}</h2>
        <button
          className="action10"
          onClick={() => a.create(meeting ? "meeting" : "experiment")}
        >
          <Plus />
          新建{name}
        </button>
      </div>
      <div className="row10 filter10">
        <input
          placeholder={
            meeting ? "搜索会议、日期或标签" : "搜索实验、编号、批次或日期"
          }
          value={q}
          onChange={(e) => type(e.target.value)}
        />
        {!meeting&&paths.length>0&&<Select aria-label="筛选文件夹" value={current} onChange={e=>{locate(e.target.value);more(50)}}>
          <option value="">全部文件夹</option>{paths.map(p=><option key={p} value={p}>{p}</option>)}
        </Select>}
        {!!tags.length && (
          <Select value={tag} onChange={(e) => filter(e.target.value)}>
            <option value="">所有标签</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        )}
        <Select
          aria-label="排序"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["最近更新", "日期", "名称", ...(meeting ? [] : ["编号"])].map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </Select>
        <button title="切换视图" onClick={() => tiles(!grid)}>
          {grid ? <List /> : <LayoutGrid />}
        </button>
      </div>
      <div
        ref={box}
        className="scroll10"
        onScroll={(e) => {
          const el = e.currentTarget;
          scroll.current = el.scrollTop;
          if (el.scrollTop + el.clientHeight > el.scrollHeight - 180)
            more(limit + 50);
        }}
      >
        {!grid && !!list.length && (
          <div className="catalog10 tableHead10">
            <span>名称</span>
            <span>{meeting ? "日期" : "批次"}</span>
            <span>资料</span>
            <span>更新</span>
          </div>
        )}
        <div className={grid ? "gallery10" : ""}>
          {list.slice(0, limit).map((t) => {
            const related = attached10(rows, t);
            return (
              <button
                className="catalog10"
                key={t.id}
                onClick={() => a.open(t)}
              >
                {grid&&<Cover11 rows={[t,...related]}/>}
                <strong>
                  {meeting ? <Presentation /> : <FlaskConical />}
                  <small>{t.number10}</small>
                  {t.folder11&&<small title={t.folder11}>{folderPath(t.folder11).split("/").pop()}</small>}
                  <span>{t.title}</span>
                </strong>
                <span>
                  {meeting
                    ? t.date
                    : related.filter((v) => v.kind === "experiment").length}
                </span>
                <span>{related.filter(isData).length}</span>
                <span>{date(t)}</span>
              </button>
            );
          })}
        </div>
        {!list.length && (
          <button
            className="empty10"
            onClick={() => a.create(meeting ? "meeting" : "experiment")}
          >
            <Plus />
            新建{name}
          </button>
        )}
        {!!legacy.length && (
          <details>
            <summary>旧版实验任务 · {legacy.length}</summary>
            {legacy.map((t) => (
              <Task10 a={a} t={t} key={t.id} />
            ))}
          </details>
        )}
      </div>
    </div>
  );
}
function Quick10({ a }: { a: Actions }) {
  const key = "quick10." + a.ws + "." + a.scope10;
  const [text, type] = useState(localStorage.getItem(key) || ""),
    [busy, lock] = useState(false);
  async function submit() {
    if (!text.trim() || busy) return;
    lock(true);
    try {
      await a.save(
        [
          {
            ...makeItem(
              "idea",
              text.trim().split("\n")[0].slice(0, 64),
              owner10(a.scope10),
            ),
            body: text,
          },
        ],
        "已收集",
      );
      type("");
      localStorage.removeItem(key);
    } catch (e) {
      a.error(e);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="quick10">
      <textarea
        autoFocus
        disabled={busy}
        value={text}
        placeholder="记下一个想法…"
        onChange={(e) => {
          type(e.target.value);
          localStorage.setItem(key, e.target.value);
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") void submit();
        }}
      />
      <button title="保存随手记" onClick={() => void submit()}>
        <Check />
      </button>
    </div>
  );
}
function Knowledge10({
  a,
  refs,
  format,
}: {
  a: Actions;
  refs: Item[];
  format: string;
}) {
  const year = (x: Item) =>
    String(x.year || x.published || x.date || "未标年").slice(0, 4);
  const citations = refs.map(
    (t) => "[" + t.title.replace(/[\\[\\]]/g, " ") + "](#ros-" + t.id + ")",
  );
  const ordered = [...refs].sort((x, y) => year(x).localeCompare(year(y)));
  const notes = (t: Item) =>
    attached10(a.items, t).filter((x) => x.kind === "note");
  const citation = (x: Item) => citations[refs.indexOf(x)];
  function save() {
    const txt =
      format === "对照表"
        ? [
            "| 文献 | 年份 | 期刊 | DOI |",
            "| --- | --- | --- | --- |",
            ...refs.map(
              (t) =>
                "| " +
                [citation(t), year(t), t.journal || "", t.doi || ""].join(
                  " | ",
                ) +
                " |",
            ),
          ].join("\n")
        : (format === "时间线" ? ordered : refs)
            .map(
              (t) =>
                "## " +
                year(t) +
                " · " +
                citation(t) +
                "\n\n" +
                (t.abstract || t.body || "") +
                "\n\n" +
                notes(t)
                  .map((n) => "- [" + n.title + "](#ros-" + n.id + ")")
                  .join("\n"),
            )
            .join("\n\n");
    const projects = new Set(refs.map((t) => t.projectId));
    const row = {
      ...makeItem(
        "note",
        "文献" + format + " · " + dateKey(),
        projects.size === 1 ? refs[0].projectId : undefined,
      ),
      body: txt,
      reading10: true,
      links10: refs.map((t) => t.id),
    };
    void a
      .save([row], "已保存到阅读笔记")
      .then(() => a.open(row))
      .catch(a.error);
  }
  return (
    <section className="knowledge10">
      <div className="row10">
        <h3>{format}</h3>
        <button onClick={save}>保存到阅读笔记</button>
      </div>
      {format === "对照表" ? (
        <table>
          <thead>
            <tr>
              {["文献", "年份", "期刊", "笔记"].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {refs.map((t) => (
              <tr key={t.id}>
                <td>
                  <button onClick={() => a.open(t)}>{t.title}</button>
                </td>
                <td>{year(t)}</td>
                <td>{t.journal}</td>
                <td>{notes(t).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div
          className={
            format === "思维导图"
              ? "mind10"
              : format === "时间线"
                ? "years10"
                : ""
          }
        >
          {(format === "时间线" ? ordered : refs).map((t) => (
            <article key={t.id}>
              <button onClick={() => a.open(t)}>
                <span>{year(t)}</span>
                {t.title}
              </button>
              {format === "大纲" && (
                <p>{(t.abstract || t.body || "").slice(0, 440)}</p>
              )}
              {notes(t).map((n) => (
                <button
                  className="child10"
                  key={n.id}
                  onClick={() => a.open(n)}
                >
                  {n.title}
                </button>
              ))}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
function Records10({ a, rows, page, entry }: Props & { rows: Item[] }) {
  const [q, type] = useState(""),
    [ids, select] = useState<string[]>([]),
    [format, mode] = useState("大纲");
  const folders = sections10(a),
    folder = folders.find((f) => f.key === entry),
    included = descendants(folders, entry);
  const titles: Record<string, string> = {
    records: "项目记录",
    folder: folder?.title || "分类",
    inbox: "收集箱",
    recent: "最近使用",
    favorites: "收藏",
    templates: "模板",
    methods: "方法",
    knowledge: "知识整理",
  };
  const [group, byGroup] = useState("");
  const recently = recent10(a.ws);
  const list = (page === "templates" ? a.items : rows).filter(
    (t) =>
      !t.deleted &&
      (
        {
          templates:
            t.kind === "method" &&
            t.template8 &&
            (!group || group === t.templateGroup10),
          methods: t.kind === "method" && !t.template8,
          inbox: t.kind === "idea" && !t.filed10,
          recent: recently.includes(t.id),
          records: !["task", "event"].includes(t.kind),
          favorites: t.favorite10,
          folder: included.has(t.section10),
          knowledge: t.kind === "reference",
        } as any
      )[page] &&
      matches(t, q),
  );
  if (page === "recent")
    list.sort((x, y) => recently.indexOf(x.id) - recently.indexOf(y.id));
  const selected = rows.filter((t) => ids.includes(t.id));
  const kind = page === "methods" || page === "templates" ? "method" : "note";
  function file(t: Item, k: string) {
    if (k === "note" || k === "task")
      void a
        .save(
          [
            { ...t, filed10: true },
            {
              ...makeItem(k, t.title, t.projectId),
              body: t.body,
              origin: refOf(t),
              files: t.files,
            },
          ],
          "已整理",
        )
        .catch(a.error);
    else
      void a
        .save([{ ...t, filed10: true, section10: k }], "已归类")
        .catch(a.error);
  }
  return (
    <div className="frame10">
      <div className="toolbar10">
        <h2>{titles[page]}</h2>
        {!["favorites", "recent", "inbox", "knowledge"].includes(page) && (
          <button
            className="action10"
            onClick={() => a.create(kind, { template8: page === "templates" })}
          >
            <Plus />
            {page === "templates" ? "模板" : labels[kind]}
          </button>
        )}
      </div>
      {page === "inbox" && <Quick10 a={a} />}
      {page === "records" && (
        <div className="tabs10">
          {sections10(a)
            .filter((v) => !v.hidden && !v.parent)
            .map((c) => (
              <button
                key={c.key}
                onClick={() => {
                  const standard = [
                    "experiments",
                    "files",
                    "meetings",
                    "writing",
                    "papers",
                  ].includes(c.key);
                  a.route10?.(
                    standard ? c.key : "folder",
                    standard ? "" : c.key,
                    a.scope10,
                  );
                }}
              >
                {c.title}
              </button>
            ))}
        </div>
      )}
      <div className="row10 filter10">
        <input
          value={q}
          onChange={(e) => type(e.target.value)}
          placeholder={"搜索" + titles[page]}
        />
        {page === "templates" && (
          <Select
            aria-label="模板分类"
            value={group}
            onChange={(e) => byGroup(e.target.value)}
          >
            <option value="">所有分类</option>
            {Array.from(
              new Set(
                a.items
                  .filter((t) => t.template8 && t.templateGroup10)
                  .map((t) => t.templateGroup10),
              ),
            ).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        )}
        {page === "knowledge" && (
          <>
            <Select value={format} onChange={(e) => mode(e.target.value)}>
              {["大纲", "时间线", "对照表", "思维导图"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
            <button
              disabled={!ids.length}
              onClick={() =>
                a.agent?.(
                  "请把以下文献整理成" +
                    format +
                    "，标注每条信息的来源，缺信息时留空。\n" +
                    selected
                      .map((t) =>
                        [t.title, t.doi, t.abstract, t.body]
                          .join("\n")
                          .slice(0, 2000),
                      )
                      .join("\n"),
                  selected[0],
                )
              }
            >
              <Orbit />
              整理 {ids.length}
            </button>
          </>
        )}
      </div>
      <div className="scroll10">
        {page === "knowledge" && !!selected.length && (
          <Knowledge10 a={a} refs={selected} format={format} />
        )}
        {list.map((t) => (
          <Row10
            key={t.id}
            a={a}
            x={t}
            extra={
              <>
                {page === "knowledge" && (
                  <button
                    className="check10"
                    aria-label={"选取 " + t.title}
                    aria-pressed={ids.includes(t.id)}
                    onClick={() =>
                      select(
                        ids.includes(t.id)
                          ? ids.filter((v) => v !== t.id)
                          : [...ids, t.id],
                      )
                    }
                  >
                    {ids.includes(t.id) && <Check />}
                  </button>
                )}
                {page === "templates" && t.templateGroup10 && (
                  <span>{t.templateGroup10}</span>
                )}
                {page === "templates" && !t.sections10 && (
                  <Pop title="使用模板" cls="action10" button="使用">
                    {(close) => (
                      <div className="menu10">
                        {["note", "paper", "task", "meeting", "experiment"].map(
                          (k) => (
                            <button
                              key={k}
                              onClick={() => {
                                a.create(k, {
                                  body: t.body,
                                  title: t.title,
                                  templateId: t.id,
                                });
                                close();
                              }}
                            >
                              {labels[k]}
                            </button>
                          ),
                        )}
                      </div>
                    )}
                  </Pop>
                )}
                {["records", "inbox", "folder"].includes(page) && (
                  <Pop title="整理" cls="icon10" button={<Ellipsis />}>
                    {(close) => (
                      <div className="menu10">
                        {page === "inbox" && (
                          <button
                            onClick={() => {
                              a.agent?.(
                                "请根据这条随手记，建议合适的项目和分类，先让我选择。",
                                t,
                              );
                              close();
                            }}
                          >
                            建议归属
                          </button>
                        )}
                        {page === "inbox" &&
                          ["note", "task"].map((k) => (
                            <button
                              key={k}
                              onClick={() => {
                                file(t, k);
                                close();
                              }}
                            >
                              转为{labels[k]}
                            </button>
                          ))}
                        {folders
                          .filter(
                            (f) =>
                              ![
                                "papers",
                                "experiments",
                                "files",
                                "meetings",
                                "writing",
                              ].includes(f.key),
                          )
                          .map((f) => (
                            <button
                              key={f.key}
                              onClick={() => {
                                file(t, f.key);
                                close();
                              }}
                            >
                              {f.title}
                            </button>
                          ))}
                        <button
                          onClick={() => {
                            a.edit(t);
                            close();
                          }}
                        >
                          编辑详情
                        </button>
                      </div>
                    )}
                  </Pop>
                )}
              </>
            }
          />
        ))}
        {!list.length && (
          <div className="empty10">
            {q ? "没有匹配的记录" : "暂无" + titles[page]}
          </div>
        )}
      </div>
    </div>
  );
}
export function Studio10(props: Props) {
  const { a, page, entry, calendar } = props,
    rows = scoped(a.items, a.scope10);
  if (page === "tasks" || page === "today" || page === "calendar")
    return (
      <Plan10
        a={a}
        rows={rows}
        entry={page === "calendar" ? "日历" : entry}
        calendar={calendar}
      />
    );
  if (page === "files") return <Files10 a={a} />;
  if (page === "overview") return <Overview10 a={a} rows={rows} />;
  if (["meetings", "experiments"].includes(page))
    return <Catalog10 {...props} rows={rows} />;
  return <Records10 {...props} rows={rows} />;
}
