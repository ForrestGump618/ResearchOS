import {ImportPapers} from "./Import88"
import {LibraryFilters,WritingFilters,clearTags,matchesTags} from "./Filters88"
import {DateInput} from "./DateInput"
import {Binding10,Sections10} from "./Shell10"
import {sequence10} from "./workspace10"
import { useState, useEffect, ReactNode, useRef } from "react";
import {
  Sun,
  Folder,
  BookOpen,
  ListChecks,
  CalendarDays,
  Database,
  PenLine,
  Plus,
  LayoutList,
  LayoutGrid,
  Search,
  Check,
  Circle,
  ChevronRight,
  Orbit,
  Columns2,
  PanelLeft,
  PanelRight,
  Archive,
  FolderPlus,
  FilePlus,
  Clock,
  Rows3,
  X,
} from "lucide-react";
import { Item, dateKey, makeItem, searchable, labels, refOf } from "./model";
import { Actions } from "./types";
import { Select } from "./Select";
import { IconBtn, Glyph, Pop } from "./ui";
import { Overview } from "./Overview";
import { TimeMap } from "./TimeMap";
import { Doc8, Thumb8 } from "./Doc8";
import {
  liveRows,
  phase,
  phases,
  category,
  inToday,
  setPhase,
  quickTask,
  useMethod,
} from "./studio";
import { ResourceTable } from "./ResourceTable";
import { asset, runFacts, isResearchResult, openResearchResult } from "./results";
import { links, pickSource, reviewSource } from "./evidence/record";
export const menus8 = [
  ["today", "今日", Sun],
  ["projects", "项目", Folder],
  ["papers", "文献", BookOpen],
  ["tasks", "任务", ListChecks],
  ["calendar", "日历", CalendarDays],
  ["assets", "数据", Database],
  ["writing", "写作", PenLine],
] as const;
const groups: Record<string, string[]> = {
  today: ["今日", "近七天", "待办", "等待与跟进", "提醒", "已完成"],
  projects: ["所有项目", "最近记录", "收件箱", "时间线", "讨论"],
  notes: ["最近记录", "收件箱", "讨论", "时间线"],
  project: [
    "总览",
    "任务",
    "时间线",
    "讨论",
    "项目记录",
    "文献",
    "数据集",
    "论文",
    "方法",
  ],
  papers: ["全部文献", "检索与发现", "阅读笔记", "未读", "在读", "已读", "已标注", "系统综述"],
  tasks: ["任务清单", "任务看板","时间线", "方法", "模板"],
  calendar: ["日历", "时间线"],
  assets: ["数据与分析", "文件", "全部资产", "分析结果"],
  writing: ["稿件"],
};
export function Resize8({
  name,
  min,
  max,
  initial,
  right = false,
}: {
  name: string;
  min: number;
  max: number;
  initial: number;
  right?: boolean;
}) {
  const key = "research.panel." + name;
  const set = (n: number) => {
    const v = Math.max(min, Math.min(max, n));
    document.documentElement.style.setProperty("--" + name + "8", v + "px");
    localStorage.setItem(key, String(v));
  };
  const get = () => Number(localStorage.getItem(key)) || initial;
  useEffect(() => {
    if (localStorage.getItem(key)) set(get());
  }, []);
  const start = useRef(0);
  return (
    <div
      className="resize8"
      tabIndex={0}
      role="separator"
      aria-label="调整分栏宽度"
      aria-orientation="vertical"
      onDoubleClick={() => set(initial)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = get() + (right ? 1 : -1) * e.clientX;
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          set(start.current + (right ? -1 : 1) * e.clientX);
      }}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight"].includes(e.key))
          set(get() + (right ? -1 : 1) * (e.key === "ArrowLeft" ? -12 : 12));
      }}
    />
  );
}
function New8({
  a,
  row,
  cancel,
}: {
  a: Actions;
  row: Item;
  cancel: () => void;
}) {
  const [x, change] = useState(row),
    [method, pick] = useState(""),
    [copy, duplicate] = useState(false),
    [busy, lock] = useState(false);
  const isProject = x.kind === "project",
    exp = x.kind === "task",
    idea = x.kind === "idea";
  const choices = a.items.filter(
    (t) =>
      t.kind === "method" &&
      !t.deleted &&
      (!t.projectId || t.projectId === x.projectId),
  );
  async function submit() {
    if (busy || !x.title.trim()) return;
    lock(true);
    try {
      let next: Item = { ...x, title: x.title.trim() };
      if(x.kind==="experiment"){
        const parent=a.items.find(t=>t.id===x.experimentId)
        if(x.experimentId&&(!parent||parent.projectId!==x.projectId))throw Error("请检查所属实验")
        next={...next,...sequence10(a.items,x.projectId,x.experimentId),date:x.date||dateKey()}
      }
      if (exp) {
        next = {
          ...next,
          kind: "task",
          ...setPhase(phase(x)),
        };
        const m = choices.find((t) => t.id === method);
        if (m) next = useMethod(next, m, copy || m.template8);
      }
      if (idea)
        next = {
          ...next,
          body: x.title.trim(),
          title: x.title.trim().split("\n")[0].slice(0, 64),
        };
      await a.save([next], "");
      const created = a.verify?.([next])[0] || next;
      cancel();
      if (!idea) a.open(created);
    } catch (e) {
      a.error(e);
    } finally {
      lock(false);
    }
  }
  return (
    <form
      className="new8"
      onKeyDown={(e) => {
        if (e.key === "Escape") cancel();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="bar8">
        <h3>
          {idea ? "随手记" : "新建" + (x.template8 ? "模板" : x.kind==="experiment"&&x.experimentId?"批次":x.kind==="paper"?"稿件":labels[x.kind])}
        </h3>
        <span className="spacer" />
        <IconBtn title="取消新建" onClick={cancel}>
          <X />
        </IconBtn>
      </div>
      {idea ? (
        <textarea
          autoFocus
          placeholder="记下灵感…"
          value={x.title}
          onChange={(e) => change({ ...x, title: e.target.value })}
        />
      ) : (
        <input
          autoFocus
          aria-label="名称"
          placeholder={(x.template8?"模板":x.kind==="paper"?"稿件":labels[x.kind])+"名称"}
          value={x.title}
          onChange={(e) => change({ ...x, title: e.target.value })}
        />
      )}
      {isProject ? (
        <>
          {a.items.some(t=>t.sections10&&t.template8)&&<Select aria-label="项目模板" value={x.structure10||""} onChange={e=>change({...x,structure10:e.target.value,sections10:a.items.find(t=>t.id===e.target.value)?.sections10})}><option value="">默认分类</option>{a.items.filter(t=>t.sections10&&t.template8).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</Select>}
          <textarea
            placeholder="简介（选填）"
            value={x.body}
            onChange={(e) => change({ ...x, body: e.target.value })}
          />
          <div className="bar8">
            <input className="iconPick11" aria-label="项目图标" placeholder="🐱" maxLength={16} value={x.icon11||""} onChange={e=>change({...x,icon11:Array.from(new Intl.Segmenter().segment(e.target.value.trim()))[0]?.segment||""})}/>
            {["#6b8796", "#688479", "#9a8066", "#8b809c", "#6e7783"].map(
              (c) => (
                <button
                  key={c}
                  className="dot8"
                  type="button"
                  aria-label={"项目颜色 " + c}
                  style={{ background: c }}
                  onClick={() => change({ ...x, color: c })}
                >
                  {x.color === c && <Check />}
                </button>
              ),
            )}
          </div>
        </>
      ) : (
        <>
          <Select
            aria-label="所属项目" disabled={!!(x.kind==="experiment"&&x.experimentId)}
            value={x.projectId || ""}
            onChange={(e) => {
              change({ ...x, projectId: e.target.value || undefined,experimentId:undefined,batchId:undefined,origin:undefined,discussionId:undefined });
              pick("");
            }}
          >
            <option value="">不归入项目</option>
            {a.projects
              .filter((t) => !t.archived)
              .map((t) => (
                <option value={t.id} key={t.id}>
                  {t.title}
                </option>
              ))}
          </Select>
          {x.template8&&<input placeholder="模板分类" value={x.templateGroup10||""} onChange={e=>change({...x,templateGroup10:e.target.value})}/>}
          {!idea&&!exp&&!x.template8&&a.items.some(t=>t.template8&&!t.sections10)&&<Select aria-label="从模板新建" value={x.templateId||""} onChange={e=>{const t=a.items.find(v=>v.id===e.target.value);change({...x,templateId:t?.id,body:t?.body||row.body})}}><option value="">空白文档</option>{a.items.filter(t=>t.template8&&!t.sections10).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</Select>}
          <Binding10 x={x} a={a} change={change}/>
          {x.kind==="experiment"&&<DateInput aria-label="实验日期" type="date" value={x.date||dateKey()} onChange={e=>change({...x,date:e.target.value})}/>}
          {exp&&<div className="row10"><DateInput type="date" aria-label="任务日期" value={x.date||""} onChange={e=>change({...x,date:e.target.value||undefined})}/><DateInput type="time" aria-label="任务时间" value={x.time||""} onChange={e=>change({...x,time:e.target.value||undefined})}/></div>}
          {exp && !!choices.length && (
            <>
              <Select
                aria-label="采用方法或模板"
                value={method}
                onChange={(e) => pick(e.target.value)}
              >
                <option value="">不用模板</option>
                {choices.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.title} · v{t.rev}
                  </option>
                ))}
              </Select>
              {method && (
                <label>
                  <input
                    type="checkbox"
                    checked={copy}
                    onChange={(e) => duplicate(e.target.checked)}
                  />{" "}
                  复制方法正文
                </label>
              )}
            </>
          )}
        </>
      )}
      <button
        type="submit"
        className="btn primary"
        disabled={busy || !x.title.trim()}
      >
        {idea ? "记下" : "创建"}
      </button>
    </form>
  );
}
type Props = {
  a: Actions;
  doc?: Item;
  start?: Item;
  cancel: () => void;
  close: () => void;
  page: string;
  entry: string;
  pid?: string;
  go: (to: string, tab?: string, pid?: string) => void;
  project?: Item;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  dock: boolean;
  children: ReactNode;
};
export function Workbench({
  a,
  page,
  entry,
  pid,
  project: p,
  go,
  children,
  doc,
  close,
  collapsed,
  setCollapsed,
  start,
  cancel,
  dock,
}: Props) {
  const area = p ? "project" : page === "explore" ? "papers" : page === "experiments"?"tasks":page;
  const tabs = groups[area] || groups.today;
  const tab = area==="writing"?"稿件":
    page === "explore"
      ? "检索与发现"
      : entry === "看板" || entry==="实验看板" ? "任务看板" : entry==="全部实验"?"任务清单"
        : entry || tabs[0];
  const [focus, expand] = useState(false),
    [query, filter] = useState(""),
    [grid, tiles] = useState(false),
    [quick, type] = useState(""),
    [other, pair] = useState(""),
    [sorting, drag] = useState(""),
    [name, label] = useState(""),
    [writing, outline] = useState(false);
  const key = "stages8." + a.ws;
  const defaults=[phases[0],phases[4]];
  const [stages, custom] = useState<string[]>(() => {
    try {
      return Array.from(new Set([...defaults,...(JSON.parse(localStorage.getItem(key) || "[]") as string[]).filter(t=>!phases.includes(t)&&t!=="待开始")]))
    } catch {
      return defaults;
    }
  });
  const live = liveRows(a.items),
    projects = live.filter((x) => x.kind === "project"),
    scope = live.filter((x) => !pid || x.projectId === pid || x.shared10?.includes(pid));
  const [manuscript,setManuscript]=useState(["",""]),[rules,changeRules]=useState(clearTags)
  useEffect(()=>{setManuscript(["",""]);changeRules(clearTags)},[page,pid])
  const parallel = live.find((x) => x.id === other && x.id !== doc?.id);
  useEffect(() => {
    filter("");
    tiles(false);
    type("");
  }, [page, entry, pid]);
  useEffect(() => {
    if (!doc) {
      expand(false);
      pair("");
      outline(false);
    }
  }, [doc?.id]);
  const match = (x: Item) =>
    !query || searchable(x).toLowerCase().includes(query.toLowerCase());
  const records = scope.filter(
    (x) => !["project", "event", "task", "delivery"].includes(x.kind),
  );
  const data = area === "assets",
    all = tab === "全部资产",
    timeline = tab === "时间线",
    rec = ["最近记录", "项目记录", "收件箱"].includes(tab);
  const kind =
    tab==="阅读笔记"?"note":tab === "讨论"
      ? "meeting"
      : rec
        ? "note"
        : tab === "方法" || tab === "模板"
          ? "method"
          : tab === "样本"
            ? "sample"
            : area === "papers"
              ? "reference"
              : area === "writing"
                ? "paper"
                : area === "tasks"
                  ? "task"
                  : data
                    ? tab === "文件"
                      ? "sourcefile"
                      : "dataset"
                    : area === "today" || tab === "任务" || timeline
                      ? "task"
                      : "project";
  const readingNotes = new Set<string>();
  if (area === "papers" && tab === "阅读笔记") {
    for (const item of scope) {
      if (item.kind === "reference")
        for (const link of item.sourceRefs || []) readingNotes.add(link.id);
      if (
        item.kind === "note" &&
        item.sourceRefs?.some((r: Item) => r.kind === "reference")
      )
        readingNotes.add(item.id);
    }
  }
  const list = scope
    .filter((x) => {
      if (timeline) return x.kind === "task";
      if (area === "today") return inToday(x, tab);
      if (rec)
        return (
          !["project", "event", "task", "delivery"].includes(x.kind) &&
          (tab !== "收件箱" || !x.projectId)
        );
      if (data)
        return all
          ? asset(x)
          : tab === "文件"
            ? x.kind === "sourcefile"
            : tab === "分析结果"
              ? isResearchResult(x)
              : ["analysis", "dataset"].includes(x.kind) || isResearchResult(x);
      if (area === "papers")
        return tab === "阅读笔记"
          ? x.kind === "note" &&
              (x.reading10 || x.quote ||
                x.origin?.kind === "reference" ||
                readingNotes.has(x.id))
          : x.kind === "reference" && matchesTags(x,rules) &&
              (!["未读","在读","已读"].includes(tab)||(x.read11||"未读")===tab)&&
              (tab !== "已标注" || x.annotations?.length || x.body);

      if (kind === "paper")return x.kind==="paper"&&(!manuscript[0]||(x.writingType||"论文")===manuscript[0])&&(!manuscript[1]||(x.writingStage||"起草")===manuscript[1])
      if (kind === "method")
        return x.kind === "method" && (tab !== "模板" || x.template8);
      return x.kind === kind;
    })
    .filter(match);
  if (kind === "task")
    list.sort((x, y) =>
      ((x.dueOn || x.date || "z") + (x.time || "")).localeCompare(
        (y.dueOn || y.date || "z") + (y.time || ""),
      ),
    );
  function choose(t: string) {
    const link: Record<string, string[]> = {
      文献: ["papers"],
      任务:["tasks","任务清单"],
      论文: ["writing"],
      数据集: ["assets"],
      方法: ["tasks", "方法"],
      讨论: ["", "讨论"],
      看板: ["tasks", "任务看板"],
      甘特图: ["", "时间线"],
    };
    if (t === "检索与发现") go("explore", "", pid);
    else if (p && link[t]) go(link[t][0] || page, link[t][1], pid);
    else go(page === "explore" ? "papers" : page, t, pid);
  }
  const [importFiles,doImport]=useState<File[]>()
  useEffect(()=>{doImport(undefined)},[pid,page])
  function create() {
    if(kind==="reference"){doImport([]);return}
    a.create(kind, {
      projectId: kind === "project" || tab === "收件箱" ? undefined : pid,
      ...(kind === "paper"
        ? { writingType: manuscript[0]||"论文",writingStage:manuscript[1]||"起草" }
        : {}),
      ...(tab === "模板" ? { template8: true } : tab==="阅读笔记"?{reading10:true}:{}),
    });
  }
  function done(x: Item) {
    void a
      .save(
        [
          {
            ...x,
            ...setPhase(x.status==="done"?phases[0]:phases[4]),
          },
        ],
        "",
      )
      .catch(a.error);
  }
  function row(x: Item) {
    const task = x.kind === "task",
      pic = x.files?.find((f) => /\.(png|jpe?g|webp)$/i.test(f.name)),
      parent = projects.find((p) => p.id === x.projectId);
    return (
      <div
        key={x.id}
        className={"entry8" + (doc?.id === x.id ? " chosen8" : "")}
      >
        {task && !x.locked8 && (
          <IconBtn
            title={x.status === "done" ? "重新打开" : "完成任务"}
            onClick={() => done(x)}
          >
            {x.status === "done" ? <Check /> : <Circle />}
          </IconBtn>
        )}
        <button className="line8" onClick={() => openResearchResult(x, a.open)}>
          {pic ? (
            <Thumb8 f={pic} />
          ) : x.kind === "project" ? (
            <i className="dot" style={{ background: x.color || "#77919e" }} />
          ) : !task ? (
            <Glyph kind={x.kind} />
          ) : null}
          <span className="grow">
            <strong className="crop">{x.title}</strong>
            {(rec || kind === "reference" || x.kind === "project" || grid) &&
              x.body && (
                <span className="excerpt8">
                  {x.body.replace(/[#*>_]/g, "").slice(0, 130)}
                </span>
              )}
          </span>
          {task && x.status!=="done" && phase(x)!==phases[0] && <span className="chip8">{phase(x)}</span>}
          {x.tags?.slice(0, 2).map((t: string) => (
            <span key={t} className="chip8">
              {t}
            </span>
          ))}
          {!pid && parent && <span className="meta8 crop">{parent.title}</span>}
          <time>
            {task || x.kind === "event"
              ? [x.date || x.dueOn, x.time].join(" ")
              : x.updatedAt.slice(5, 10)}
          </time>
        </button>
      </div>
    );
  }
  const byMonth = Array.from(new Set(list.map((x) => x.updatedAt.slice(0, 7))));
  const outline8 = doc?.kind === "paper" && writing && !dock;
  const active = !!(
    doc &&
    (focus ||
      dock ||
      parallel ||
      ["experiments","meetings"].includes(page) || outline8 ||
      doc.kind === "reference" ||
      doc.kind === "paper")
  );
  const details = (x: Item, second = false) => (
    <Doc8
      key={x.id}
      item={x}
      a={a}
      stages={stages} review88={area==="papers"&&tab==="系统综述"}
      close={() => (second ? pair("") : close())}
      open={a.open}
      expanded={focus}
      expand={() => {
        pair("");
        expand(!focus);
      }}
      columns={!active}
      compare={second ? undefined : () => pair("pick")}
    />
  );
  const resultPage = data && tab === "分析结果";
  const newAnalysis = () => {
    const project = projects.find((v) => v.id === pid);
    if (a.agent) a.agent("请先列出可用于本次分析的数据版本，确认研究问题、分析单位和纳排规则，再按选定版本执行并回传可追溯结果。", project);
    else a.create("analysis", { projectId: pid });
  };
  const registerResult = () => window.dispatchEvent(new CustomEvent("ros:studio", { detail: { mode: "register", pid } }));
  const head = (
    <div className={"bar8 head8"+(kind==="reference"?" libraryBar89":"")}>
      {area==="papers"&&["全部文献","未读","在读","已读"].includes(tab)?
        <Select aria-label="按阅读进度筛选" value={tab} onChange={e=>choose(e.target.value)}>
          {["全部文献","未读","在读","已读"].map(s=><option key={s}>{s}</option>)}
        </Select>:<h2 className="crop">{all?"项目资源":tab}</h2>}
      {kind==="reference"&&<LibraryFilters key={pid} id={a.ws+"."+pid} scope={scope} rule={rules} change={changeRules}/>}
      <span className="spacer" />
      {(scope.some(t=>t.kind===kind)||!!query||resultPage||rec||data)&&<label className="find8">
        <Search />
        <input
          placeholder={all ? "搜索项目资源" : kind==="paper"?"搜索稿件":resultPage ? "筛选运行" : "筛选"+(tab==="所有项目"?"项目":labels[kind])}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
      </label>}
      {(data || rec) && (
        <IconBtn title={grid ? "列表" : "缩略图"} onClick={() => tiles(!grid)}>
          {grid ? <LayoutList /> : <LayoutGrid />}
        </IconBtn>
      )}
      {data && !resultPage && (
        <IconBtn title="新建分析" onClick={() => a.create("analysis")}>
          <Rows3 />
        </IconBtn>
      )}
      {resultPage ? <>
        <button className="btn" onClick={registerResult}>接收外部结果</button>
        <button className="btn primary" onClick={newAnalysis}><Plus />委托新分析</button>
      </> : <button className="btn primary localAdd92" onClick={create} title={kind==="reference"?"添加文献":"新建"+(tab==="模板"?"模板":kind==="paper"?"稿件":labels[kind])}>
        <Plus />
        <span>{tab === "模板" ? "模板" : kind==="paper"?"新建稿件":kind==="reference"?"添加文献":labels[kind]}</span>
      </button>}
    </div>
  );
  const groups8 = rec ? (
    <>
      {byMonth.map((month, i) => (
        <details key={month} open={i < 2}>
          <summary>{month}</summary>
          {[...projects, undefined].map((p) => {
            const rows = list.filter(
              (t) => t.updatedAt.startsWith(month) && t.projectId === p?.id,
            );
            return rows.length ? (
              <details key={p?.id || "none"} open>
                <summary>
                  {p?.title || "未归档"}　{rows.length}
                </summary>
                <div className={grid ? "grid8" : ""}>{rows.map(row)}</div>
              </details>
            ) : null;
          })}
        </details>
      ))}
    </>
  ) : null;
  const board = (
    <div className="board8">
      {[...new Set([...stages, ...list.map(phase)])].sort((a,b)=>Number(a==="已完成")-Number(b==="已完成")).map((s) => (
        <section
          key={s}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const x = list.find((t) => t.id === sorting);
            if (x && !x.locked8)
              void a.save([{ ...x, ...setPhase(s) }], "").catch(a.error);
            drag("");
          }}
        >
          <h4>
            {s}　{list.filter((x) => phase(x) === s).length}
            <IconBtn
              title={"新增 · " + s}
              onClick={() => a.create("task", { projectId:pid, ...setPhase(s) })}
            >
              <Plus />
            </IconBtn>
          </h4>
          {list
            .filter((x) => phase(x) === s)
            .map((x) => (
              <button
                className="tile8"
                key={x.id}
                draggable={!x.locked8}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", x.id);
                  drag(x.id);
                }}
                onDragEnd={() => drag("")}
                onClick={() => a.open(x)}
              >
                  <div className="taskTitle9"><span className="crop">{x.title}</span>{x.status==="done" && <Check size={15}/>}</div>
                  {x.checklist?.length>0 && <span className="mini9"><ListChecks size={14}/>{x.checklist.filter((t:any)=>t.done).length} / {x.checklist.length}</span>}
                  <time>
                  {x.date || projects.find((t) => t.id === x.projectId)?.title}
                </time>
              </button>
            ))}
        </section>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const next = [...new Set([...stages, name.trim()])];
          if (name.trim()) {
            localStorage.setItem(key, JSON.stringify(next));
            custom(next);
            label("");
          }
        }}
      >
        <input
          value={name}
          placeholder="+ 添加状态"
          onChange={(e) => label(e.target.value)}
        />
      </form>
    </div>
  );
  const left = (
    <aside className="tree8 stack8">
      <div className="scroll8">
        {!p && area !== "projects" && area !== "notes" && (
          <Select
            aria-label="项目范围"
            value={pid || ""}
            onChange={(e) => go(page, entry, e.target.value)}
          >
            <option value="">全部项目</option>
            {projects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </Select>
        )}
        {p && (
          <button onClick={() => go("projects")}>
            <Folder />
            所有项目
          </button>
        )}
        {tabs.map((t) => (
          <button
            key={t}
            aria-current={t === tab ? "page" : undefined}
            onClick={() => choose(t)}
          >
            {t === "时间线" ? (
              <Clock />
            ) : t === "检索与发现" ? (
              <Search />
            ) : t === "收件箱" ? (
              <Archive />
            ) : null}
            {t}
          </button>
        ))}
        {(p || area === "projects" || area === "notes") && (
          <>
            <h4>项目</h4>
            {projects.map((x) => (
              <button
                key={x.id}
                aria-current={x.id === p?.id ? "page" : undefined}
                onClick={() => go(x.id)}
              >
                <i className="dot" style={{ background: x.color }} />
                <span className="crop">{x.title}</span>
              </button>
            ))}
          </>
        )}
        {active && (
          <>
            <h4>工作列表</h4>
            {list.slice(0, 50).map((x) => (
              <button
                key={x.id}
                aria-current={doc?.id === x.id ? "page" : undefined}
                onClick={() => a.open(x)}
              >
                <Glyph kind={x.kind} />
                <span className="crop">{x.title}</span>
              </button>
            ))}
          </>
        )}
      </div>
      <Resize8 name="tree" initial={222} min={200} max={260} />
    </aside>
  );
  return (
    <div
      className={
        "work8" +
        (active ? " active8" : "") +
        (doc ? " withDoc8" : "") +
        (dock ? " dock8" : "")
      }
    >

      {!active && (
        <div
          className="center8 stack8"
          onDragOver={(e) => {
            if (data||kind==="reference") e.preventDefault();
          }}
          onDrop={(e) => {
            if(kind==="reference"&&e.dataTransfer.files.length){e.preventDefault();e.stopPropagation();doImport(Array.from(e.dataTransfer.files));return}
            if (data && e.dataTransfer.files.length) {
              e.preventDefault();
              e.stopPropagation();
              a.file?.(e.dataTransfer.files[0]);
            }
          }}
        >
          {!start&&<Sections10 a={a} page={page} entry={entry}/>}
          {children ||
            (timeline ? (
              <TimeMap a={a} rows={scope} p={p} />
            ) : p && tab === "总览" ? (
              <div className="scroll8">
                <Overview a={a} rows={scope} p={p} choose={choose} />
              </div>
            ) : (
              <>
                {head}
                {kind==="paper"&&scope.some(t=>t.kind==="paper")&&<WritingFilters value={manuscript} set={setManuscript}/>}
                {kind === "task" && (
                  <form
                    className="bar8 fast8"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        const t = quickTask(
                          quick,
                          pid,
                          dateKey(),
                          tab === "今日" ? dateKey() : undefined,
                        );
                        await a.save([t], "");
                        type("");
                      } catch (err) {
                        a.error(err);
                      }
                    }}
                  >
                    <Plus />
                    <input
                      aria-label="快速添加任务"
                      value={quick}
                      onChange={(e) => type(e.target.value)}
                      placeholder="添加任务，例 明天下午3点 整理记录 #随访"
                    />
                  </form>
                )}
                {resultPage && !list.length ? (
                  <div className="scroll8 content8">
                    {query ? <button className="blank8" onClick={() => filter("")}>没有匹配运行，清除筛选</button> :
                      <button className="blank8" onClick={() => choose("数据与分析")}><Database />选择已有数据</button>}
                  </div>
                ) : tab === "任务看板" ? (
                  board
                ) : data && !grid ? (
                  <div className="library data8 stack8">
                    <ResourceTable
                      key={tab + pid}
                      a={a}
                      rows={list}
                      local={!all}
                    />
                  </div>
                ) : (
                  <div className="scroll8 content8">
                    {rec ? (
                      groups8
                    ) : (
                      <div className={grid ? "grid8" : ""}>{list.map(row)}</div>
                    )}
                    {!list.length && !query && !["paper","reference"].includes(kind) && (
                      <button className="blank8" onClick={create}>
                        <FilePlus />
                        新建{labels[kind]}
                      </button>
                    )}
                  </div>
                )}
              </>
            ))}
        </div>
      )}
      {importFiles&&<ImportPapers a={a} pid={pid} initial={importFiles} close={()=>doImport(undefined)}/>}
      {start ? <New8 key={start.id} a={a} row={start} cancel={cancel} /> : null}
      {doc && (
        <div className="details8 stack8">
          {!active && (
            <Resize8 name="detail" initial={455} min={345} max={900} right />
          )}
          {doc.kind === "paper" && !dock && (
            <button className="sideToggle8" onClick={() => outline(!writing)}>
              <PanelRight />
              大纲与证据
            </button>
          )}
          {details(doc)}
        </div>
      )}
      {other === "pick" && (
        <div className="new8">
          <div className="bar8">
            <h3>并排查看</h3>
            <span className="spacer" />
            <IconBtn title="返回" onClick={() => pair("")}>
              <X />
            </IconBtn>
          </div>
          <div className="scroll8">
            {records
              .filter(
                (t) =>
                  t.id !== doc?.id &&
                  ["reference", "paper", "note", "method", "idea"].includes(
                    t.kind,
                  ),
              )
              .map((t) => (
                <button key={t.id} className="line8" onClick={() => pair(t.id)}>
                  {t.title}
                </button>
              ))}
          </div>
        </div>
      )}
      {parallel && doc && (
        <div className="details8 stack8">{details(parallel, true)}</div>
      )}
      {outline8 && (
        <div className="outline8 scroll8">
          <h4>章节</h4>
          {doc.body
            .split("\n")
            .filter((s) => /^#+ /.test(s))
            .map((s, i) => (
              <button
                key={i}
                onClick={() =>
                  document
                    .querySelectorAll(
                      ".doc8 .ProseMirror :is(h1,h2,h3,h4,h5,h6)",
                    )
                    [i]?.scrollIntoView({ block: "center" })
                }
              >
                {s.replace(/^#+ /, "")}
              </button>
            ))}
          <h4>证据</h4>
          {links(doc).map((link) => {
            const t = pickSource(doc, link, live);
            const pinned = t?.rev === link.rev;
            const warnings = reviewSource(doc, link, live);
            return <button key={link.key} disabled={!t || !pinned} onClick={() => t && openResearchResult(t, a.open)}>
              <span style={{ overflowWrap: "anywhere" }}>
                {link.title} · v{link.rev}
                {t && pinned && runFacts(t) && <small style={{display:"block"}}>{runFacts(t)}</small>}
                {!!warnings.length && <small className="ev-warn" style={{display:"block"}}>{warnings.join(" · ")}</small>}
              </span>
            </button>;
          })}
          <button
            onClick={() =>
              a.agent?.(
                "逐条复核本文与引用证据、统计数字及版本差异，标出来源和待核实项。",
                doc,
              )
            }
          >
            <Orbit />
            审阅文稿
          </button>
        </div>
      )}
    </div>
  );
}
