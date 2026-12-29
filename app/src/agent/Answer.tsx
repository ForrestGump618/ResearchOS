import { contactDay } from "../workspace10";
import remarkMath from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { memo, ReactNode, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Table2,
  FilePenLine,
  ArrowUpRight,
  ChevronRight,
  Undo2,
  BookOpen,
  Orbit,
  CalendarCheck,
  Database,
  LibraryBig,
  ChartSpline,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { normalizeAssistantMarkdown } from "./markdown";
import type { Item } from "../model";
import type { Actions } from "../types";
import { ReplayButton } from "../data/ReplayButton";

import { labels } from "../model";
import { Glyph } from "../ui";

function CopyAction({
  title,
  make,
  table = false,
}: {
  title: string;
  make: () => string;
  table?: boolean;
}) {
  const [ok, set] = useState(false);
  useEffect(() => {
    if (ok) {
      const id = setTimeout(() => set(false), 1500);
      return () => clearTimeout(id);
    }
  }, [ok]);
  const Icon = ok ? Check : table ? Table2 : Copy;
  return (
    <button
      className={"icon copyAction7" + (ok ? " copied7" : "")}
      title={ok ? "已复制" : title}
      aria-label={title}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(make());
          set(true);
        } catch {
          toast.error("复制失败，请选中内容复制");
        }
      }}
    >
      <Icon size={15} key={String(ok)} />
    </button>
  );
}
function OutputTable({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLTableElement>(null);
  const copy = () =>
    Array.from(ref.current!.rows, (r) =>
      Array.from(r.cells, (c) => c.innerText.replace(/[\r\n\t]+/g, " ")).join(
        "\t",
      ),
    ).join("\n");
  return (
    <div className="outTable7">
      <div className="scroll">
        <table ref={ref}>{children}</table>
      </div>
      <CopyAction make={copy} title="复制表格" table />
    </div>
  );
}
function CodePreview({ children }: { children?: ReactNode }) {
  return (
    <details className="agentDetails">
      <summary>查看代码</summary>
      <pre>{children}</pre>
    </details>
  );
}
const components = {
  pre: CodePreview,
  img: ({ src, alt }: { src?: string; alt?: string }) =>
    src && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src) ? (
      <img src={src} alt={alt} />
    ) : (
      <span>{alt}</span>
    ),
  a: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  table: OutputTable,
};
function toolResponse(text: string) {
  if (!/^\s*[\[{]/.test(text)) return;
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object") return;
    const rows = Array.isArray(value) ? value : value.content;
    if (Array.isArray(rows) && rows.length && rows.every(x=>x?.type==="text" && typeof x.text==="string")) {
      return {body: rows.map(x=>x.text).join("\n\n")};
    }
    if ("jsonrpc" in value || "tool_calls" in value || ("name" in value && "arguments" in value)) {
      return {body:""};
    }
  } catch { /* Markdown may also start with a bracket. */ }
}
export const Answer = memo(function Answer({ text }: { text: string }) {
  const reply = toolResponse(text);
  return (
    <article className="answer7">
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [
            katex,
            { trust: false, strict: "ignore", maxSize: 20, maxExpand: 500 },
          ],
        ]}
        urlTransform={(url, key) =>
          key === "src" && /^data:image\/(png|jpeg|webp);base64,/.test(url)
            ? url
            : ""
        }
        components={components}
      >
        {normalizeAssistantMarkdown(reply?.body ?? text)}
      </Markdown>
      {reply && <details className="agentDetails">
        <summary>{reply.body ? "原始响应" : "工具响应"}</summary>
        <pre>{text}</pre>
      </details>}
    </article>
  );
});

export type Exchange = {
  at92?: number;
  source8?: string;
  rev8?: number;
  sel8?: string;
  job8?: string;
  refs8?: { id: string; title: string }[];
  q: string;
  supplements?: string[];
  text: string;
  ids?: string[];
  plan?: string;
  trace?: string[];
};
export function ResponseActions({
  value,
  job,
  a,
  open,
  project,
  close,
}: {
  value: Exchange;
  job?: ReturnType<typeof import("../Journal").jobsFor>[number];
  a: Actions;
  open: (x: Item) => void;
  project?: Item;
  close: () => void;
}) {
  const visible = (id: string) =>
    a.items.find(
      (x) =>
        x.id === id &&
        !x.deleted &&
        (!project || x.projectId === project.id || x.id === project.id),
    );
  const [undoing,lock]=useState(false)
  const affected = Array.from(new Set(job?job.targets.map(t=>t.id):value.ids||[])).map(visible).filter((x): x is Item => !!x)
  const confirmed=job?.status==="已保存"
  const changed=job?.targets.some(t=>visible(t.id)?.rev!==t.old+1)
  const byId=new Map(affected.map(t=>[t.id,t]))
  const parent=(x:Item)=>[x.batchId,x.experimentId,x.parentId,x.discussionId,x.origin?.id].find(id=>id&&id!==x.id&&byId.has(id))
  const ordered:{x:Item;depth:number}[]=[],seen=new Set<string>()
  function visit(x:Item,depth:number){
    if(seen.has(x.id))return
    seen.add(x.id);ordered.push({x,depth})
    affected.filter(t=>parent(t)===x.id).forEach(t=>visit(t,depth+1))
  }
  affected.filter(t=>!parent(t)).forEach(t=>visit(t,0))
  affected.forEach(t=>visit(t,0))
  const task=affected.find(t=>t.kind==="task")
  const lab=affected.find(t=>t.exp10&&t.experimentId)||affected.find(t=>t.exp10)
  const analysis=affected.find(t=>t.querySnapshot)
  const sourceTable=analysis?.origin?.id ? visible(analysis.origin.id) : undefined
  const linkedLab=lab||visible(task?.batchId||task?.experimentId||analysis?.batchId||analysis?.experimentId||"")
  const created=job?.targets.filter(t=>t.old===0).length||0
  const summary=confirmed?(created===job?.targets.length?"已创建":created?"已保存":"已更新")+" "+(job?.targets.length||0)+" 项":job?.status||"相关记录"
  const liveDate=(x:Item)=>x.date?Number(x.date.slice(5,7))+"月"+Number(x.date.slice(8))+"日 "+(x.time||""):""

  const refs = (value.refs8 || [])
    .map((r) => visible(r.id))
    .filter((x): x is Item => !!x);
  const row = (x: Item,depth=0) => {
    const old = job?.targets.find((t) => t.id === x.id)?.old;
    const kind = x.kind==="experiment"&&!x.exp10?"task":x.kind;
    const followDay=x.status==="waiting" && contactDay(x);
    const follow=followDay?{...x,date:followDay,time:x.contactTime||"09:00"}:undefined;
    const label = x.exp10?(x.experimentId?"批次":"实验"):x.querySnapshot
      ? "分析结果"
      : x.template8
        ? "模板"
        : labels[kind] || "记录";
    return (
      <div className="receiptRow81" key={x.id} data-kind={label} style={{paddingInlineStart:Math.min(3,depth)*15}}>
        <button
          className="jump81"
          key={x.id}
          title={label + " · " + x.title}
          onClick={() => open(x)}
        >
          <Glyph kind={kind} size={16} />
          <span className="crop">{x.title}</span>
          <small>
            {label}
          </small>
          <ArrowUpRight size={14} />
        </button>
        {follow && x.kind==="task" ? <button className="dateJump11" title="查看跟进安排" onClick={()=>open(x)}><CalendarCheck size={14}/>跟进 {liveDate(follow)}</button> : x.kind==="task"&&x.date&&a.date11&&<button className="dateJump11" onClick={()=>a.date11?.(x)} title="跳转至对应日期"><CalendarCheck size={14}/>{liveDate(x)}</button>}
        {x.querySnapshot && old !== undefined && x.rev === old + 1 && (
          <ReplayButton key={x.id + x.rev} note={x} items={a.items} />
        )}
      </div>
    );
  };
  return (
    <>
      {job?.status === "已撤销" ? (
        <div className="receipt81 undone81">
          <Undo2 size={15} />
          已撤销
        </div>
      ) : affected.length > 0 || job ? (
        <details
          className="receipt81"
          open={affected.length > 0 && affected.length <= 4}
        >
          <summary>
            {job?.status === "已保存" ? <Check size={16} /> : null}
            {summary}{confirmed&&changed&&<small> · 当前记录</small>}
            {affected.length > 0 && <ChevronRight size={15} />}
          </summary>
          <div className="rows81">{ordered.map(({x,depth})=>row(x,depth))}</div>
          {confirmed&&<div className="next11">
            {task&&<button onClick={()=>open(task)}>查看任务</button>}
            {sourceTable&&<button onClick={()=>open(sourceTable)} title={sourceTable.title}>查看原表</button>}
            {linkedLab&&<button onClick={()=>open(linkedLab)}>{linkedLab.experimentId?"查看批次":"打开实验"}</button>}
            {!task&&lab&&<button onClick={()=>a.create("dataset",{projectId:lab.projectId,experimentId:lab.experimentId||lab.id,batchId:lab.experimentId?lab.id:undefined,links10:[lab.id]})}>添加资料</button>}
            {!linkedLab&&!task&&!sourceTable&&affected[0]&&<button onClick={()=>open(affected[0])}>查看详情</button>}
            {!changed&&job&&a.undo8&&<button title="撤销本次操作" aria-label="撤销本次操作" disabled={undoing} onClick={async()=>{lock(true);try{await a.undo8?.(job.id)}catch(e){a.error(e)}finally{lock(false)}}}><Undo2 size={14}/>撤销</button>}
          </div>}
        </details>
      ) : null}
      <footer className="replyFoot7">
        {refs.length ? (
          <details className="sources81">
            <summary>
              <BookOpen size={15} />
              参考 {refs.length} 项<ChevronRight size={14} />
            </summary>
            {refs.map(t=>row(t))}
          </details>
        ) : (
          <span className="spacer" />
        )}
        <CopyAction title="复制回答" make={() => value.text} />
        <button
          className="icon"
          title="存为笔记"
          aria-label="存为笔记"
          onClick={() => {
            close();
            a.create("note", {
              title: value.q.slice(0, 60),
              body: value.text,
              projectId: project?.id,
              tags: ["助手笔记"],
            });
          }}
        >
          <FilePenLine size={15} />
        </button>
      </footer>
    </>
  );
}
export function Starters({
  choose,
  connect,
  blocked,
  hasModel,
  project,
}: {
  choose: (s: string) => void;
  connect?: () => void;
  blocked: boolean;
  hasModel: boolean;
  project?: Item;
}) {
  const prompts = [
    [CalendarCheck, "今天的任务", "今天先做什么？帮我看看时间有没有冲突。"],
    [
      Orbit,
      project ? "整理资料" : "整理旧项目",
      project
        ? "把这些资料分分类，再帮我安排接下来要做的事。"
        : "帮我把这个文件夹整理成一个新项目，再安排接下来要做的事。",
    ],
    [
      ChartSpline,
      "研究进展",
      "上次做到了哪里？先说最新结果，有待核对的地方请指出原文。",
    ],
    [
      Database,
      "数据概况",
      "帮我看看这些表里有什么，哪些地方还没填。",
    ],
    [LibraryBig, "文献笔记", "把同一主题的论文和笔记放在一起，附上出处。"],
  ] as const;
  return (
    <section className="entry7">
      <Orbit className="orbit7" size={31} strokeWidth={1.45} />
      <h3>{blocked ? "仅本地工作" : project ? "继续研究" : "从哪里开始？"}</h3>
      {blocked ? null : hasModel ? (
        <div>
          {prompts.map(([Icon, title, prompt]) => (
            <button
              key={title}
              onClick={() => {
                choose(prompt);
                document
                  .querySelector<HTMLTextAreaElement>(".agentInput textarea")
                  ?.focus();
              }}
            >
              <Icon size={16} />
              {title}
            </button>
          ))}
        </div>
      ) : (
        <button className="btn" onClick={connect}>
          <Settings2 />
          连接模型
        </button>
      )}
    </section>
  );
}
