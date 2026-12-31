import { methodUses } from "./methodHistory110";
import {Follow10,Contacts10} from "./Plan10"
import {Binding10} from "./Shell10"
import {progress10} from "./workspace10"
import { useEffect, useRef, useState } from "react";
import { Item, labels, refOf, dateKey, Attachment, makeItem } from "./model";
import { Actions } from "./types";
import { ReplayButton } from "./data/ReplayButton";
import { call, history, storeFile, readFile, exportFile } from "./bridge";
import { DateInput } from "./DateInput";
import { Select } from "./Select";
import { IconBtn, Pop, Glyph } from "./ui";
import { addTags } from "./relations";
import { Answer } from "./agent/Answer";
import { related } from "./tasks";
import { entries, freeze, restricted } from "./evidence/record";
import RichBody from "./RichBody";
import { Room } from "./ReadingRoom";
import { Editor } from "@tiptap/core";
import { editors8, useInline } from "./edit8";
import {
  category,
  phases,
  phase,
  setPhase,
  duration,
  tick,
  useMethod,
  initialSections,
} from "./studio";
import {
  Clock3,
  CalendarPlus,
  Check,
  History,
  MoreHorizontal,
  Maximize2,
  Minimize2,
  FilePlus,
  Plus,
  Paperclip,
  X,
  Orbit,
  MessageSquare,
  Library,
  Link2,
  Trash2,
  Download,
  ChevronRight,
  Tag,
  BookOpen,
  Columns2,
  Settings2,
  Pause,
  Play,
  Archive,
  ArrowUpRight,
  Pin,
  Search,
} from "lucide-react";
import { toast } from "sonner";

export function Thumb8({ f }: { f: Attachment }) {
  const [url, show] = useState("");
  useEffect(() => {
    let disposed = false,
      uri = "";
    if (f.size < 15000000 && /\.(png|jpe?g|gif|webp)$/i.test(f.name))
      readFile(f.hash)
        .then((bytes) => {
          if (disposed) return;
          uri = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
          show(uri);
        })
        .catch(() => {});
    return () => {
      disposed = true;
      if (uri) URL.revokeObjectURL(uri);
    };
  }, [f.hash]);
  return url ? <img loading="lazy" src={url} alt={f.name} /> : null;
}
function Clock8({
  item: x,
  patch,
}: {
  item: Item;
  patch: (d: Partial<Item>) => void;
}) {
  const [now, time] = useState(Date.now);
  useEffect(() => {
    if (x.clock8) {
      const id = setInterval(() => time(Date.now()), 1000);
      return () => clearInterval(id);
    }
  }, [x.clock8]);
  return (
    <div className="clock8">
      {["操作", "等待"].map((k) => {
        const n = Math.floor(duration(x, k, now) / 1000);
        return (
          <button
            key={k}
            aria-pressed={x.clock8?.mode === k}
            onClick={() => {
              time(Date.now());
              patch(tick(x, k));
            }}
          >
            {x.clock8?.mode === k ? <Pause /> : <Play />}
            {k}{" "}
            <time>
              {[Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
                .map((x) => String(x).padStart(2, "0"))
                .join(":")}
            </time>
          </button>
        );
      })}
    </div>
  );
}
export function Doc8({
  a,
  item,
  close,
  open,
  expand,
  expanded,
  compare,
  columns,
  focus,
  stages = phases,
  review88=false,
}: {
  a: Actions;
  item: Item;
  close: () => void;
  open: (x: Item) => void;
  expand: () => void;
  expanded: boolean;
  compare?: (x: Item) => void;
  columns?: boolean;
  focus?: boolean;
  stages?: string[];
  review88?:boolean;
}) {
  const [split88,splitView]=useState(false)
  const { x, state, patch, after, flush, epoch, restart } = useInline(a, item);
  const [mode, set] = useState(""),
    [search, query] = useState(""),
    [previous, versions] = useState<Item[]>([]),
    [chosen, pick] = useState<Item>(),
    [tag, tagText] = useState(""),
    [step, stepText] = useState(""),
    [slot, when] = useState(""),
    [at, hour] = useState(""),
    [name, label] = useState("");
  const pdf = (x.sourceLocal?.grant&&/\.pdf$/i.test(x.sourceLocal.name)?x.sourceLocal:x.files?.find((t) => /\.pdf$/i.test(t.name))),
    [reading, read] = useState(!!pdf && !review88&&x.kind === "reference");
  const [marked, select] = useState(""),
    [dropping, drop] = useState(false);
  const insert = useRef<((v: string, replace: boolean) => void) | undefined>(
    undefined,
  );
  const file = useRef<HTMLInputElement>(null);
  const exp = x.kind==="task",
    task = x.kind === "task",
    timed = task || x.kind === "event" || x.kind === "meeting",
    writing = x.kind === "paper",
    locked = !!x.locked8 || x.kind === "snapshot";
  const [fetching89, setFetching89]=useState(false);
  const query89=useRef<AbortController | undefined>(undefined)
  const latest89=useRef(x)
  latest89.current=x
  useEffect(()=>()=>query89.current?.abort(),[item.id])
  const complete89=async()=>{
    if(fetching89 || locked || restricted(x,a.items))return
    const request=new AbortController()
    query89.current=request
    setFetching89(true)
    try{
      const {completeCitations}=await import("./completeCitations")
      const {citationPatch}=await import("./citation89")
      const hits=await completeCitations([{title:x.title,doi:x.doi,pmid:x.pmid}],a.projects.find(p=>p.id===x.projectId),request.signal)
      const fresh=latest89.current
      if(request.signal.aborted || fresh.id!==x.id || fresh.locked8)return
      if(hits.length!==1 || !hits[0].via89)throw Error(hits[0]?.notice89||"请核对 DOI 或 PMID")
      const delta=citationPatch(fresh,hits[0])
      if(!Object.keys(delta).length){toast("题录已齐全，暂无新增信息");return}
      patch(delta)
      await flush()
      toast("已从 "+hits[0].via89+" 补全题录")
    }catch(e){if(!request.signal.aborted)a.error(e)}
    finally{if(!request.signal.aborted)setFetching89(false)}
  }
  const refs = related(
    x,
    a.items.filter((t) => !t.deleted && !t.archived),
  );
  const [density10,density]=useState(localStorage.getItem("ros.density10")||"标准")
  const parent = a.projects.find((t) => t.id === x.projectId);
  const methods = a.items.filter(
    (t) =>
      t.kind === "method" &&
      !t.deleted &&
      (!t.projectId || x.projectId === t.projectId),
  );
  const setMode = (s: string) => {
    query("");
    set(s === mode ? "" : s);
  };
  const ready8 = (ed: Editor | null) => {
    if (!ed) {
      editors8.delete(x.id);
      return;
    }
    const selection = () =>
      ed.state.doc
        .textBetween(ed.state.selection.from, ed.state.selection.to, " ")
        .trim();
    editors8.set(x.id, {
      flush,
      selection,
      locate: () => ed.chain().focus().scrollIntoView().run(),
      compose: (text, expected) => {
        if (
          ed.isDestroyed ||
          (expected !== undefined && (!expected || selection() !== expected))
        )
          throw Error("选区已变化，请重新选择");
        const clone = new Editor({
          element: null,
          extensions: ed.options.extensions,
          content: ed.getJSON(),
        });
        try {
          const { from, to } = ed.state.selection;
          const ok = clone.commands.insertContentAt(
            { from: expected ? from : to, to },
            text,
            { contentType: "markdown" },
          );
          if (!ok) throw Error("请重新定位插入点");
          return clone.getMarkdown();
        } finally {
          clone.destroy();
        }
      },
    });
  };
  const ask = (s: string) => after((t) => a.agent?.(s, t));
  const discuss = (quote: string) =>
    after((t) =>
      a.create("meeting", {
        title: "讨论 · " + x.title,
        body: quote,
        projectId: t.projectId,
        origin: refOf(t),
        quote,
      }),
    );
  const add = (text: string) => {
    insert.current?.(text, true);
    set("");
  };
  const candidates = a.items.filter(
    (t) =>
      t.id !== x.id &&
      !t.archived &&
      !t.deleted &&
      t.kind !== "project" &&
      t.projectId === x.projectId &&
      t.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  function link(t: Item) {
    const r = refOf(t);
    const addRef = !(x.sourceRefs || []).some((v: any) => v.id === t.id);
    patch({
      sourceRefs: addRef ? [...(x.sourceRefs || []), r] : x.sourceRefs,
      ...(writing &&
      !x.evidence?.some((k: any) => k.id === r.id && k.rev === r.rev)
        ? {
            evidence: [
              ...(x.evidence || []),
              { ...r, key: crypto.randomUUID(), direction: "open" },
            ],
          }
        : {}),
    });
    add("[" + t.title.replace(/[[\]]/g, " ") + "](#ros-" + t.id + ") ");
  }
  function addTag() {
    try {
      patch({ tags: addTags(x.tags, tag) });
      tagText("");
      set("");
      insert.current?.("", true);
    } catch (e) {
      a.error(e);
    }
  }
  async function attach(files: File[]) {
    if (!files.length || locked || dropping) return;
    drop(true);
    try {
      const next = [] as Attachment[];
      for (const f of files) next.push(await storeFile(f));
      patch({
        files: [
          ...new Map(
            [...(x.files || []), ...next].map((f) => [f.hash, f]),
          ).values(),
        ],
      });
    } catch (e) {
      a.error(e);
    } finally {
      drop(false);
    }
  }
  async function openHistory() {
    try {
      const list = await history(x.id);
      versions(list);
      pick(list.find((v) => v.rev !== x.rev));
      setMode("历史");
    } catch (e) {
      a.error(e);
    }
  }
  function addEvent() {
    if (!slot) return;
    patch({date:slot,time:at||undefined})
    void flush().then(()=>set("")).catch(a.error)
  }
  const actions = (
    <div className="bar8 docCommands8">
      <span className="docType8">
        <Glyph kind={x.kind} />
        {x.template8?"模板":category(x) || labels[x.kind]}
      </span>
      {parent&&parent.id!==x.id&&<span className="crop">{parent.title}</span>}
      {x.kind!=="reference"&&<Pop title="排版" cls="icon10" button="Aa">{close=><div className="menu10">{["紧凑","标准","舒适"].map(d=><button key={d} aria-pressed={density10===d} onClick={()=>{density(d);localStorage.setItem("ros.density10",d);close()}}>{d}</button>)}
      {!locked&&<><button aria-pressed={!!x.headings10} onClick={()=>patch({headings10:!x.headings10})}>标题编号</button><button aria-pressed={!!x.outline10} onClick={()=>patch({outline10:!x.outline10})}>多级列表编号</button></>}</div>}</Pop>}
      <span className="spacer" />
      {state && (
        <button
          className="docState8"
          onClick={() => void flush().catch(() => {})}
        >
          {state}
        </button>
      )}
      {x.kind==="reference"&&!x.locked8&&<>
         <Select aria-label="阅读进度" value={x.read11||"未读"} onChange={e=>patch({read11:e.target.value})}>
           {["未读","在读","已读"].map(v=><option key={v}>{v}</option>)}
         </Select>
         {!pdf&&<button className="pdfAttach11" onClick={async()=>{
           try{
            const origin=await call<{files:any[]}|null>("index_links",{mode:"files"})
            if(!origin)return
            const f=origin.files[0]
            if(origin.files.length!==1||!f||!/[.]pdf$/i.test(f.name)||f.size>32*1024**2)throw Error("请选择一份不超过 32 MiB 的 PDF")
            if(x.sourceLocal&&x.sourceLocal.hash!==f.hash)throw Error("这篇文献已有原件")
            patch({sourceLocal:f,missing10:false})
            await flush()
            read(true)
           }catch(e){a.error(e)}
         }}>关联 PDF</button>}
      </>}
      {pdf&&<Select aria-label="阅读模式" value={!reading?"笔记":split88?"并排":"原文"} onChange={e=>{read(e.target.value!=="笔记");splitView(e.target.value==="并排")}}>
        {["原文","笔记","并排"].map(mode=><option key={mode}>{mode}</option>)}
      </Select>}
      <IconBtn
        title="询问当前记录"
        onClick={() => ask(marked ? "请解释选段" : "")}
      >
        <Orbit />
      </IconBtn>
      {compare && (
        <IconBtn title="并排查看" onClick={() => after(compare)}>
          <Columns2 />
        </IconBtn>
      )}
      <IconBtn title={expanded ? "退出沉浸" : "沉浸模式"} onClick={expand}>
        {expanded ? <Minimize2 /> : <Maximize2 />}
      </IconBtn>
      <Pop title="更多操作" cls="icon" button={<MoreHorizontal />}>
        {(hide) => (
          <div className="menu8">
            {x.kind==="reference"&&!locked&&(x.pmid||x.doi)&&!restricted(x,a.items)&&localStorage.getItem("research.localOnly")!=="1"&&
              <button disabled={fetching89} onClick={()=>{hide();void complete89()}}>{fetching89?"正在匹配…":"补全题录"}</button>}
            {x.kind==="reference"&&["紧凑","标准","舒适"].map(v=><button key={v} aria-pressed={v===density10} onClick={()=>{density(v);localStorage.setItem("ros.density10",v);hide()}}>排版 · {v}</button>)}
            <button
              onClick={() => {
                hide();
                after((t) => a.detach8?.(t.id));
              }}
            >
              <ArrowUpRight />
              独立窗口
            </button>
            <button onClick={()=>{hide();after(t=>a.create("method",{title:t.title+(t.template8?" 副本":""),body:t.body,template8:true,sections10:t.sections10,templateGroup10:t.templateGroup10,tags:t.tags,projectId:undefined}))}}>{x.template8?"复制模板":"存为模板"}</button>
            {!locked && (
              <>
                <button
                  onClick={() => {
                    hide();
                    setMode("标签");
                  }}
                >
                  <Tag />
                  标签
                </button>
                <button
                  onClick={() => {
                    hide();
                    file.current?.click();
                  }}
                >
                  <Paperclip />
                  添加附件
                </button>
                <button
                  onClick={() => {
                    hide();
                    setMode("引用");
                  }}
                >
                  <Link2 />
                  引用科研对象
                </button>
                <button
                  onClick={() => {
                    hide();
                    discuss(marked);
                  }}
                >
                  <MessageSquare />
                  发起讨论
                </button>
                <button
                  onClick={() => {
                    hide();
                    after(a.edit);
                  }}
                >
                  <Settings2 />
                  更多属性
                </button>
                <button
                  onClick={() => {
                    hide();
                    after(() => openHistory());
                  }}
                >
                  <History />
                  版本历史
                </button>
                {exp && (
                  <button
                    onClick={() => {
                      hide();
                      after((t) =>
                        a
                          .save(
                            [
                              {
                                ...t,
                                ...tick(t, ""),
                                locked8: true,
                                status: "done",
                                stage8: "已完成",
                              },
                            ],
                            "任务记录已冻结",
                          )
                          .catch(a.error),
                      );
                    }}
                  >
                    <Archive />
                    冻结任务记录
                  </button>
                )}
                {writing && (
                  <button
                    onClick={() => {
                      hide();
                      after(async (t) => {
                        try {
                          await a.save(
                            [
                              freeze(
                                t,
                                a.items,
                                await entries(t, a.items, history),
                                restricted(t, a.items),
                              ),
                            ],
                            "已冻结投稿版本",
                          );
                        } catch (e) {
                          a.error(e);
                        }
                      });
                    }}
                  >
                    <Archive />
                    冻结投稿版本
                  </button>
                )}
                <button
                  onClick={() => {
                    hide();
                    set("删除");
                  }}
                >
                  <Trash2 />
                  移入回收站
                </button>
              </>
            )}
            <button
              onClick={() => {
                hide();
                setMode("关联");
              }}
            >
              <Library />
              关联内容
            </button>
          </div>
        )}
      </Pop>
      <IconBtn title="关闭详情" onClick={() => after(close)}>
        <X />
      </IconBtn>
    </div>
  );
  return (
    <div
      className={"doc8 stack8" + (columns ? " sideDoc8" : "")}
      data-dupe={x.body.split("\n")[0].replace(/^#\s+/,"").trim()===x.title.trim()}
      data-doc={x.id} data-density={density10} data-heading={!!x.headings10} data-outline={!!x.outline10}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          if (
            !e.defaultPrevented ||
            !(e.target as HTMLElement).closest(".ProseMirror")
          )
            void attach([...e.dataTransfer.files]);
        }
      }}
    >
      {actions}
      <input
        type="file"
        hidden
        multiple
        ref={file}
        onChange={(e) => {
          void attach(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      <div className={reading&&pdf&&split88?"readerSplit88":"readerBody88"}>
      {reading && pdf && (
        <Room
          key={pdf.hash}
          embedded split88={split88}
          x={x}
          file={pdf}
          a={a}
          allowExport={!restricted(x, a.items)}
          needsSave={false}
          change={patch}
          close={() => read(false)}
          handoff={(q, pdf) => after((t) => a.agent?.(q, t, pdf))}
        />
      )}
      {(!reading || !pdf || split88) && (
        <div className="scroll8 docScroll8">
          <div className="sheet8">
            {locked ? (
              <>
                <h2>{x.title}</h2>
                <div className="bar8">
                  已冻结
                  <button
                    className="btn"
                    onClick={() =>
                      a.create("task", {
                        title: x.title + " · 修订",
                        projectId: x.projectId,
                        body: x.body,
                        files: x.files,
                        methodVersion: x.methodVersion,
                        methodId: x.methodId,
                        methodBody: x.methodBody,
                        origin: refOf(x),
                      })
                    }
                  >
                    创建修订
                  </button>
                </div>
                <Answer text={x.body} />
              </>
            ) : (
              <>
                <div className="docHeadline8">
                  {task && (
                    <button
                      title={x.status === "done" ? "恢复待办" : "标为完成"}
                      className={
                        "check8 " + (x.status === "done" ? "checked8" : "")
                      }
                      onClick={() =>
                        patch(
                          x.status === "done"
                            ? setPhase("待办")
                            : setPhase("已完成"),
                        )
                      }
                    >
                      {x.status === "done" && <Check />}
                    </button>
                  )}
                  <input
                    aria-label="文档标题"
                    placeholder="无标题"
                    value={x.title}
                    onChange={(e) => patch({ title: e.target.value })}
                    onBlur={() => {
                      if (x.title) void flush().catch(() => {});
                    }}
                  />
                </div>
                {x.kind==="reference"&&[x.authors,x.journal,x.year,x.doi,x.pmid].some(Boolean)&&<div className="refMeta8 citation88">{[x.authors,x.journal,x.year,x.doi,x.pmid&&"PMID "+x.pmid].filter(Boolean).join(" · ")}</div>}
                <div className="bar8 docMeta8">
                  {timed&&<Pop cls="action10" title="修改实验关联" button={x.experimentId?"更换":"关联实验"}>{()=> <div className="menu10"><Binding10 a={a} x={x} change={v=>patch({experimentId:v.experimentId,batchId:v.batchId,origin:v.origin})}/>{!a.items.some(t=>t.exp10&&t.projectId===x.projectId)&&<button onClick={()=>a.create("experiment",{projectId:x.projectId})}>新建实验</button>}</div>}</Pop>}
                  {a.items.filter(t=>t.id===x.experimentId||t.id===x.batchId||t.id===x.discussionId).map(t=><button className="action10" key={t.id} onClick={()=>after(()=>a.open(t))}>{t.number10} {t.title}</button>)}
                  {task&&<button className="action10" aria-pressed={!!x.milestone10} onClick={()=>patch({milestone10:!x.milestone10})}>里程碑</button>}
                  {x.template8&&<input aria-label="模板分类" placeholder="模板分类" value={x.templateGroup10||""} onChange={e=>patch({templateGroup10:e.target.value})}/>}
                  {writing&&<>
                    <Select aria-label="稿件类型" value={x.writingType||"论文"} onChange={e=>patch({writingType:e.target.value})}>{["论文","报告","基金申请","学位论文","综述","其他"].map(k=><option key={k}>{k}</option>)}</Select>
                    <Select aria-label="写作阶段" value={x.writingStage||"起草"} onChange={e=>patch({writingStage:e.target.value})}>{["起草","内部审阅","已投稿","返修","录用","已发表"].map(k=><option key={k}>{k}</option>)}</Select>
                    {x.writingStage==="返修"&&<button className="action10" onClick={()=>after(t=>a.create("task",{projectId:t.projectId,origin:refOf(t),title:"返修 · "+t.title,date:dateKey()}))}>安排返修</button>}
                  </>}
                  {x.querySnapshot && (
                    <ReplayButton note={x} items={a.items} key={x.id + x.rev} />
                  )}
                  {x.kind==="task"&&<label className="estimate88">预计
                    <input aria-label="预计分钟" type="number" min="1" max="1440" value={x.minutes88||""} placeholder="分钟" onChange={e=>patch({minutes88:Math.min(1440,Math.max(0,Math.round(Number(e.target.value))))||undefined})}/>分</label>}
                  {timed && (
                    <>
                      <DateInput
                        type="date"
                        aria-label="开始日期"
                        value={x.date || ""}
                        onChange={(e) =>
                          patch({ date: e.target.value || undefined })
                        }
                      />
                      {task && (
                        <DateInput
                          type="date"
                          aria-label="结束日期"
                          placeholder="结束日期"
                          value={x.through || ""}
                          onChange={(e) =>
                            patch({ through: e.target.value || undefined })
                          }
                        />
                      )}
                      <DateInput
                        type="time"
                        aria-label="时间"
                        value={x.time || ""}
                        onChange={(e) =>
                          patch({ time: e.target.value || undefined })
                        }
                      />
                      {(task||x.kind === "event") && (
                        <DateInput
                          type="time"
                          aria-label="结束时间"
                          value={x.endTime || ""}
                          onChange={(e) =>
                            patch({ endTime: e.target.value || undefined })
                          }
                        />
                      )}
                    </>
                  )}
                  {exp ? (
                    <Select
                      aria-label="任务状态"
                      value={phase(x)}
                      onChange={(e) => {const s=e.target.value;patch({...setPhase(s),...(s==="等待结果"?{waitingSince:x.waitingSince||new Date().toLocaleDateString("sv-SE"),follow:x.follow||new Date().toLocaleDateString("sv-SE")}:{follow:undefined})})}}
                    >
                      {[...new Set([...stages, "等待结果",phase(x)])].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </Select>
                  ) : null}
                  {task ? (
                    <Select
                      aria-label="优先级"
                      value={x.priority || "常规"}
                      onChange={(e) => patch({ priority: e.target.value })}
                    >
                      {["常规", "高", "低"].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </Select>
                  ) : null}
                  {task && (
                    <IconBtn
                      title="安排日程"
                      onClick={() => {
                        when(x.date || dateKey());hour(x.time||"");
                        setMode("安排");
                      }}
                    >
                      <CalendarPlus />
                    </IconBtn>
                  )}
                  {!timed && (
                    <time>
                      {new Date(x.updatedAt).toLocaleString("zh-CN", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  )}
                  {x.kind === "idea" && !x.projectId && (
                    <Select
                      aria-label="归入项目"
                      value=""
                      onChange={(e) =>
                        patch({ projectId: e.target.value || undefined })
                      }
                    >
                      <option value="">归入项目</option>
                      {a.projects
                        .filter((t) => !t.archived)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                    </Select>
                  )}
                  {x.tags?.map((t: string) => (
                    <button
                      key={t}
                      title="移除标签"
                      className="chip8"
                      onClick={() =>
                        patch({ tags: x.tags.filter((k: string) => k !== t) })
                      }
                    >
                      #{t} <X size={11} />
                    </button>
                  ))}
                  <IconBtn title="添加标签" onClick={() => setMode("标签")}>
                    <Tag />
                  </IconBtn>
                  {writing && (
                    <button onClick={() => setMode("引用")}>
                      <Library size={15} /> 引用
                    </button>
                  )}
                  {exp && (
                    <>
                      <button onClick={() => setMode("步骤")}>
                        步骤与计时
                      </button>
                      <button onClick={() => setMode("方法")}>方法</button>
                    </>
                  )}
                </div>
                {mode && (
                  <div className="tools8">
                    <div className="bar8">
                      <b>{mode}</b>
                      <span className="spacer" />
                      <IconBtn title="收起" onClick={() => set("")}>
                        <X />
                      </IconBtn>
                    </div>
                    {mode === "标签" && (
                      <div className="bar8">
                        <input
                          autoFocus
                          placeholder="输入标签"
                          value={tag}
                          onChange={(e) => tagText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing)
                              addTag();
                          }}
                        />
                        <button className="btn" onClick={addTag}>
                          添加
                        </button>
                      </div>
                    )}
                    {mode==="标签"&&<div className="rules88">{Array.from(new Set<string>(a.items.filter(t=>t.projectId===x.projectId&&t.kind===x.kind).flatMap(t=>t.tags||[]))).filter(t=>!x.tags?.includes(t)&&t.toLowerCase().includes(tag.toLowerCase())).sort((a,b)=>Number((x.title+x.body).includes(b))-Number((x.title+x.body).includes(a))).slice(0,10).map(t=><button key={t} onClick={()=>tagText(t)}>#{t}</button>)}</div>}
                    {mode === "删除" && (
                      <button
                        className="btn"
                        onClick={() =>
                          after(async (t) => {
                            try {
                              await a.save(
                                [{ ...t, deleted: true }],
                                "已移到回收站",
                              );
                              close();
                            } catch (e) {
                              a.error(e);
                            }
                          })
                        }
                      >
                        确认移入回收站
                      </button>
                    )}
                    {mode === "安排" && (
                      <div className="bar8">
                        <DateInput
                          type="date"
                          value={slot}
                          onChange={(e) => when(e.target.value)}
                        />
                        <DateInput
                          type="time"
                          value={at}
                          onChange={(e) => hour(e.target.value)}
                        />
                        <button className="btn primary" onClick={addEvent}>
                          安排
                        </button>
                      </div>
                    )}
                    {mode === "步骤" && (
                      <>
                        <Clock8 item={x} patch={patch} />
                        {(x.checklist || []).map((s: any) => (
                          <button
                            className="line8"
                            key={s.id}
                            onClick={() =>
                              patch({
                                checklist: x.checklist.map((c: any) =>
                                  c.id === s.id ? { ...c, done: !c.done } : c,
                                ),
                              })
                            }
                          >
                            {s.done ? "✓" : "○"} {s.text}
                          </button>
                        ))}
                        <form
                          className="bar8"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (step.trim()) {
                              patch({
                                checklist: [
                                  ...(x.checklist || []),
                                  {
                                    id: crypto.randomUUID(),
                                    text: step.trim(),
                                  },
                                ],
                              });
                              stepText("");
                            }
                          }}
                        >
                          <input
                            placeholder="添加步骤"
                            value={step}
                            onChange={(e) => stepText(e.target.value)}
                          />
                          <button>添加</button>
                        </form>
                      </>
                    )}
                    {mode === "方法" && (
                      <>
                        {methods.map((t) => (
                          <div key={t.id} className="bar8">
                            <span className="grow">
                              {t.title} · v{t.rev}
                            </span>
                            <button
                              onClick={() => {
                                patch(useMethod(x, t));
                                set("");
                              }}
                            >
                              引用
                            </button>
                            <button
                              onClick={() => {
                                patch(useMethod(x, t, true));
                                restart();
                                set("");
                              }}
                            >
                              复制正文
                            </button>
                          </div>
                        ))}
                        <button
                          onClick={() =>
                            after(() =>
                              a.create("method", { projectId: x.projectId }),
                            )
                          }
                        >
                          ＋ 新建方法
                        </button>
                      </>
                    )}
                    {mode === "引用" && (
                      <>
                        <input
                          autoFocus
                          value={search}
                          placeholder="搜索标题"
                          onChange={(e) => query(e.target.value)}
                        />
                        <div className="pick8">
                          {candidates.slice(0, 60).map((t) => (
                            <button key={t.id} onClick={() => link(t)}>
                              <Glyph kind={t.kind} />
                              {t.title}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    {mode === "插入" && (
                      <div className="bar8">
                        {[
                          ["小标题", "##"],
                          ["表格", "| ---"],
                          ["待办", "- [ ]"],
                          ["代码", String.fromCharCode(96).repeat(3)],
                          ["引用", "> "],
                          ["脚注", "[^1]"],
                          ...(exp
                            ? initialSections.map((s) => [
                                s,
                                "## " + s + "\n\n",
                              ])
                            : []),
                        ].map(([k, v]) => (
                          <button
                            key={k}
                            className="btn"
                            onClick={() => add(v)}
                          >
                            {k}
                          </button>
                        ))}
                        <button onClick={() => setMode("引用")}>
                          科研对象
                        </button>
                        <button
                          onClick={() => ask("请基于当前段落给出续写建议")}
                        >
                          问助手
                        </button>
                      </div>
                    )}
                    {mode === "历史" && (
                      <>
                        <div className="bar8">
                          {previous.map((t) => (
                            <button
                              key={t.rev}
                              className="btn"
                              onClick={() => pick(t)}
                            >
                              v{t.rev}
                            </button>
                          ))}
                        </div>
                        {chosen && (
                          <>
                            <div className="compare8">
                              <pre>{chosen.body}</pre>
                              <pre>{x.body}</pre>
                            </div>
                            <button
                              className="btn"
                              onClick={() => {
                                patch({
                                  body: chosen.body,
                                  title: chosen.title,
                                });
                                restart();
                                set("");
                              }}
                            >
                              恢复此版标题与正文
                            </button>
                          </>
                        )}
                      </>
                    )}
                    {mode === "关联" &&
                      refs.map((t) => (
                        <button key={t.id} onClick={() => after(() => open(t))}>
                          {t.title}
                        </button>
                      ))}
                  </div>
                )}
                {x.kind==="method" && methodUses(a.items,x.id).map(({rev,uses})=>
                  <details key={rev} className="versionUses110">
                    <summary>引用于 {uses.length} 条记录 · v{rev}</summary>
                    {uses.map(t=><button className="action10" key={t.id} onClick={()=>after(()=>a.open(t))}>{t.title}</button>)}
                  </details>)}
                {x.methodVersion && (
                  <details>
                    <summary>
                      引用方法 · {x.methodVersion.title} · v
                      {x.methodVersion.rev}
                    </summary>
                    <Answer text={x.methodBody || ""} />
                  </details>
                )}
                {x.kind === "reference" && review88 && (
                  <>
                    <details open>
                      <summary>系统综述筛选</summary>
                      <div className="bar8">
                        <Select
                          value={x.screening || "待定"}
                          onChange={(e) => patch({ screening: e.target.value })}
                        >
                          {["待定", "纳入", "排除"].map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </Select>
                        <input
                          placeholder="理由"
                          value={x.screenReason || ""}
                          onChange={(e) =>
                            patch({ screenReason: e.target.value })
                          }
                        />
                      </div>
                    </details>
                  </>
                )}
                {task&&(x.status==="waiting"?<Follow10 x={x} a={a} patch={patch}/>:<Contacts10 x={x}/>)}
                {task&&x.completedAt&&<span className="meta8">完成于 {new Date(x.completedAt).toLocaleString()}</span>}
                {fetching89&&<span className="meta8" role="status">正在匹配题录…</span>}
                {x.kind==="reference"&&x.abstract&&x.body!==x.abstract&&<details className="abstract88" open><summary>摘要</summary><p>{x.abstract}</p></details>}
                <RichBody
                  key={epoch}
                  ready8={ready8}
                  inline
                  value={x.body}
                  change={(body) => patch({ body })}
                  selected={select}
                  insert={insert}
                  mention={() => set("引用")}
                  tag={() => set("标签")}
                  slash={(s) =>
                    set((m) => (s ? "插入" : m === "插入" ? "" : m))
                  }
                  files={(f) => void attach(f)}
                  hint="开始书写，输入 / 插入内容"
                  ask={(s) => ask("请解释并润色选段")}
                  comment={discuss}
                  openRef={(id) => {
                    const t = a.items.find((t) => t.id === id);
                    if (t) after(() => open(t));
                  }}
                />
              </>
            )}
            {dropping && <span>正在添加文件…</span>}
            {x.files?.map((f) => (
              <div key={f.hash} className="file8">
                <Thumb8 f={f} />
                <button
                  onClick={() => {
                    if (f === pdf) read(true);
                    else if (!restricted(x, a.items))
                      void exportFile(f, x).catch(a.error);
                  }}
                >
                  <Paperclip size={15} />
                  {f.name}
                </button>
              </div>
            ))}
            {x.sourceLocal?.path && (
              <div className="refMeta8">{x.sourceLocal.path}</div>
            )}
            {!!refs.length && (
              <section className="refList8">
                <h4>关联内容</h4>
                {refs.slice(0, 15).map((t) => (
                  <button
                    className="line8"
                    key={t.id}
                    onClick={() => after(() => open(t))}
                  >
                    <Glyph kind={t.kind} />
                    <span className="grow crop">{t.title}</span>
                    {[t.date, t.time].join(" ")}
                    <ChevronRight />
                  </button>
                ))}
              </section>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
