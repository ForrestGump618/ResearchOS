import {periodReview} from "./periodReview110";
import {projectForecast, validEstimate89} from "../forecast89";
import {attachRecord11,describe11,inspectExperiment,editExperiment,changeContact} from "./workspace11"
import {setPhase} from "../studio"
import {nextRun,taskOnly} from "../results";
import { addTags, connectRecord, sourceUrl } from "../relations";
import { related } from "../tasks";
import { checks, child } from "../tasks";
import { pdfAction } from "../pdfTools";
import { schedule, span } from "../timeline";
import { labAction, labTools, labReads } from "./lab";
import { testText } from "../data/contrast";
import {
  Item,
  makeItem,
  refOf,
  actionFor,
  dateKey,
  shift,
  parseDay,
  labels,
  colors,
  frozen,
  searchable,
} from "../model";
import { readSheet, review, ENGINE } from "../data/engine";
import {
  reviewPaper,
  revision,
  links,
  panels,
  restricted,
} from "../evidence/record";
import {
  datasetBlocker,
  planningHint,
  repeatItem,
  followUp,
} from "../planning/rules";
import { movePlan } from "../reschedule";
export type Call = { name: string; arguments: Record<string, any> };
type Schema = Record<string, [string, string[], string[]]>;
const id = ["id", "rev"];
export const extra: Schema = {
  ...labTools,
  project_review:["按起止日期复盘当前范围。date 和 through 为 YYYY-MM-DD，均省略时取本周。一次返回目标、任务、依赖、日期、里程碑和成果更新，inPeriod=false 属于其他待办。只读。",[],["date","through"]],
  project_forecast:["试算当前项目工期与瓶颈。project 传项目 ID，当前项目可省略。dailyMinutes 每工作日可用分钟 1–480。只读，日期仅为预测",[],["project","dailyMinutes"]],
  task_estimate:["设置单项未完成任务的预计剩余用时。minutes 填整数分钟，1–60000。保留原排期和依赖",id.concat("minutes"),[]],
  lab_inspect:["查看实验或批次的设计、记录、结果、关联任务、数据及文献",id,[]],
  lab_entry:["追加到实验或批次的一个栏目。结果与讨论是同一个栏目，合并结果和讨论为一段 body，section 传 结果与讨论，只调用一次。实验记录和实验设计是其他独立栏目",id.concat(["section","body"]),[]],
  contact_update:["记录跟进。decision 选等待、已联系、收到回复或已收到。用户提到联系人时 title 必填且只写姓名或称呼，勿写任务名。body 保留沟通原话，date 下次联系日，time 提醒时分，expected 承诺日期，every 间隔天数字符串，weekdays 是或否。已收到即完成",id.concat(["decision","body"]),["date","time","title","expected","every","weekdays"]],
  document_read:["分页读取 Markdown 正文，每页 3600 字",id,["page"]],
  document_revise:["生成全文修订提案，body 为完整 Markdown 正文，保留未修改内容",id.concat("body"),[]],
  document_version:["读取指定历史版本的正文，sourceRev 为历史版本",id.concat("sourceRev"),["page"]],
  task_stage:["更新任务的看板状态，title 为状态名",id.concat("title"),[]],
  method_template:["基于方法新建模板并固定来源版本",id.concat("title"),[]],
  publication_search:["检索公开文献，query 仅限公开检索词，不发送用户文件或身份信息。provider 为 PubMed、AI4S 或临床证据。page 从1开始",["query"],["provider","page"]],
  research_index:["列出范围内课题和资产的真实 ID、版本与类型，按标题过滤",[],["query","kind"]],
  explore_open:["打开探索，准备检索。provider 选 PubMed、AI4S 或临床证据",["query"],["provider"]],
  reference_note:["给文献添加可追溯的独立笔记",id.concat(["title","body"]),[]],
  reference_screen:["标注文献纳入、排除或待定和筛选理由",id.concat(["decision","body"]),[]],
  tag_add: ["添加标签", id.concat("title"), []],
  tag_remove: ["移除标签", id.concat("title"), []],
  tag_list: ["按标签检索", ["query"], []],
  discussion_follow: ["从讨论或灵感建立跟进任务", id.concat("title"), ["date"]],
  task_slot: [
    "仅为明确的独立子日程使用。任务自身排期、改期直接 calendar_reschedule",
    id.concat("date"),
    ["title", "time", "endTime", "lead"],
  ],
  slot_assign: ["修改日程所属任务", id.concat(["source", "sourceRev"]), []],
  record_connect: ["关联同项目资料。把数据、文献或分析笔记的 id/rev 关联到实验或批次的 source/sourceRev，保留原有记录", id.concat(["source", "sourceRev"]), []],
  source_link: ["关联在线原件", id.concat(["title", "url"]), ["body"]],
  gantt_list: ["检查甘特排期", [], ["date", "through"]],
  gantt_schedule: ["设置甘特起止日", id.concat(["date", "through"]), []],
  pdf_read: ["读取 PDF 页文本", id.concat("page"), ["hash"]],
  pdf_find: ["检索 PDF 全文", id.concat("query"), ["hash"]],
  pdf_excerpt: [
    "从 PDF 原文建立笔记或任务",
    id.concat("page"),
    ["hash", "quote", "kind", "title", "body"],
  ],
  pdf_summary: ["汇编 PDF 批注笔记", id, ["hash", "title"]],
  calendar_conflicts: ["检查当日冲突", ["date"], []],
  task_overdue: ["查询逾期待办", ["date"], []],
  record_replace: ["替换唯一选句", id.concat(["quote", "body"]), []],
  project_restore: ["恢复归档项目", id, []],
  record_links: ["查找关联与反向引用", id, []],
  reference_quote: [
    "将页批注引用到正文",
    id.concat(["source", "sourceRev", "quote"]),
    [],
  ],
  project_digest: ["生成项目进度记录", id, ["title"]],
  manuscript_caption: [
    "修改唯一图版的图注",
    id.concat(["title", "caption"]),
    [],
  ],
  task_prepare_add: ["增加准备事项", id.concat("title"), ["date"]],
  task_child: ["拆分子任务", id.concat("title"), ["date"]],
  task_output: ["登记产出", id.concat("title"), ["body"]],
  task_wait: ["等待并跟进", id.concat("body"), ["date"]],
  task_require: ["添加前置任务", id.concat("source", "sourceRev"), []],
  task_link: ["引用方法或资源", id.concat("source", "sourceRev"), []],
  task_start: ["开始任务", id, []],
  task_prioritize: ["设置任务优先级", id.concat("priority"), []],
  workspace_overview: ["工作区概览", [], []],
  record_read: ["读取记录与附件信息", id, []],
  record_open: ["打开指定记录", id, []],
  view_open: ["切换视图：日、周、月、年、状态、清单、记录、数据、探索、今日、项目、任务、任务看板、写作、时间线、总览、文献、数据集、论文、方法、讨论、设置、回收站、草稿", ["view"], ["date"]],
  calendar_list: ["查看当天安排", ["date"], []],
  calendar_free: ["查找当天空档", ["date"], []],
  calendar_repeat: ["按周增加 count 次日程，沿用原时长、所属任务和提醒", id.concat("count"), []],
  calendar_remind: ["修改应用内提醒", id.concat("lead"), []],
  task_extract: ["从原文提取待办", id.concat("quote"), ["date"]],
  task_reopen: ["重新打开任务", id, []],
  record_rename: ["修改标题", id.concat("title"), []],
  project_create: ["创建项目", ["title"], ["body"]],
  project_pin: ["置顶项目", id, []],
  project_color: ["修改项目颜色", id.concat("color"), []],
  project_summary: ["汇总项目进度", id, []],
  project_membership: ["归入项目", id.concat(["project", "projectRev"]), []],
  project_archive: ["归档项目", id, []],
  task_prepare: ["查看还需准备的事项", id, []],
  task_repeat: ["复制任务计划，保留方法与步骤，可传新标题", id, ["title"]],
  task_observe: ["追加进展记录", id.concat("body"), []],
  method_extract: ["提取方法模板", id, []],
  method_apply: ["从模板建立任务", id.concat("title"), []],
  delivery_follow: ["记录送测跟进", id, ["body"]],
  reference_add: ["登记文献", ["title"], ["doi", "pmid", "body"]],
  reference_annotations: ["查看文献批注", id, []],
  evidence_link: [
    "绑定指定版本证据",
    id.concat(["source", "sourceRev"]),
    ["reason"],
  ],
  manuscript_check: ["审核稿件证据", id, []],
  manuscript_panel: [
    "添加图版及来源",
    id.concat(["source", "sourceRev", "title"]),
    ["caption"],
  ],
  manuscript_revision: ["基于已保存论文或冻结稿建立修回分支，保留原稿", id, []],
  analysis_run: ["按已存映射运行", id, []],
  analysis_replay: ["复算冻结结果", id, []],
  analysis_compare: ["比较运行摘要", id.concat(["source", "sourceRev"]), []],
  change_history: ["查看历史版本", id, []],
  task_list: ["列出未完成任务", [], ["query"]],
  asset_list: ["检索附件", [], ["query"]],
};
export const reads = new Set([
  "project_review",
  "project_forecast",
  ...labReads,"lab_inspect","document_read","document_version","research_index","publication_search",
  "tag_list",
  "gantt_list",
  "pdf_read",
  "pdf_find",
  "calendar_conflicts",
  "task_overdue",
  "record_links",
  "search",
  "record_read",
  "asset_profile",
  "workspace_overview",
  "project_summary",
  "calendar_free",
  "calendar_list",
  "reference_annotations",
  "task_prepare",
  "manuscript_check",
  "change_history",
  "task_list",
  "asset_list",
  "analysis_compare",
]);
export const views = new Set(["view_open", "record_open","explore_open"]);
export type Change = {
  rows?: Item[];
  show?: { view: string; date?: string };
  open?: string;
  text?: string;
  data?: any;
};
const short = (x: Item) => ({
  ...describe11(x),
  date: x.date,
  through: x.through,
  time: x.time,
  status: x.status,
});
function timeline(items: Item[]) {
  const spans = items
    .filter((x) => x.time && x.status !== "waiting" && x.kind !== "delivery")
    .map((x) => {
      const a = +x.time!.slice(0, 2) * 60 + Number(x.time!.slice(3));
      return [
        a,
        x.endTime
          ? +x.endTime.slice(0, 2) * 60 + Number(x.endTime.slice(3))
          : a + 60,
      ];
    })
    .sort((a, b) => a[0] - b[0]);
  const fmt = (n: number) =>
    [Math.floor(n / 60), n % 60]
      .map((i) => String(i).padStart(2, "0"))
      .join(":");
  let last = 540;
  const free: string[] = [];
  for (const [a, b] of [...spans, [1080, 1080]]) {
    if (a > last && last < 1080)
      free.push(fmt(last) + "–" + fmt(Math.min(a, 1080)));
    last = Math.max(last, b);
  }
  return free;
}
const canonical = (x: any) =>
  JSON.stringify(x, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
        )
      : v,
  );
export async function extended(
  c: Call,
  items: Item[],
  all: Item[],
  project: string | undefined,
  read: (hash: string) => Promise<Uint8Array>,
  history?: (id: string) => Promise<Item[]>,
): Promise<Change> {
  const { name: n, arguments: v } = c;
  const x = items.find((t) => t.id === v.id && t.rev === v.rev);
  const y = items.find((t) => t.id === v.source && t.rev === v.sourceRev);
  const create = (kind: string) => ({
    ...makeItem(kind, v.title.trim(), project),
    body: v.body || "",
  });
  const rows = (...a: Item[]) => ({ rows: a });
  const data = (x: unknown) => ({ data: x });
  const list = (a: Item[]) => data(a.slice(0, 80).map(short));
  const same = (kind: string) => x?.kind === kind;
  if (v.title !== undefined && (!v.title.trim() || v.title.length > 220))
    throw Error("标题需要 1 至 220 字");
  if (n === "tag_list")
    return list(
      items.filter((t) =>
        t.tags?.some(
          (s: string) =>
            s.toLowerCase() === v.query.trim().replace(/^#/, "").toLowerCase(),
        ),
      ),
    );
  if (n === "workspace_overview")
    return data(
      Object.fromEntries(
        Object.entries(labels)
          .map(([k, title]) => [
            title,
            items.filter((t) => t.kind === k).length,
          ])
          .filter((a) => a[1]),
      ),
    );
  if(n==="project_review") return data(periodReview(items,project,v.date,v.through));
  if(n==="project_forecast"){
    const choices=items.filter(t=>t.kind==="project"&&!t.deleted&&!t.archived);
    const pid=v.project||project||(choices.length===1?choices[0].id:undefined);
    const selected=choices.find(t=>t.id===pid);
    if(!selected||project&&project!==pid)throw Error("请先选择一个可见的在研项目");
    const opts=v.dailyMinutes==null?{}:{daily:v.dailyMinutes};
    const now=new Date();
    const {lines,...info}=projectForecast(selected,items,now,opts);
    return data({
      project:selected.title,scope:project?"当前项目可见日程":"工作区可见日程",
      basis:"工作日 09–12、13–18，已排时间优先，等待按承诺日结束，工期试算不修改日程。未定项存在时不报完整工期。",
      ...info, count:lines.length,
      moreEffortFinish:info.completion?projectForecast(selected,items,now,opts,1.2).completion:undefined,
      scenario:"moreEffortFinish 仅把可调整任务的剩余工时增加 20%",
      tasks:(lines.length<=25?lines:[...lines.slice(0,12),...lines.slice(-13)]).map(l=>({
        ...l,depends:l.depends.map(id=>items.find(t=>t.id===id)?.title)
      })),
      omitted:Math.max(0,lines.length-25)
    })
  }
  if (n === "task_list")
    return list(
      items.filter(
        (t) =>
          !t.inactive &&
          t.kind === "task" &&
          t.status !== "done" &&
          searchable(t).includes(v.query || ""),
      ),
    );
  if (n === "asset_list")
    return data(
      items
        .flatMap((t) =>
          (t.files || [])
            .filter((f) => f.name.includes(v.query || ""))
            .map((f) => ({ ...short(t), ...f })),
        )
        .slice(0, 80),
    );
  if(n==="publication_search"){
    if(!v.query.trim()||/[@\\]|sk-|https?:|\b(?:patient_id|password|token)\b/i.test(v.query))throw Error("请使用公开检索词")
    const {searchPapers}=await import("../Explore")
    const r=await searchPapers(v.provider||"PubMed",v.query,(v.page||1)-1,"relevance",items.find(t=>t.id===project))
    return data({total:r.total,rows:r.rows.slice(0,6)})
  }
  if(n==="research_index")return data(items.filter(t=>(!v.kind||t.kind===v.kind||(v.kind==="archived"&&t.kind==="project"&&t.archived))&&(!v.query||t.title.toLowerCase().includes(v.query.toLowerCase()))).slice(0,40).map(t=>({...describe11(t),project:t.projectId})))
  if(n==="explore_open")return {show:{view:"探索",date:JSON.stringify({provider:v.provider,query:v.query})}}
  if (n === "view_open") {
    if (
      ![
        "日",
        "周",
        "月",
        "年",
        "状态",
        "记录","实验","会议与汇报","收集箱","模板",
        "资产库",
        "时间轴",
        "甘特图","时间线","今日","项目","任务","任务看板","写作","数据","日历","清单","探索","总览","文献","数据集","论文","讨论","方法","看板","设置","回收站","草稿",
      ].includes(v.view)
    )
      throw Error("视图名称无效");
    return { show: { view: v.view, date: v.date } };
  }
  if (n === "task_overdue")
    return list(
      items
        .filter(
          (t) =>
            !t.inactive &&
            t.kind === "task" &&
            t.status !== "done" &&
            !!(t.dueOn || t.through || t.date) &&
            (t.dueOn || t.through || t.date) < v.date,
        )
        .sort((a, b) => String(a.dueOn||a.through||a.date).localeCompare(String(b.dueOn||b.through||b.date))),
    );
  if (n === "calendar_conflicts") {
    const timed = items
      .filter(
        (t) =>
          t.date === v.date &&
          t.time &&
          t.kind !== "delivery" &&
          t.status !== "waiting",
      )
      .sort((a, b) => a.time!.localeCompare(b.time!));
    const clashes = [];
    const min = (s: string) => +s.slice(0, 2) * 60 + Number(s.slice(3));
    for (let i = 0; i < timed.length; i++) {
      const t = timed[i],
        end = t.endTime ? min(t.endTime) : min(t.time!) + 60;
      for (let j = i + 1; j < timed.length && min(timed[j].time!) < end; j++) {
        clashes.push({ 前项: short(t), 后项: short(timed[j]) });
        if (clashes.length >= 80) return data(clashes);
      }
    }
    return data(clashes);
  }
  if (n === "calendar_list" || n === "calendar_free") {
    const a = items.filter((t) => t.date === v.date);
    return n === "calendar_free"
      ? data({
          date: v.date,
          windows: timeline(a),
          note: "09:00–18:00 · 仅扣除已登记时段，不含全天事项与等待期",
        })
      : list(a);
  }
  if (n === "project_create" && !project) {
    if (all.some((t) => t.kind === "project" && t.title === v.title.trim()))
      throw Error("已存在同名项目，请直接打开");
    return rows({
      ...create("project"),
      color:
        colors[
          items.filter((t) => t.kind === "project").length % colors.length
        ],
    });
  }
  if (n === "reference_add") {
    if (
      items.some(
        (t) =>
          t.kind === "reference" &&
          t.projectId === project &&
          ((v.doi && t.doi?.toLowerCase() === v.doi.toLowerCase()) ||
            (v.pmid && t.pmid === v.pmid)),
      )
    )
      throw Error("项目内已有相同题录");
    return rows({
      ...create("reference"),
      doi: v.doi,
      pmid: v.pmid,
      scope: "unknown",
    });
  }
  if (n === "gantt_list") {
    const periods = items.filter(taskOnly);
    const hits = periods.filter((x) => {
      const s = span(x);
      return s
        ? (!v.date || s.end >= v.date) && (!v.through || s.start <= v.through)
        : !v.date && !v.through;
    });
    const today = dateKey();
    return data({
      匹配: hits.length,
      未排期: hits.filter((t) => !span(t)).length,
      逾期: hits.filter(
        (t) => t.status !== "done" && (span(t)?.end || "9999") < today,
      ).length,
      排期: hits
        .slice(0, 80)
        .map((t) => ({ ...short(t), 结束: span(t)?.end || "未排期" })),
    });
  }
  if (!x) throw Error("找不到该版本，或超出当前项目范围");
  if(n==="lab_inspect")return data(inspectExperiment(x,items))
  if(n==="lab_entry")return rows(editExperiment(x,v.section,v.body))
  if(n==="contact_update")return rows(changeContact(x,v))
  if(n==="reference_note"&&x.kind==="reference")return rows({...makeItem("note",v.title,x.projectId),origin:refOf(x),body:v.body,restricted:restricted(x,all)})
  if(n==="reference_screen"&&x.kind==="reference"&&["纳入","排除","待定"].includes(v.decision)&&v.body.trim())return rows({...x,screening:v.decision,screenReason:v.body})
  if (n === "tag_add" || n === "tag_remove") {
    if (frozen(x)) throw Error("冻结记录仅供阅读");
    const tags =
      n === "tag_add"
        ? addTags(x.tags, v.title)
        : (x.tags || []).filter(
            (s: string) => s !== v.title.trim().replace(/^#/, ""),
          );
    if (JSON.stringify(tags) === JSON.stringify(x.tags || []))
      throw Error("标签没有变化");
    return rows({ ...x, tags });
  }
  if (n === "discussion_follow" && ["meeting", "idea"].includes(x.kind))
    return rows({
      ...makeItem("task", v.title, x.projectId),
      origin: refOf(x),
      discussionId: x.kind === "meeting" ? x.id : undefined,
      date: v.date,
    });
  if (n === "task_slot" && x.kind === "task" && !x.inactive) {
    if (
      (v.endTime && (!v.time || v.time >= v.endTime)) ||
      (!v.time && v.lead != null)
    )
      throw Error("请核对日程起止时间");
    if((x.experimentId||x.batchId)&&(!v.title||v.title.trim()===x.title.trim())){
      if(x.status==="done"||x.fixed||x.plan?.started||frozen(x))throw Error("请检查任务状态")
      return rows({...x,date:v.date,time:v.time||x.time,endTime:v.endTime,lead:v.lead??x.lead})
    }
    return rows({
      ...makeItem("event", v.title || x.title, x.projectId),
      date: v.date,
      time: v.time,
      endTime: v.endTime,
      lead: v.lead,
      parentId: x.id,
      discussionId: x.discussionId,
      origin: refOf(x),
    });
  }
  if (
    n === "slot_assign" &&
    x.kind === "event" &&
    y?.kind === "task" &&
    x.projectId === y.projectId &&
    !y.inactive
  )
    return rows({ ...x, parentId: y.id });
  if (n === "record_connect" && y && !frozen(x))
    return rows(attachRecord11(x, y));
  if (
    n === "source_link" &&
    ["task", "dataset", "method", "meeting", "analysis"].includes(x.kind)
  )
    return rows({
      ...makeItem("sourcefile", v.title, x.projectId),
      body: v.body || "",
      sourceUrl: sourceUrl(v.url),
      sourceRefs: [refOf(x)],
    });
  if(n==="gantt_schedule"&&!taskOnly(x))throw Error("甘特图仅排任务");
  if (n === "gantt_schedule") return rows(schedule(x, v.date, v.through, all));
  if (n.startsWith("pdf_")) return pdfAction(c, x, all, read);
  if (Object.hasOwn(labTools, n)) return labAction(c, x, items, all, read);
  if (n === "record_links") {
    const linked = new Set(related(x, items).map((t) => t.id));
    return list(
      items.filter(
        (t) =>
          linked.has(t.id) ||
          (t.id !== x.id &&
            [
              t.origin?.id,
              t.analysisId,
              t.projectId,
              t.methodId,
              ...(t.evidence || []).map((e: any) => e.id),
            ].includes(x.id)) ||
          x.origin?.id === t.id ||
          x.evidence?.some((r: any) => r.id === t.id),
      ),
    );
  }
  if (n === "project_digest" && same("project")) {
    const group = items.filter(
      (t) => t.projectId === x.id && t.kind !== "run" && t.kind !== "snapshot",
    );
    const tasks = group.filter((t) => t.kind === "task");
    const body = [
      "## " + x.title + " · " + dateKey(),
      "共 " +
        group.length +
        " 项 · 任务完成 " +
        tasks.filter((t) => t.status === "done").length +
        " / " +
        tasks.length,
      "### 待跟进",
      ...tasks
        .filter((t) => t.status !== "done")
        .slice(0, 50)
        .map((t) => "- " + t.title + "　" + (t.date || "待排期")),
    ].join("\n");
    return rows({
      ...makeItem("note", v.title || x.title + " · 进度 " + dateKey(), x.id),
      body,
      origin: refOf(x),
      restricted: !!x.restricted || group.some((t) => t.restricted),
    });
  }
  if(n==="document_read"||n==="document_version"){
    const t=n==="document_read"?x:(await history?.(x.id))?.find(t=>t.rev===v.sourceRev&&t.projectId===x.projectId&&t.id===x.id&&!t.deleted&&!restricted(t,all))
    if(!t)throw Error("该版本不可用")
    const page=v.page??1,pages=Math.max(1,Math.ceil(t.body.length/3600))
    if(!Number.isSafeInteger(page)||page<1||page>pages)throw Error("请核对页码")
    return data({...short(t),page,pages,body:t.body.slice(3600*(page-1),3600*page),at:t.updatedAt})
  }
  if(n==="document_revise"&&["paper","note","task","meeting","method","idea","question","reference"].includes(x.kind)){
    if(!v.body.trim()||frozen(x))throw Error("请保留原始记录")
    return rows({...x,body:v.body})
  }
  if(n==="task_stage"&&same("task")&&!frozen(x)&&v.title.trim().length<=25){
    return rows({...x,...setPhase(v.title.trim())})
  }
  if(n==="method_template"&&same("method"))return rows({...makeItem("method",v.title.trim(),x.projectId),template8:true,body:x.body,origin:refOf(x),restricted:restricted(x,all)})
  if (n === "record_open") return { open: x.id };
  if (n === "record_read")
    return data({
      ...short(x),
      body: x.body.slice(0, 2200),
      files: x.files,
      origin: x.origin,
      projectId: x.projectId,
    });
  if (n === "change_history" && history)
    return data(
      (await history(x.id))
        .filter((t) => t.projectId === x.projectId)
        .map((t) => ({ ...short(t), updatedAt: t.updatedAt })),
    );
  if (n === "project_summary" && same("project")) {
    const group = items.filter((t) => t.projectId === x.id);
    return data({
      project: x.title,
      total: group.length,
      completed: group.filter((t) => t.status === "done").length,
      active: group
        .filter((t) => t.status !== "done")
        .slice(0, 30)
        .map(short),
    });
  }
  if (n === "task_prepare" && (same("experiment") || same("task")))
    return data({
      title: x.title,
      status: planningHint(x, items) || "未发现已登记的阻塞，请人工核对",
      plan: x.plan,
      checklist: x.checklist,
    });
  if (n === "manuscript_check" && same("paper"))
    return data({
      title: x.title,
      review: reviewPaper(x, items),
      references: links(x).map((t) => t.title),
    });
  if (n === "reference_annotations" && same("reference"))
    return data(x.annotations || []);
  if (
    n === "analysis_compare" &&
    x.run &&
    y?.run &&
    x.projectId === y.projectId
  )
    return data(
      [x, y].map((t) => ({
        title: t.title,
        summary: t.run.summary,
        source: t.run.source.hash,
      })),
    );
  if (n === "manuscript_revision" && (same("snapshot")||same("paper"))) {
    if (x.rev<1) throw Error("请先保存原稿，再基于已保存论文或冻结稿建立修回分支，保留原稿")
    const branch=revision(x)
    if(items.some(t=>t.origin?.id===x.id&&t.origin?.rev===x.rev&&t.title===branch.title))
      throw Error("此版本已有修回稿")
    return rows(branch)
  }
  if (
    (n === "analysis_run" &&
      x.lab &&
      ["dataset", "analysis"].includes(x.kind)) ||
    (n === "analysis_replay" && x.run && same("run"))
  ) {
    const base = x.run || x.lab;
    if (x.run && base.engine !== ENGINE && base.engine !== "descriptive-1.0")
      throw Error("原始分析引擎不可用，保留冻结结果");
    const owner = x.run ? items.find((t) => t.id === x.analysisId) : x;
    if (!owner || owner.projectId !== x.projectId) throw Error("缺少分析来源");
    const block = datasetBlocker(owner, items);
    if (block) throw Error(block);
    if (!x.files?.some((f) => f.hash === base.source.hash))
      throw Error("请检查输入版本");
    const sheet = readSheet(await read(base.source.hash), base.source.name);
    const { summary, points, records } = review(sheet, base.plan);
    if (!summary.used || summary.stats.length > 300)
      throw Error("请先在分析页核对读数和分组");
    const issues = Object.fromEntries(
      records.filter((r) => r.issue).map((r) => [r.line, r.issue]),
    );
    const equal = x.run
      ? canonical({ summary, points, issues }) ===
        canonical({
          summary: base.summary,
          points: base.points,
          issues: base.issues,
        })
      : undefined;
    const sequence=nextRun(owner.id,all);
    const run = {
      ...base,sequence,
      summary,
      points,
      issues,
      headers: sheet.headers,
      engine: ENGINE,
      timestamp: new Date().toISOString(),
      checkedAgainst: x.run ? x.id : undefined,
      parent: x.run ? x.id : undefined,
      equal,
    };
    return rows({
      ...makeItem(
        "run",
        owner.title + (x.run ? " · 本机复算 " :
          summary.comparison && "result" in summary.comparison ? " · 组间比较 " : " · 描述统计 ")+sequence,
        owner.projectId,
      ),
      run,
      body:
        "纳入 " +
        summary.used +
        " / " +
        summary.total +
        " 行" +
        (summary.comparison ? " · " + testText(summary.comparison) : "") +
        (x.run ? (equal ? " · 复算一致" : " · 复算有差异") : ""),
      analysisId: owner.id,
      status: "done",
      files: [base.source],
      restricted: restricted(x, all) || restricted(owner, all),
      origin: refOf(x),
    });
  }
  if (frozen(x)) throw Error("冻结版本只读");
  if (same("task") && !x.inactive) {
    if(n==="task_estimate"){
      if(x.status==="done"||x.status==="waiting"||x.locked8)throw Error("请选择可编辑的待办任务");
      if(!validEstimate89(v.minutes))throw Error("预计用时应为 1 到 60000 分钟");
      return rows({...x,minutes88:v.minutes});
    }
    if (n === "task_start") return rows({ ...x, status: "doing" });
    if (n === "task_wait" && v.body.trim())
      return rows({
        ...x,
        ...setPhase("等待结果"),waitingSince:x.waitingSince||dateKey(),
        waitingFor: v.body,
        follow: v.date || x.follow,
      });
    if (n === "task_prepare_add" && v.title.trim())
      return rows({
        ...x,
        checklist: [
          ...checks(x),
          { id: crypto.randomUUID(), text: v.title, due: v.date },
        ],
      });
    if ((n === "task_child" || n === "task_output") && v.title.trim())
      return rows({
        ...child(x, v.title, n === "task_output"),
        date: v.date,
        body: v.body || "",
      });
    if (y && y.id !== x.id && x.projectId === y.projectId) {
      if (
        n === "task_require" &&
        y.kind === "task" &&
        !x.plan?.needs?.some((d: any) => d.id === y.id)
      )
        return rows({
          ...x,
          plan: {
            ...x.plan,
            needs: [...(x.plan?.needs || []), { id: y.id, gate: "done" }],
          },
        });
      if (n === "task_link")
        return rows({
          ...x,
          ...(y.kind === "method"
            ? { methodId: y.id, methodRevision: y.rev }
            : {}),
          body:
            x.body +
            "\n[" +
            y.title.replace(/[\[\]]/g, "") +
            "](#ros-" +
            y.id +
            ")",
        });
    }
  }
  if (
    n === "task_prioritize" &&
    same("task") &&
    ["高", "常规", "低"].includes(v.priority)
  )
    return rows({ ...x, priority: v.priority });
  if (n === "project_restore" && same("project") && x.archived)
    return rows({ ...x, archived: false });
  if (
    n === "record_replace" &&
    ["paper", "note", "meeting", "question", "task", "method"].includes(x.kind)
  ) {
    if (!v.quote.trim() || !v.body.trim() || x.body.split(v.quote).length !== 2)
      throw Error("选句应在正文中恰好出现一次，替换文本需非空");
    return rows({ ...x, body: x.body.replace(v.quote, () => v.body) });
  }
  if (
    n === "reference_quote" &&
    y?.kind === "reference" &&
    x.projectId === y.projectId &&
    ["paper", "note", "meeting", "question"].includes(x.kind)
  ) {
    const quotes = (y.annotations || []).filter(
      (q: any) =>
        q.quote === v.quote && y.files?.some((f) => f.hash === q.hash),
    );
    if (quotes.length !== 1)
      throw Error("批注未匹配唯一的在库附件，请从原文献核对");
    const q = quotes[0];
    return rows({
      ...x,
      body:
        x.body +
        "\n\n> " +
        q.quote.split("\n").join("\n> ") +
        "\n\n批注 · " +
        y.title +
        " · 第 " +
        q.page +
        " 页",
      evidence: [
        ...links(x),
        {
          ...refOf(y),
          key: crypto.randomUUID(),
          page: q.page,
          hash: q.hash,
          direction: "open",
          reason: "页批注",
        },
      ],
      restricted: restricted(x, all) || restricted(y, all),
    });
  }
  if (n === "manuscript_caption" && same("paper") && v.caption.trim()) {
    const match = panels(x).filter((p) => p.label === v.title);
    if (match.length !== 1) throw Error("图版名需要唯一匹配");
    return rows({
      ...x,
      panels: panels(x).map((p) =>
        p.key === match[0].key
          ? { ...p, caption: v.caption, checked: false }
          : p,
      ),
    });
  }
  if (n === "record_rename") return rows({ ...x, title: v.title.trim() });
  if (same("project")) {
    if (n === "project_pin") return rows({ ...x, pinned: !x.pinned });
    if (n === "project_archive") return rows({ ...x, archived: true });
    if (n === "project_color" && /^#[0-9a-f]{6}$/i.test(v.color))
      return rows({ ...x, color: v.color });
  }
  if (
    n === "project_membership" &&
    !project &&
    ["task", "meeting", "note", "event", "question"].includes(x.kind) &&
    !x.plan &&
    !x.origin &&
    !restricted(x, all)
  ) {
    const dest = items.find(
      (t) =>
        t.id === v.project &&
        t.rev === v.projectRev &&
        t.kind === "project" &&
        !t.archived,
    );
    if (!dest) throw Error("请重新选择目标项目");
    return rows({ ...x, projectId: dest.id });
  }
  if (
    n === "calendar_remind" &&
    x.time &&
    x.date &&
    v.lead >= 0 &&
    v.lead <= 10080
  )
    return rows({ ...x, lead: v.lead });
  if (
    n === "calendar_repeat" &&
    ["event", "meeting", "task"].includes(x.kind) &&
    x.date &&
    !x.plan &&
    !x.fixed &&
    !x.through &&
    v.count > 0 &&
    v.count <= 26
  ) {
    const series = x.series || x.id;
    return rows(
      ...Array.from({ length: v.count }, (_, i) => {
        const date = dateKey(shift(parseDay(x.date!), 7 * (i + 1)));
        if (items.some((t) => t.series === series && t.date === date))
          throw Error(date + " 已有重复实例");
        return {
          ...makeItem(x.kind, x.title, x.projectId),
          date,
          time: x.time,
          endTime: x.endTime,
          lead: x.lead,
          series,
          parentId:x.parentId, discussionId:x.discussionId,
          origin: refOf(x),
        };
      }),
    );
  }
  if (n === "task_extract" && x.body.includes(v.quote) && v.quote.trim()) {
    const t = actionFor(x, v.quote, items);
    if (t.rev) throw Error("该选句已有待办");
    return rows({ ...t, date: v.date });
  }
  if (n === "task_reopen" && same("task"))
    return rows({ ...x, ...setPhase("待办"), inactive: undefined,waitingFor:undefined,follow:undefined });
  if (n === "task_repeat" && (same("experiment") || same("task")))
    return rows({...repeatItem(x),kind:"task",title:v.title||x.title+" · 副本",methodVersion:x.methodVersion,methodBody:x.methodBody});
  if (
    n === "task_observe" &&
    (same("experiment") || same("task")) &&
    v.body.trim()
  )
    return rows({
      ...x,
      body: x.body + "\n\n### 记录 · " + dateKey() + "\n" + v.body,
    });
  if (n === "method_extract" && ["note", "task", "experiment"].includes(x.kind))
    return rows({
      ...makeItem("method", x.title + " · 模板", x.projectId),
      body: x.body,
      origin: refOf(x),
    });
  if (n === "method_apply" && same("method"))
    return rows({
      ...repeatItem(x),
      title: v.title,
      kind: "task",
      body: x.body,
      methodId: x.id,
      methodVersion:refOf(x),methodBody:x.body,
      origin: refOf(x),
    });
  if (n === "delivery_follow" && same("delivery"))
    return rows(followUp(x, v.body || ""));
  if (
    (n === "evidence_link" || n === "manuscript_panel") &&
    y &&
    x.id !== y.id &&
    x.projectId === y.projectId &&
    y.kind !== "project" &&
    ["paper", "question", "note", "experiment", "meeting"].includes(x.kind)
  ) {
    const panel = n === "manuscript_panel" ? crypto.randomUUID() : undefined;
    if (panel && x.kind !== "paper") throw Error("请选择论文");
    if (!panel && links(x).some((t) => t.id === y.id && !t.panel))
      throw Error("已有来源");
    return rows({
      ...x,
      panels: panel
        ? [
            ...panels(x),
            { key: panel, label: v.title, caption: v.caption, checked: false },
          ]
        : x.panels,
      evidence: [
        ...links(x),
        {
          key: crypto.randomUUID(),
          ...refOf(y),
          panel,
          direction: "open",
          reason: v.reason,
        },
      ],
    });
  }
  throw Error("类型、状态或参数不适用，请在详情中核对");
}
