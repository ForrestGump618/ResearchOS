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
import { savedVersion } from "./receipt";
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
const components = {
  img: ({ src, alt }: { src?: string; alt?: string }) =>
    src && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src) ? (
      <img src={src} alt={alt} />
    ) : (
      <span>{alt}</span>
    ),
  a: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  table: OutputTable,
};
export const Answer = memo(function Answer({ text }: { text: string }) {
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
        {normalizeAssistantMarkdown(text)}
      </Markdown>
    </article>
  );
});

export type Exchange = {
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
  const affected = (value.ids || []).map(visible).filter((x): x is Item => !!x);
  const refs = (value.refs8 || [])
    .map((r) => visible(r.id))
    .filter((x): x is Item => !!x);
  const row = (x: Item) => {
    const old = job?.targets.find((t) => t.id === x.id)?.old;
    const kind = x.activity === "实验" ? "experiment" : x.kind;
    const label = x.querySnapshot
      ? "分析结果"
      : x.template8
        ? "模板"
        : labels[kind] || "记录";
    return (
      <div className="receiptRow81" key={x.id}>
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
            {old !== undefined ? " · " + savedVersion(old, x.rev) : ""}
          </small>
          <ArrowUpRight size={14} />
        </button>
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
            {job ? job.status + " · " + job.targets.length + " 项" : "相关记录"}
            {affected.length > 0 && <ChevronRight size={15} />}
          </summary>
          <div className="rows81">{affected.map(row)}</div>
        </details>
      ) : null}
      <footer className="replyFoot7">
        {refs.length ? (
          <details className="sources81">
            <summary>
              <BookOpen size={15} />
              参考 {refs.length} 项<ChevronRight size={14} />
            </summary>
            {refs.map(row)}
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
    [CalendarCheck, "今天的任务", "按截止日期整理今天的待办和冲突日程。"],
    [
      Orbit,
      project ? "整理资料" : "迁移课题",
      project
        ? "请阅读我添加的资料，归类登记原件，并按需要拆解任务与日程。"
        : "请阅读我添加的项目目录，按资料新建课题，分类归档所有原件，并拆解任务和日程。",
    ],
    [
      ChartSpline,
      "研究进展",
      "上次做到了哪里？先说最新结果，有待核对的地方请指出原文。",
    ],
    [
      Database,
      "数据概况",
      "列出当前可用的数据集，概括列名、缺失值和独立统计单位。",
    ],
    [LibraryBig, "文献笔记", "按主题整理已有文献与笔记，标明对应来源。"],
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
