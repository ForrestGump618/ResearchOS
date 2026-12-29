import { scheduleRows } from "../relations";
import { localServer, tools, dayOf, intent, specs, check } from "../commands";
import { Item, labels, statuses, dateKey, refOf, searchable } from "../model";
import { readFile, history } from "../bridge";
import { Call, Change, reads, views } from "./actions";
export const safeName = (k: string) =>
  Object.hasOwn(specs, k) ? specs[k][0] : "未知操作";
export const commands = (list: Call[]) => {
  if (!Array.isArray(list) || !list.length || list.length > 32)
    throw Error("一次计划需要 1 至 32 个步骤");
  for (const c of list) {
    if (
      !c ||
      typeof c.name !== "string" ||
      Object.keys(c).some((k) => !["name", "arguments"].includes(k))
    )
      throw Error("动作格式无效");
    check(c.name, c.arguments);
  }
  return list;
};
export type Step = {
  deps: string[];
  call: Call;
  info: string;
  result?: any;
  ids: string[];
};
export type Batch = {
  id: string;
  at: number;
  steps: Step[];
  changes: Item[];
  expected: Record<string, number>;
  interrupted?: boolean;
  effects: Change[];
};
export const side = (n: string) =>
  reads.has(n) ? "读取" : views.has(n) ? "打开" : "变更";
const asText = (x: any): string =>
  typeof x === "object" && x !== null
    ? Array.isArray(x)
      ? x.map(asText).join("\n") || "没有匹配项"
      : x.title && x.id
        ? x.title +
          " · v" +
          x.rev +
          (x.date
            ? " · " +
              x.date +
              (x.through && x.through !== x.date ? " 至 " + x.through : "")
            : " · 未排期") +
          (x.time ? " " + x.time + (x.endTime ? "–" + x.endTime : "") : "") +
          (x.status
            ? " · " +
              ((
                { done: "已完成", todo: "待办", waiting: "等待" } as Record<
                  string,
                  string
                >
              )[x.status] || x.status)
            : "") +
          (x.body ? "\n" + x.body : "") +
          (x.files ? "\n" + x.files.map((f: any) => f.name).join("、") : "")
        : Object.entries(x)
            .map(([k, v]) => k + "  " + asText(v))
            .join("\n")
    : String(x ?? "");
export function describe(x: Item, before?: Item, rows: Item[] = []) {
  const display = (key: string, v: any) => {
    if (v == null || v === "") return "清空";
    if (typeof v === "boolean") return v ? "是" : "否";
    if (key === "status" && Object.hasOwn(statuses, v))
      return statuses[v as keyof typeof statuses];
    if (["projectId", "parentId", "discussionId","experimentId","batchId"].includes(key))
      return rows.find((t) => t.id === v)?.title || "已关联的记录";
    return String(v);
  };
  const delta = (k: string) =>
    JSON.stringify(x[k]) !== JSON.stringify(before?.[k]);
  const list: string[] = [];

  for (const [k, title] of Object.entries({
    title: "名称",
    status: "状态",
    date: "日期",
    through: "结束日期",
    time: "开始",
    endTime: "结束",
    lead: "提前提醒（分）",
    projectId: "项目",
    identifier: "编号",
    location: "位置",
    archived: "归档",
    pinned: "置顶",
    color: "颜色",
    doi: "DOI",
    pmid: "PMID",
    follow: "跟进",
    waitingFor: "等待",
    tags: "标签",
    parentId: "所属任务",
    discussionId: "讨论",
    sourceUrl: "文件链接",
  })) {
    if (
      !before &&
      (k === "title" ||
        k === "color" ||
        (k === "status" && x.status === "todo" && x.kind !== "task"))
    )
      continue;
    if (delta(k))
      list.push(
        title +
          "  " +
          (before?.[k] != null ? display(k, before[k]) + " → " : "") +
          display(k, x[k]),
      );
  }
  if (x.sourceRefs && delta("sourceRefs"))
    list.push("关联 · " + x.sourceRefs.map((t: any) => t.title).join("、"));
  if (delta("checklist") && x.checklist)
    list.push(
      "准备 · " +
        x.checklist
          .map((t: any) => t.text + (t.due ? " " + t.due : ""))
          .join("、"),
    );
  if (delta("plan") && x.plan?.needs)
    list.push(
      "前置 · " +
        x.plan.needs
          .map((d: any) => rows.find((t) => t.id === d.id)?.title || d.id)
          .join("、"),
    );
  if (delta("priority") && x.priority) list.push("优先级 " + x.priority);
  if (delta("origin") && x.origin && !x.discussionId && !x.parentId)
    list.push("来源 · " + (x.origin.title || "关联记录"));
  if (x.lab && delta("lab")) {
    const p = x.lab.plan;
    const cols = [
      ["读数", p.value],
      ["单位 ID", p.id],
      ["分组", p.group],
      ["批次", p.batch],
    ] as const;
    list.push(
      cols
        .filter(([, n]) => n >= 0)
        .map(([name, n]) => name + " 第 " + (n + 1) + " 列")
        .join(" · "),
    );
    list.push(
      [
        p.design === "paired"
          ? "配对设计"
          : p.design === "independent"
            ? "独立组"
            : "设计待核对",
        p.test ? "两组比较" : "仅描述",
        p.unit,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
  if (delta("body") && x.body && (before || x.body !== x.title))
    list.push(
      x.body.startsWith(before?.body || "")
        ? x.body.slice(before?.body.length || 0)
        : x.body,
    );
  if (delta("evidence") && x.evidence)
    list.push(
      "关联 " + x.evidence.map((r: any) => r.title + " v" + r.rev).join("、"),
    );
  if (delta("panels") && x.panels)
    list.push(
      "图版 " +
        x.panels.map((r: any) => r.label + " " + (r.caption || "")).join("、"),
    );
  return list.filter(Boolean).join("\n") || (before ? "更新内容" : "");
}
export async function prepare(
  calls: Call[],
  items: Item[],
  project?: Item,
  signal?: AbortSignal,
  progress?: (n: number) => void,
  read = readFile,
  upload?:ReturnType<typeof import("./intake").selection>["upload"],
  local?:ReturnType<typeof import("./directory").sourceTools>["link"],
) {
  const result: Batch = {
    id: crypto.randomUUID(),
    at: Date.now(),
    steps: [],
    changes: [],
    expected: {},
    effects: [],
  };
  const working = items.filter((t) => !t.deleted).map((i) => ({ ...i }));
  const touched = new Map<string, Item>();
  const pin = (x?: Item) => {
    if (x && x.rev > 0) result.expected[x.id] = x.rev;
  };
  pin(project);
  for (const [i, c] of commands(calls.map(c=>c.name.startsWith("experiment_")?{...c,name:c.name.replace("experiment_","task_")}:c)).entries()) {
    signal?.throwIfAborted();
    const input = { ...c.arguments }
    const localId=c.name==="record_create"?input.localId:undefined
    const fid = c.name==="record_create"?input.attachment:undefined
    const folder = c.name==="record_create"?input.folder:undefined
    if(c.name==="record_create"){
      if(localId!==undefined&&(!local||fid!==undefined||!["sourcefile","dataset","method","paper","note","reference","meeting"].includes(input.kind)))throw Error("目录文件请指定 localId 和资料类型，不同时添加附件")
      delete input.localId
      if(folder!==undefined&&(!(fid||localId)||!folder.trim()||folder.length>32||/[\\/\r\n]/.test(folder)))throw Error("请为附件指定简短分类名")
      if(fid!==undefined&&(!upload||!["sourcefile","dataset","reference","paper","note","method","meeting","analysis"].includes(input.kind)))throw Error("请选择文件并指定可归档的资料类型")
      delete input.attachment;delete input.folder
    }
    const
      deps = new Set<string>();
    for (const field of ["id", "project", "source"]) {
      const key = field === "id" ? "rev" : field + "Rev";
      if (typeof input[field] === "string" && /^\$\d+$/.test(input[field])) {
        const step = Number(input[field].slice(1)),
          op = result.steps[step - 1];
        if (!op || op.ids.length !== 1 || input[key] !== 0)
          throw Error(
            "第 " + (i + 1) + " 步依赖无效，请引用已有步骤的唯一对象，版本填 0",
          );
        const ref = working.find((t) => t.id === op.ids[0]);
        if (!ref) throw Error("引用的对象不可用");
        input[field] = ref.id;
        input[key] = ref.rev;
        for (const d of op.deps) deps.add(d);
      }
      if (input[field]) deps.add(input[field]);
    }
    if (c.name === "project_digest")
      for (const x of working.filter((t) => t.projectId === input.id)) {
        pin(x);
        deps.add(x.id);
      }
    if (signal) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    signal?.throwIfAborted();
    for(const k of ["experimentId","batchId"]){
      if(!input[k])continue
      if(/^\$\d+$/.test(input[k])){
        const op=result.steps[Number(input[k].slice(1))-1]
        if(!op||op.ids.length!==1)throw Error("实验关联步骤无效")
        input[k]=op.ids[0]
        op.deps.forEach(id=>deps.add(id))
      }
      pin(working.find(t=>t.id===input[k]));deps.add(input[k])
    }
    const target = working.find((t) => t.id === input.id);
    pin(target);
    pin(working.find((t) => t.id === input.source));
    pin(working.find((t) => t.id === input.project));
    if (target) {
      pin(working.find((t) => t.id === target.projectId));
      pin(working.find((t) => t.id === target.analysisId));
    }
    let output: Item[] = [];
    const srv = localServer({
      items: working,
      read,
      history,
      project: project?.id,
      review: async (rows) => {
        output = rows;
      },
      effect: (e) => result.effects.push(e),
    });
    await srv({ jsonrpc: "2.0", id: 0, method: "initialize" });
    const reply = await srv({
      jsonrpc: "2.0",
      id: i + 1,
      method: "tools/call",
      params: { name: c.name, arguments: input },
    });
    if (reply.error)
      throw Error(
        "第 " +
          (i + 1) +
          " 步 · " +
          safeName(c.name) +
          " · " +
          reply.error.message,
      );
    signal?.throwIfAborted();
    if(localId!==undefined){
      const source=await local!(localId,c.arguments.kind!=="sourcefile")
      signal?.throwIfAborted()
      const x=output[0]
      const old=working.find(t=>t.projectId===x.projectId && (t.sourceLocal?.hash===source.sourceLocal.hash||t.files?.some(f=>f.hash===source.sourceLocal.hash)))
      if(old)throw Error("已关联原件 "+JSON.stringify(refOf(old)))
      Object.assign(x,source,{tags:[folder?.trim()||"本地文件"]})
    }
    if(fid!==undefined){
      const {file,path}=await upload!(fid)
      signal?.throwIfAborted()
      const x=output[0]
      if(!x||output.length!==1)throw Error("附件缺少归属")
      const duplicate=working.find(t=>t.projectId===x.projectId&&t.files?.some(f=>f.hash===file.hash))
      if(duplicate)throw Error("同一原件已登记，请复用 "+JSON.stringify(refOf(duplicate)))
      x.files=[file]
      x.sourcePath=path
      x.tags=[folder?.trim()||"导入资料"]
      x.body=[x.body,"原目录 · "+path].filter(Boolean).join("\n\n")
    }
    output = scheduleRows(output, working);
    for (const row of output) {
      if (
        row.rev === 0 &&
        row.projectId !== project?.id &&
        !working.some((t) => t.id === row.projectId && t.kind === "project")
      )
        throw Error("找不到归属项目");
      const pinVersion = (ref: any) => {
        const r = ref && touched.get(ref.id);
        return r && ref.rev === r.rev ? { ...ref, rev: r.rev + 1 } : ref;
      };
      if (row.origin && (row.id !== target?.id || !target?.origin))
        row.origin = pinVersion(row.origin);
      if (
        row.evidence &&
        ["reference_quote", "manuscript_panel", "evidence_link"].includes(
          c.name,
        )
      )
        row.evidence = row.evidence.map((e: any, j: number) =>
          j === row.evidence.length - 1 ? pinVersion(e) : e,
        );
      if (row.projectId) deps.add(row.projectId);
      const ix = working.findIndex((t) => t.id === row.id);
      if (ix < 0) working.push(row);
      else working[ix] = row;
      touched.set(row.id, row);
    }
    const data = reads.has(c.name)
      ? JSON.parse(reply.result.content[0].text)
      : undefined;
    const ids = output.length
      ? output.map((x) => x.id)
      : Array.isArray(data)
        ? data.map((x) => x?.id).filter(Boolean)
        : target
          ? [target.id]
          : [];
    if (reads.has(c.name))
      for (const id of ids) pin(working.find((t) => t.id === id));
    const info =
      data != null
        ? asText(data).slice(0, 4200)
        : output.length
          ? output.map((x) => x.title).join("、")
          : target?.title || input.view;
    result.steps.push({ call: c, info, result: data, ids, deps: [...deps] });
    progress?.(i + 1);
  }
  result.changes = [...touched.values()];
  if (result.changes.length > 100)
    throw Error("单次最多 100 项变更，请拆分任务");
  return result;
}
export function valid(batch: Batch, items: Item[]) {
  if (Date.now() - batch.at > 600000) throw Error("预览已过期，请重新核对");
  if (
    Object.entries(batch.expected).some(
      ([id, v]) => !items.some((t) => t.id === id && t.rev === v && !t.deleted),
    )
  )
    throw Error("来源发生变化，请重新生成计划");
}
export class NeedChoice extends Error {
  constructor(
    public choices: Item[],
    public phrase: string,
  ) {
    super("请选择「" + phrase + "」对应的记录");
  }
}
export function localPlan(
  q: string,
  items: Item[],
  target?: Item,
  project?: Item,
) {
  const rows = items.filter(
    (t) =>
      !t.deleted &&
      (!project || t.projectId === project.id || t.id === project.id),
  );
  const out: Call[] = [];
  let created = "",
    destination = "";
  const add = (name: string, args: any = {}) =>
    out.push({ name, arguments: args });
  const find = (s: string, kind?: string) => {
    const word = s.replace(/^[\s「“《"]+|[\s」”》"]+$/g, "");
    const hits = rows.filter((x) => !kind || x.kind === kind);
    if (!word && target && hits.some((x) => x.id === target.id)) return target;
    const exact = hits.filter((x) => x.title === word || x.id === word);
    const candidates = exact.length
      ? exact
      : hits.filter((x) => word && x.title.includes(word));
    if (candidates.length !== 1) {
      if (candidates.length > 1) throw new NeedChoice(candidates, word);
      throw Error(
        "请指定" +
          (labels[kind || ""] || "记录") +
          "名称，或先在范围里选择记录",
      );
    }
    return candidates[0];
  };
  let last = target;
  const ref = (s: string, k?: string) => {
    if (
      created &&
      ["", "它", "该任务", "刚才的记录", "上一步", "该项目", "该分析"].includes(
        s.trim(),
      )
    )
      return { id: created, rev: 0 };
    created = "";
    const t = !s.trim() && last ? last : find(s, k);
    last = t;
    return { id: t.id, rev: t.rev };
  };
  for (const part of q
    .split(/[；;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    let m: RegExpMatchArray | null;
    if (
      (m = part.match(/^(添加标签|移除标签|跟进任务)\s*(.*?)[：:]\s*(.+)$/))
    ) {
      add(
        m[1] === "添加标签"
          ? "tag_add"
          : m[1] === "移除标签"
            ? "tag_remove"
            : "discussion_follow",
        { ...ref(m[2]), title: m[3] },
      );
      if (m[1] === "跟进任务") created = "$" + out.length;
    } else if ((m = part.match(/^查标签[：:\s]*(.+)$/)))
      add("tag_list", { query: m[1] });
    else if ((m = part.match(/^(关联资料|归属任务)\s*(.*?)[：:]\s*(.+)$/))) {
      const s = find(m[3], m[1] === "归属任务" ? "task" : undefined);
      add(m[1] === "归属任务" ? "slot_assign" : "record_connect", {
        ...ref(m[2]),
        source: s.id,
        sourceRev: s.rev,
      });
    } else if (
      (m = part.match(/^关联文件\s*(.*?)[：:]\s*(\S+)\s+(https?:\/\/\S+)$/))
    )
      add("source_link", { ...ref(m[1]), title: m[2], url: m[3] });
    else if (
      (m = part.match(
        /^安排日程\s*(.*?)[：:]\s*(\d{4}-\d\d-\d\d)(?:\s+(\d\d:\d\d)(?:[-至](\d\d:\d\d))?)?(?:\s+(.+))?$/,
      ))
    )
      add("task_slot", {
        ...ref(m[1], "task"),
        date: m[2],
        ...(m[3] ? { time: m[3] } : {}),
        ...(m[4] ? { endTime: m[4] } : {}),
        ...(m[5] ? { title: m[5] } : {}),
      });
    else if (
      (m = part.match(
        /^(?:添加准备(?:事项)?|新增准备|拆分子任务|添加子任务|登记产出|添加产出|等待)\s*(.*?)[：:]\s*(.+)$/,
      ))
    ) {
      const name = part.startsWith("等待")
        ? "task_wait"
        : /^[^：:]*子任务/.test(part)
          ? "task_child"
          : /^[^：:]*产出/.test(part)
            ? "task_output"
            : "task_prepare_add";
      add(name, {
        ...ref(m[1], "task"),
        [name === "task_wait" ? "body" : "title"]: m[2],
      });
    } else if ((m = part.match(/^(引用|依赖)\s*(.*?)[：:]\s*(.+)$/))) {
      const s = find(m[3]);
      add(m[1] === "依赖" ? "task_require" : "task_link", {
        ...ref(m[2], "task"),
        source: s.id,
        sourceRev: s.rev,
      });
    } else if (/^(查看排期|检查排期|甘特排期)$/.test(part)) add("gantt_list");
    else if (
      (m = part.match(
        /^排期\s*(.+?)\s+(\d{4}-\d\d-\d\d)\s*(?:至|到|~)\s*(\d{4}-\d\d-\d\d)$/,
      ))
    )
      add("gantt_schedule", { ...ref(m[1]), date: m[2], through: m[3] });
    else if ((m = part.match(/^读取(?:PDF|文献)?\s*(.*?)\s*第\s*(\d+)\s*页$/i)))
      add("pdf_read", { ...ref(m[1]), page: Number(m[2]) });
    else if ((m = part.match(/^检索PDF\s*(.*?)\s*[：:]\s*(.+)$/i)))
      add("pdf_find", { ...ref(m[1]), query: m[2] });
    else if (/^(查看|检查)?(今天|明天|本周)?(的)?(日程)?冲突$/.test(part))
      add("calendar_conflicts", { date: dayOf(part) || dateKey() });
    else if (/^(逾期待办|逾期任务|查看逾期)$/.test(part))
      add("task_overdue", { date: dateKey() });
    else if (/^(概览|工作区概览|统计工作区)$/.test(part))
      add("workspace_overview");
    else if (/^(我的待办|列出待办|未完成任务|待办清单|查待办)$/.test(part))
      add("task_list");
    else if (
      (m = part.match(
        /^(?:打开|切到|切换到)(日|周|月|年|记录|资产库|时间轴|状态|甘特图)(?:视图|历)?$/,
      ))
    )
      add("view_open", { view: m[1] });
    else if ((m = part.match(/^(?:搜索|查找|查附件|查找附件)\s*(.+)/)))
      add(part.includes("附件") ? "asset_list" : "search", {
        query: m[1].replace(/^附件/, ""),
      });
    else if (/空档|空闲|有哪些日程|的日程$/.test(part))
      add(/空档|空闲/.test(part) ? "calendar_free" : "calendar_list", {
        date: dayOf(part) || dateKey(),
      });
    else if (
      (m = part.match(
        /^(?:新建|创建|添加|写一条)(项目|任务|待办|会议|讨论|随手记|日程|笔记|记录|方法|实验|论文|分析|文献|数据集)[：:\s]*(.+)$/,
      ))
    ) {
      const title = m[2].trim(),
        kind =
          m[1] === "会议"||m[1]==="讨论"
            ? "meeting"
            : m[1] === "待办"
              ? "task"
              : m[1] === "笔记"
                ? "note"
                : Object.keys(labels).find((k) => labels[k] === m![1]);
      if (kind === "project") {
        add("project_create", { title });
        destination = "$" + out.length;
      } else if (kind === "reference") add("reference_add", { title });
      else {
        const a = intent(title).args;
        add("record_create", {
          kind,
          title,
          ...(a.date && ["task", "meeting", "event"].includes(kind!)
            ? { ...a, kind }
            : {}),
          ...(["idea", "note"].includes(kind!) ? { body: title } : {}),
          ...(destination ? { project: destination, projectRev: 0 } : {}),
        });
      }
      created = "$" + out.length;
    } else if ((m = part.match(/^(?:把|将)?(.*?)改名为(.+)$/)))
      add("record_rename", { ...ref(m[1]), title: m[2] });
    else if (
      (m = part.match(/^(?:给|向)?(.*?)追加(?:正文|记录|观察)?[：:](.+)$/))
    )
      add(part.includes("追加观察") ? "task_observe" : "record_append", {
        ...ref(m[1]),
        body: m[2],
      });
    else if ((m = part.match(/^(?:把|将)?(.*?)(?:改到|移到|改期到)(.+)$/))) {
      const parsed = intent(m[2] + " 日程").args;
      const r = ref(m[1]);
      add("calendar_reschedule", {
        ...r,
        date: dayOf(m[2]) || last?.date,
        time: parsed.time,
      });
    } else if (
      (m = part.match(/^(?:把|将)?(.*?)(?:归入|移入)(?:项目)?(.+)$/))
    ) {
      const t = find(m[2], "project");
      add("project_membership", {
        ...ref(m[1]),
        project: t.id,
        projectRev: t.rev,
      });
    } else if ((m = part.match(/^(.*?)(?:每周重复|重复)(\d+)(?:周|次)$/)))
      add("calendar_repeat", { ...ref(m[1]), count: +m[2] });
    else if ((m = part.match(/^(?:提取待办|转为任务)[：:](.+)$/)))
      add("task_extract", { ...ref(""), quote: m[1], date: dayOf(m[1]) });
    else if (
      (m = part.match(
        /^(开始任务|重新打开任务|生成分析笔记|预检分析|查看关联|生成项目周报|列出运行|恢复项目|完成任务|完成待办|完成|打开|读取|查看历史|检查论文|检查准备|重复实验|提取模板|复算|运行分析|新建修回|查看批注|汇总项目|置顶项目|归档项目|查看缺失|缺失统计)[：:\s]*(.*)$/,
      ))
    ) {
      const k: Record<string, string> = {
        开始任务: "task_start",
        重新打开任务: "task_reopen",
        生成分析笔记: "analysis_report",
        预检分析: "analysis_review",
        查看关联: "record_links",
        生成项目周报: "project_digest",
        列出运行: "analysis_list",
        恢复项目: "project_restore",
        完成任务: "task_complete",
        完成待办: "task_complete",
        完成: "task_complete",
        打开: "record_open",
        读取: "record_read",
        查看历史: "change_history",
        检查论文: "manuscript_check",
        检查准备: "task_prepare",
        重复实验: "task_repeat",
        提取模板: "method_extract",
        复算: "analysis_replay",
        运行分析: "analysis_run",
        新建修回: "manuscript_revision",

        查看批注: "reference_annotations",
        汇总项目: "project_summary",
        置顶项目: "project_pin",
        归档项目: "project_archive",
        查看缺失: "asset_profile",
        缺失统计: "asset_profile",
      };
      const cmd = k[m[1]],
        r = ref(
          m[2],
          cmd === "task_complete"
            ? "task"
            : cmd.startsWith("project_")
              ? "project"
              : undefined,
        );
      if (cmd === "asset_profile") {
        const fs = last?.files?.filter((f) => /\.(csv|tsv)$/i.test(f.name));
        if (fs?.length !== 1)
          throw Error(
            "请选择只有一张 CSV 或 TSV 附表的记录，或从工具中指定摘要",
          );
        add(cmd, { ...r, hash: fs[0].hash });
      } else add(cmd, r);
      if (
        [
          "analysis_run",
          "analysis_replay",
          "analysis_report",
          "project_digest",
          "task_repeat",
          "method_extract",
          "manuscript_revision",
        ].includes(cmd)
      )
        created = "$" + out.length;
    } else {
      const c = intent(part, last);
      if (
        c.name === "record_create" &&
        c.args.kind === "note" &&
        !part.startsWith("/")
      )
        throw Error("尚未识别此句。请补充操作和对象，或在设置中连接模型。");
      add(c.name, c.args);
    }
  }
  return commands(out);
}
export function fields(n: string) {
  return [...specs[n][1], ...specs[n][2]];
}
export const captions: Record<string, string> = {
  localId:"本地目录 L 编号。sourcefile 只链接原件，dataset、method、reference、paper、meeting、note 保存可追溯副本",
  attachment:"本轮文件编号，如 F1，将原件复制到本地资产库",
  folder:"资料分类标签（附件可选）",
  title: "标题",
  body: "正文",
  id: "操作对象",
  rev: "对象版本",
  source: "证据来源",
  sourceRev: "来源版本",
  project: "目标项目",
  projectRev: "项目版本",
  query: "检索词",
  date: "日期",
  through: "结束日期",
  time: "开始时间 HH:mm，同时提供 date",
  endTime: "结束时间 HH:mm，晚于 time",
  lead: "提前分钟",
  count: "重复周数",
  kind: "记录类型",
  weekdays:"是否跳过周末，跳过填是，包含周末填否",
  every:"每隔几天提醒一次，数字字符串",
  quote: "原文选句",
  url: "在线文件地址",
  color: "HEX 颜色",
  reason: "依据",
  caption: "图注",
  location: "位置",
  view: "视图",
  hash: "附件",
  page: "PDF 页码",
  valueColumn: "读数列",
  unitColumn: "独立单位 ID 列",
  groupColumn: "分组列",
  batchColumn: "批次列",
  design: "设计",
  unit: "量纲",
  test: "统计方法",
  priority: "优先级",
};
export const defs = tools.map((t) => ({
  type: "function",
  function: {
    name: t.name,
    description: t.description,
    parameters: {
      ...t.inputSchema,
      properties: Object.fromEntries(
        Object.entries(t.inputSchema.properties).map(([k, v]) => [
          k,
          { ...v, description: captions[k] },
        ]),
      ),
    },
  },
}));

export function moveStep(ops: Call[], from: number, to: number) {
  const order = ops.map((_, i) => i);
  order.splice(from, 1);
  if (to >= 0) order.splice(to, 0, from);
  return order.map((index, i) => {
    const c = ops[index],
      args = { ...c.arguments };
    for (const k of ["id", "project", "source"]) {
      if (!/^\$\d+$/.test(args[k])) continue;
      const newIndex = order.indexOf(+args[k].slice(1) - 1);
      if (newIndex < 0 || newIndex >= i)
        throw Error("先调整依赖此结果的后续步骤");
      args[k] = "$" + (newIndex + 1);
    }
    return { ...c, arguments: args };
  });
}
