import {Segments} from "./Segments"
import {Overview} from "./Overview"
import {CitationTools} from "./Explore"
import {asset,taskOnly,resultLabel} from "./results"
import { RadarToggle } from "./Radar";
import { Tags } from "./RelationPanel";
import { progressOf } from "./tasks";
import Markdown from "react-markdown";
import { Gantt } from "./Gantt";
import { Archive, ListChecks, ChartGantt, X } from "lucide-react";
import {
  PanelsTopLeft,
  Inbox,
  MessagesSquare,
  LibraryBig,
  ScrollText,
  ClipboardCheck,
  NotebookPen,
  Shapes,
  ChartSpline,
  TestTube2,
  FilePenLine,
} from "lucide-react";
const symbols: Record<string, typeof Inbox> = {
  总览: Shapes,
  看板: PanelsTopLeft,
  甘特图: ChartGantt,
  收集箱: Inbox,
  讨论: MessagesSquare,
  文件: Files,
  文献: LibraryBig,
  论文: FilePenLine,
  方法: ScrollText,
  已完成: ClipboardCheck,
  记录: NotebookPen,
  全部: Shapes,
  数据与分析: ChartSpline,
  数据集: ChartSpline,
  随手记: NotebookPen,
};
import { Organize } from "./Organize";
import { useState,useLayoutEffect,useRef } from "react";
import {ResourceTable} from "./ResourceTable";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  DragOverlay,
} from "@dnd-kit/core";
import {
  GripVertical,
  Plus,
  Check,
  ChevronRight,
  Clock3,
  Files,
  BookOpen,
  FolderOpen,
  MoreHorizontal,
  Paperclip,
  CheckCircle2,
  Search,
} from "lucide-react";
import NumberFlow from "@number-flow/react";
import {
  Item,
  labels,
  statuses,
  searchable,
  plannable,
  dateKey,
} from "./model";
import { planningHint } from "./planning";
import type { Actions } from "./types";
import { Glyph, IconBtn, Pop } from "./ui";
const columns = ["todo","done"] as const;
function Card({ x, a }: { x: Item; a: Actions }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: x.id,
  });
  const hint = progressOf(x) || planningHint(x, a.items);
  const urgent =
    hint.includes("冲突") ||
    hint.includes("过期") ||
    (x.date && x.date < dateKey());
  return (
    <article
      className={"boardCard " + (isDragging ? "dragging" : "")}
      ref={setNodeRef}
    >
      <div className="row">
        <Glyph kind={x.kind} />
        <button className="cardTitle grow" onClick={() => a.open(x)}>
          {x.title}
        </button>
        {x.kind === "task" && x.priority && (
          <small className="taskPriority">{x.priority}优先</small>
        )}
        <button
          className="drag"
          {...attributes}
          {...listeners}
          aria-label="拖动卡片"
        >
          <GripVertical size={15} />
        </button>
      </div>
      <Tags x={x} />
      <div className="row">
        <button
          className={"metaLine grow " + (urgent ? "warn" : "")}
          onClick={() => a.edit(x)}
        >
          {x.date && (
            <>
              <Clock3 size={13} />
              {x.date.slice(5)} {x.time}
            </>
          )}
          {hint ||
            (!x.date
              ? x.kind === "delivery"
                ? "交付日未定"
                : "安排时间"
              : labels[x.kind])}
        </button>
        <Pop cls="icon tiny" title="更改状态" button={<MoreHorizontal />}>
          {(close) => (
            <div className="menu">
              {Object.entries(statuses).filter(([key])=>key==="todo"||key==="done").map(([id, t]) => (
                <button
                  key={id}
                  onClick={() => {
                    close();
                    void a
                      .save(
                        [{ ...x, status: id as Item["status"] }],
                        "已移至" + t,
                      )
                      .catch(a.error);
                  }}
                >
                  {x.status === id && <Check />}
                  {t}
                </button>
              ))}
            </div>
          )}
        </Pop>
      </div>
    </article>
  );
}
function Bucket({
  id,
  rows,
  add,
  a,
}: {
  id: (typeof columns)[number];
  rows: Item[];
  a: Actions;
  add: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section
      className={"glass column bucket " + (isOver ? "over" : "")}
      ref={setNodeRef}
    >
      <div className="row">
        <span className={"columnDot " + id} />
        <h3>{statuses[id]}</h3>
        <NumberFlow value={rows.length} respectMotionPreference />
        <span className="spacer" />
        <IconBtn
          title={"添加到" + statuses[id]}
          className="round"
          onClick={add}
        >
          <Plus />
        </IconBtn>
      </div>
      <div className="scroll grow">
        {rows.map((x) => (
          <Card x={x} key={x.id} a={a} />
        ))}
        {!rows.length && (
          <button className="newCard" onClick={add}>
            <Plus />
            新建任务
          </button>
        )}
      </div>
    </section>
  );
}
function Board({ a, p, rows }: { a: Actions; p: Item; rows: Item[] }) {
  const [active, set] = useState<Item>();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );
  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => set(rows.find((x) => x.id === e.active.id))}
      onDragCancel={() => set(undefined)}
      onDragEnd={(e) => {
        const target = e.over?.id as Item["status"];
        if (active && target && target !== active.status)
          void a
            .save([{ ...active, status: target }], "已移至" + statuses[target])
            .catch(a.error);
        set(undefined);
      }}
    >
      <div className="board grow">
        {columns.map((id) => (
          <Bucket
            key={id}
            id={id}
            rows={rows.filter((x) => (x.status==="done"?"done":"todo") === id)}
            a={a}
            add={() =>
              a.create("task", {
                projectId: p.id,
                status: id,
              })
            }
          />
        ))}
      </div>
      <DragOverlay>
        {active && <div className="boardCard">{active.title}</div>}
      </DragOverlay>
    </DndContext>
  );
}
const views: Record<string, string[]> = {
  收集箱: ["note", "idea"],
  讨论: ["meeting", "question"],
  文件: ["sourcefile", "external"],
  文献: ["reference"],
  论文: ["paper", "snapshot"],
  方法: ["method"],
  数据与分析: ["dataset", "analysis", "run", "external"],
  数据集: ["dataset", "analysis", "run"],
  随手记: ["idea"],
  记录: [
    "idea",
    "note",
    "task",
    "event",
    "meeting",
    "experiment",
    "delivery",
    "question",
  ],
};
export function Library({
  initialTab,initialGantt,
  a,
  page,
  project: p,
}: {
  a: Actions;
  page: string;
  initialTab?:string; initialGantt?: boolean;
  project?: Item;
}) {
    const [archived,archive]=useState(false),[collection,collect]=useState("")
  const [tab, setTab] = useState(
    initialTab|| (initialGantt
        ? "甘特图"
        : p
          ? "总览"
          : page === "notes"
            ? "记录"
            : page === "methods"
              ? "方法"
              : "全部"),
    ),
    [q, query] = useState("");
  const [listing, flip] = useState(false);
  const [batch, organize] = useState(false);
  const [limit, more] = useState(150);
  const choose=(t:string)=>{query("");collect("");more(150);setTab(t)}
  const hidden=new Set(a.projects.filter(t=>t.archived).map(t=>t.id))
  const all = a.items.filter(
    (x) =>
      x.kind !== "project" &&
      x.kind !== "sample" &&
      (page!=="assets"|| (asset(x) && (archived===hidden.has(x.projectId||"")))) && (!p || p.id === x.projectId),
  );
  const rows = all.filter((x) =>
    (!collection||x.tags?.includes(collection)) && (searchable(x)+" "+(x.tags||[]).join(" ")).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const matches = rows.filter(
    (x) =>
      (listing && tab === "看板" && (plannable(x) || x.inactive)) ||
      tab === "全部" ||
      (tab === "已完成"
        ? (plannable(x) && x.status === "done") || !!x.inactive
        : views[tab]?.includes(x.kind) || (["数据与分析","数据集"].includes(tab)&& (x.querySnapshot||x.files?.some(f=>/\.(csv|tsv|xlsx)$/i.test(f.name)))) || (tab === "文件" && x.files?.length)),
  );
  const tabs = p
    ? [
        "总览","看板",
        "甘特图",
        "收集箱",
        "讨论",
        "数据集",
        "文件",
        "文献",
        "论文",
        "方法",
      ]
    : page === "notes"
      ? ["记录", "随手记", "甘特图", "收集箱", "讨论", "方法", "全部"]
      : page === "methods"
        ? ["方法"]
        : ["全部", "记录", "数据与分析", "方法", "文献", "论文", "文件"];
  const add = (kind: string) => a.create(kind, { projectId: p?.id });
  const mainKind =
    tab === "看板" || tab === "已完成" ? "task" : views[tab]?.[0] || "note";
  const drop = (e: React.DragEvent) => {
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      a.file?.(e.dataTransfer.files[0]);
    }
  };
  const intake = (
    <label className="btn picker">
      选择文件
      <input
        hidden
        type="file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) a.file?.(f);
          e.target.value = "";
        }}
      />
    </label>
  );
  const shell=useRef<HTMLElement>(null)
  const [width,measure]=useState(1200)
  useLayoutEffect(()=>{
   const node=shell.current!
   const resize=()=>measure(node.clientWidth||Math.max(0,window.innerWidth-76))
   resize()
   const watch=new ResizeObserver(resize);watch.observe(node);window.addEventListener("resize",resize);return ()=>{watch.disconnect();window.removeEventListener("resize",resize)}
  },[])
  const table=page==="assets"||tab==="数据集"
  const max=width>=1200?10:width>=960?8:width>=720?5:3
  const priority=p?["总览","看板","数据集","文献","甘特图","讨论","论文","方法"]:tabs
  const shown=tabs.length<=max?tabs:priority.slice(0,max)
  if(!shown.includes(tab))shown[shown.length-1]=tab
  const extra=tabs.filter(t=>!shown.includes(t))
  const searchBox=<div className="row localSearch"><Search/><input aria-label={page==="assets"?"检索资产":"筛选当前列表"} value={q} onChange={e=>query(e.target.value)} placeholder={page==="assets"?"检索资产":tab==="数据集"?"检索数据集":"筛选记录"} onKeyDown={e=>{if(e.key==="Escape")query("")}}/>{q&&<button aria-label="清空筛选" onClick={()=>query("")}><X size={15}/></button>}</div>
  return (
    <section
      className="column stretch library" ref={shell} data-tab={tab}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={drop}
    >
      <div className="row toolbar">
        {tabs.length > 1 && (
          <Segments label="课题与资产分类" cls="rowTabs">
            {shown.map((t) => (
              <button
                className={tab === t ? "active" : ""}
                key={t}
                aria-label={t}
                aria-pressed={tab === t}
                onClick={() => choose(t)}
              >
                {(() => {
                  const Icon = symbols[t];
                  return (
                    <>
                      <Icon size={17} />
                      <span>{t === "看板" && listing ? "列表" : t}</span>
                    </>
                  );
                })()}
              </button>
            ))}
          </Segments>
        )}
        {!!extra.length&&<Pop title="更多模块" cls="btn more7" button={<>更多<MoreHorizontal/></>}>{end=><div className="menu moreList7">{extra.map(t=>{const Icon=symbols[t];return <button key={t} onClick={()=>{choose(t);end()}}><Icon size={16}/>{t}</button>})}</div>}</Pop>}
        <span className="spacer" />
        {!table&&tab!=="总览"&&searchBox}
        {p && (
          <Pop title="项目菜单" cls="icon round" button={<MoreHorizontal />}>
            {(close) => (
              <div className="menu">
                <button
                  onClick={() => {
                    close();
                    a.edit(p);
                  }}
                >
                  项目设置
                </button>
                <button
                  onClick={() => {
                    close();
                    void a
                      .save(
                        [{ ...p, pinned: !p.pinned }],
                        p.pinned ? "已取消置顶" : "已置顶",
                      )
                      .catch(a.error);
                  }}
                >
                  {p.pinned ? "取消置顶" : "置顶项目"}
                </button>
                <button
                  onClick={() => {
                    close();
                    choose("看板");
                    flip(!listing);
                  }}
                >
                  {listing ? "切换为看板" : "任务列表"}
                </button>
                <button
                  onClick={() => {
                    close();
                    add("task");
                  }}
                >
                  新建任务
                </button>
              </div>
            )}
          </Pop>
        )}
      </div>
      {tab==="总览"&&p?<Overview a={a} p={p} rows={rows} choose={choose}/>:tab === "甘特图" ? (
        <Gantt a={a} rows={rows.filter((t) => !t.inactive)} p={p} />
      ) : tab === "看板" && p && !listing ? (
        <>
          <Board
            p={p}
            a={a}
            rows={rows.filter(
              (x) => taskOnly(x),
            )}
          />
        </>
      ) : (
        <div className={"glass padded column grow"+(table?" resources7":"")}>
          <div className="row listTop">
          <h2 className="pageTitle7">{page==="assets"?(archived?"归档资产":"资产库"):tab==="看板"?"任务列表":tab}</h2>
          {table&&<><span className="spacer"/>{searchBox}</>}
          {page==="assets"&&<><button className="icon" aria-label={archived?"返回活跃资产":"已归档"} title={archived?"返回活跃资产":"已归档"} aria-pressed={archived} onClick={()=>{archive(!archived);query("");collect("")}}><Archive size={17}/></button>{intake}</>}
          
            {listing && tab === "看板" && (
              <button className="btn" onClick={() => flip(false)}>
                返回看板
              </button>
            )}
            {!table&&!!matches.length && (
              <button className="icon" aria-label="批量整理" title="批量整理" onClick={() => organize(true)}><ListChecks size={17}/></button>
            )}
            {batch && (
              <Organize rows={matches} a={a} close={() => organize(false)} />
            )}
            {!table&&<div className="spacer" />}
            {tab === "文献" && <><RadarToggle a={a} project={p}/><CitationTools a={a} rows={matches}/></>}
            {(tab === "数据与分析" || tab === "数据集") && (
              <button className="btn" onClick={() => add("analysis")}>
                <Plus />
                独立分析
              </button>
            )}
            {page==="assets"&&tab==="全部"&&<Pop title="添加资产" button={<><Plus/>添加资产</>}>{end=><div className="column">{["reference","method","dataset","sourcefile"].map(t=><button className="btn" key={t} onClick={()=>{end();add(t)}}><Glyph kind={t}/>{labels[t]}</button>)}</div>}</Pop>}
            {tab !== "已完成" && !(page === "assets" && tab === "全部") && (
              <button className="btn" onClick={() => add(mainKind)}>
                <Plus />
                新建{labels[mainKind]}
              </button>
            )}
          </div>
          {tab==="文献"&&<div className="bar7 collections7"><button className={!collection?"selected":""} onClick={()=>collect("")}>全部文献</button>{Array.from(new Set<string>(all.filter(t=>t.kind==="reference").flatMap(t=>t.tags||[]))).map(t=><button className={collection===t?"selected":""} key={t} onClick={()=>collect(t)}>{t}</button>)}</div>}
          {table?<ResourceTable key={tab+"-"+archived} rows={matches} a={a} local={page!=="assets"}/>:<div className="scroll grow">
            {matches.slice(0, limit).map((x) => (
              <button
                key={x.id}
                className="listLine recordLine"
                onClick={() => a.open(x)}
              >
                <Glyph kind={x.kind} />
                <div className="grow">
                  <b>{x.title}</b> <Tags x={x} /> {x.inactive || progressOf(x)}{" "}
                  {x.kind === "task" && x.priority && (
                    <span className="taskPriority">{x.priority}优先</span>
                  )}
                  <small>{x.kind==="reference"?[x.journal,x.year].filter(Boolean).join(" · "):x.files?.length&&x.files[0].name!==x.title?x.files[0].name:""}</small>
                </div>
                {x.files?.length ? <Paperclip size={14} /> : null}
                {x.run?<small>{resultLabel(x)}</small>:x.kind==="reference"?<small>{x.screening||"待筛选"}</small>:x.status === "done" && <CheckCircle2 className="green" />}
                {!p && (
                  <span>
                    {a.projects.find((t) => t.id === x.projectId)?.title}
                  </span>
                )}
                <span>{["全部","数据集","数据与分析"].includes(tab)?labels[x.kind]:""}</span>
                <small>
                  {new Date(x.updatedAt).toLocaleDateString("zh-CN")}
                </small>
                <ChevronRight />
              </button>
            ))}
            {matches.length > limit && (
              <button className="btn" onClick={() => more(limit + 150)}>
                继续显示 · 共 {matches.length} 条
              </button>
            )}
            {!matches.length && (
              <div className="dayEmpty">
                {tab === "方法" ? (
                  <BookOpen size={32} />
                ) : p ? (
                  <FolderOpen size={32} />
                ) : (
                  <Files size={32} />
                )}
                <span>
                  {q
                    ? "未找到匹配的记录"
                    : "暂无" + (tab === "全部" ? "记录" : tab)}
                </span>
              </div>
            )}
          </div>}
        </div>
      )}
    </section>
  );
}
