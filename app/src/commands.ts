import {sequence10} from "./workspace10"
import { prepareSave } from "./planning/rules";
import { extra, extended, type Change } from "./agent/actions";
import {
  Item,
  dateKey,
  parseDay,
  shift,
  weekStart,
  makeItem,
  searchable,
  labels,
  Attachment,
} from "./model";
import { movePlan } from "./reschedule";
import { readSheet } from "./data/engine";
export const pad = (n: number) => String(n).padStart(2, "0");
export const clock = (t: number) => pad(Math.floor(t / 60)) + ":" + pad(t % 60);
const dayRx =
  /(?:\d{4}[-/年])?\d{1,2}[-/月]\d{1,2}日?|今天|明天|后天|大后天|(?:下下|下|本|这)?(?:周|星期)[一二三四五六日天]/;
export function dayOf(text: string, now = new Date()) {
  const raw = text.match(dayRx)?.[0];
  if (!raw) return;
  const nums = raw.match(/\d+/g)?.map(Number);
  if (nums) {
    const d = new Date(
      nums.length === 3 ? nums[0] : now.getFullYear(),
      nums.at(-2)! - 1,
      nums.at(-1)!,
      12,
    );
    if (d.getMonth() !== nums.at(-2)! - 1 || d.getDate() !== nums.at(-1))
      throw Error("日期无效，请检查月份和天数");
    return dateKey(d);
  }
  const i = ["今天", "明天", "后天", "大后天"].indexOf(raw);
  if (i >= 0) return dateKey(shift(now, i));
  const base = weekStart(now),
    k = "一二三四五六日天".indexOf(raw.at(-1)!);
  const wd = Math.min(k, 6);
  return dateKey(
    shift(
      base,
      wd +
        (raw.startsWith("下下")
          ? 14
          : raw.startsWith("下")
            ? 7
            : /^[周星]/.test(raw) && dateKey(shift(base, wd)) < dateKey(now)
              ? 7
              : 0),
    ),
  );
}
const num = (s: string) =>
  /^\d+$/.test(s)
    ? Number(s)
    : s === "两"
      ? 2
      : s.includes("十")
        ? (num0(s.split("十")[0]) || 1) * 10 + num0(s.split("十")[1])
        : num0(s);
const num0 = (s: string) => "零一二三四五六七八九".indexOf(s);
export type Proposal = {
  name: string;
  args: Record<string, any>;
  label: string;
};
export function intent(
  raw: string,
  last?: Item,
  now = new Date(),
  seed?: Partial<Item>,
): Proposal {
  const q = raw.trim();
  if (!q) throw Error("先写下一句话");
  if (/^撤销(刚才(那步|一步)?)?$/.test(q))
    return { name: "change_undo", args: {}, label: "撤销上次变更" };
  const delay = q.match(/^(?:再)?(晚|推迟|提前|早|延后)(半|\d+)(小时|分钟)$/);
  if (delay) {
    if (!last?.date || !last.time) throw Error("请先打开有时间的日程");
    const offset =
      (delay[2] === "半" ? 0.5 : +delay[2]) *
      (delay[3] === "小时" ? 60 : 1) *
      (/早|提前/.test(delay[1]) ? -1 : 1);
    const t = +last.time.slice(0, 2) * 60 + +last.time.slice(3) + offset;
    if (!Number.isInteger(t) || t < 0 || t >= 1440)
      throw Error("请在日程中调整跨日时间");
    return {
      name: "calendar_reschedule",
      args: { id: last.id, rev: last.rev, date: last.date, time: clock(t) },
      label: "改期 · " + last.title + " → " + clock(t),
    };
  }
  if (
    /缺失|缺了|缺哪些|空值/.test(q) &&
    /表|字段|列|数据/.test(q) &&
    /[？?]|哪些|多少|统计|查看/.test(q)
  )
    return { name: "asset_profile", args: {}, label: "在本机检查表格缺失值" };
  const kind = Object.keys(labels).find(
    (k) => !["run", "snapshot"].includes(k) && q.startsWith("/" + labels[k]),
  );
  const note = () => ({
    name: "record_create",
    args: { kind: "note", title: q.split("\n")[0].slice(0, 80), body: q },
    label: "保存为记录",
  });
  if (q.includes("\n")) return note();
  if (kind) {
    const title = q.slice(1 + labels[kind].length).trim();
    return {
      name: "record_create",
      args: { kind, title },
      label: (title ? "创建" : "打开") + labels[kind] + "编辑器",
    };
  }
  if (/^(?:记录|笔记)[：:]/.test(q)) return note();
  const rem = q.match(/提前\s*(半|\d+)\s*(小时|分钟)(?:提醒我?|通知我?)?/);
  const rest = q.replace(rem?.[0] || "", "");
  const tm = rest.match(
    /(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2}|[零一二两三四五六七八九十]{1,3})(?:[:：](\d{1,2})|[点时](半|一刻|三刻|\d{1,2}分?)?)/,
  );
  const task = /^(?:待办|任务|记得)|前(?:核对|完成|提交|检查)/.test(q);
  if (!seed?.date && !task && !tm && !dayRx.test(q)) return note();
  const date =
    dayOf(rest, now) || seed?.date || (tm ? dateKey(now) : undefined);
  let time = seed?.time;
  if (tm) {
    let h = num(tm[2]);
    const m = tm[3]
      ? +tm[3]
      : tm[4] === "半"
        ? 30
        : tm[4] === "一刻"
          ? 15
          : tm[4] === "三刻"
            ? 45
            : parseInt(tm[4] || "0");
    if (tm[1] && /下午|晚上|中午/.test(tm[1]) && h < 12) h += 12;
    if (h === 12 && /凌晨|上午/.test(tm[1] || "")) h = 0;
    if (h < 0 || h > 23 || m > 59) throw Error("时间超出范围，请检查时分");
    time = clock(h * 60 + m);
  }
  const title = rest
    .replace(dayRx, "")
    .replace(tm?.[0] || "", "")
    .replace(/^(请|安排|添加|待办|任务|前|在|[:：\s])+/, "")
    .replace(/[，,。 ]+$/, "")
    .trim();
  if (
    !title ||
    (!time &&
      !task &&
      !seed?.date &&
      !/会|安排|预约|讨论|提醒|讲座|答辩/.test(q))
  )
    return note();
  const k = task
    ? "task"
    : /组会|例会|会议|讨论/.test(title)
      ? "meeting"
      : "event";
  const start = time ? +time.slice(0, 2) * 60 + Number(time.slice(3)) : 0;
  const lead = rem
    ? (rem[1] === "半" ? 0.5 : +rem[1]) * (rem[2] === "小时" ? 60 : 1)
    : undefined;
  if (lead != null && (!time || lead > 10080 || !Number.isInteger(lead)))
    throw Error("请指定开始时刻和七天内的整分钟提醒");
  return {
    name: "record_create",
    args: {
      kind: k,
      title,
      date,
      time,
      endTime: time && start < 1380 ? clock(start + 60) : undefined,
      lead,
    },
    label: [
      labels[k],
      date,
      time,
      lead != null ? "提前 " + lead + " 分钟 · 应用内提醒" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
export function profile(bytes: Uint8Array, file: Attachment) {
  const sheet = readSheet(bytes, file.name);
  const columns = sheet.headers.map((s, i) => ({
    name: i + 1 + " · " + (s || "未命名"),
    missing: sheet.rows.filter((r) =>
      /^(?:NA|N\/A|null|nan)?$/i.test((r.cells[i] || "").trim()),
    ).length,
  }));
  const summary =
    file.name +
    " · " +
    sheet.rows.length +
    " 行，" +
    columns.length +
    " 列\n" +
    columns
      .map((c) => c.name + " 缺失 " + c.missing + " / " + sheet.rows.length)
      .join("\n");
  return {
    summary,
    columns,
    sample: sheet.rows.slice(0, 8),
    count: sheet.rows.length,
  };
}
export const specs: Record<string, [string, string[], string[]]> = {
  ...extra,
  search: ["本地搜索", ["query"], []],
  record_create: [
    "新建记录，实验用 experiment，批次用 experiment 并给父实验 experimentId，任务可指定 experimentId 与 batchId。其余 kind 可用 task、event、meeting、note、paper、idea、method、analysis、dataset、sourcefile、reference",
    ["kind", "title"],
    ["body", "date", "time", "endTime", "lead", "project", "projectRev","attachment","folder","localId","experimentId","batchId","pmid","doi"],
  ],
  calendar_reschedule: ["对已有任务或日程改期，省略 endTime 时保留原时长", ["id", "rev", "date"], ["time","endTime"]],
  task_complete: ["完成待办", ["id", "rev"], []],
  record_append: ["追加正文", ["id", "rev", "body"], []],
  asset_profile: ["计算表格缺失", ["id", "rev", "hash"], []],
};
export const tools = Object.entries(specs).map(
  ([name, [description, required, optional]]) => ({
    name,
    description,
    inputSchema: {
      type: "object",
      properties: Object.fromEntries(
        [...required, ...optional].map((k) => [
          k,
          {
            ...(name==="contact_update"&&k==="weekdays"?{enum:["是","否"]}:{}),
            ...(name==="lab_entry"&&k==="section"?{enum:["实验设计","实验记录","结果与讨论","设计","记录","结果"]}:{}),
            type: [
              "lead",
              "rev",
              "count",
              "sourceRev",
              "projectRev",
              "minutes",
              "dailyMinutes",
              "page",
            ].includes(k)
              ? "integer"
              : "string",
          },
        ]),
      ),
      required,
      additionalProperties: false,
    },
  }),
);
export function check(name: string, v: Record<string, any>) {
  const spec = tools.find((t) => t.name === name);
  if (
    !spec ||
    Array.isArray(v) ||
    Object.values(v || {}).some(
      (t) => typeof t === "string" && t.length > 32000,
    ) ||
    !v ||
    typeof v !== "object" ||
    spec.inputSchema.required.some((k) => v[k] == null) ||
    Object.keys(v).some(
      (k) =>
        !Object.hasOwn(spec.inputSchema.properties, k) ||
        (v[k] !== undefined &&
          (["lead", "rev", "count", "sourceRev", "projectRev", "page", "minutes", "dailyMinutes"].includes(
            k,
          )
            ? !Number.isSafeInteger(v[k])
            : typeof v[k] !== "string")),
    )
  )
    throw Error(spec ? "工具参数无效。"+name+" 必填字段 "+(spec.inputSchema.required.join("、")||"无")+"。仅接受 "+Object.keys(spec.inputSchema.properties).join("、")+"。版本与页码用整数，省略空的可选字段。" : "工具参数无效");
  if (
    v.date !== undefined &&
    (!/^\d{4}-\d\d-\d\d$/.test(v.date) || dateKey(parseDay(v.date)) !== v.date)
  )
    throw Error("日期无效");
  if (
    v.through !== undefined &&
    (!/^\d{4}-\d\d-\d\d$/.test(v.through) ||
      dateKey(parseDay(v.through)) !== v.through ||
      (v.date && v.date > v.through))
  )
    throw Error("结束日期无效");
  if (v.page !== undefined && v.page < 1) throw Error("页码从 1 开始");
  if (
    [v.time, v.endTime].some(
      (t) => t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t),
    ) ||
    (v.endTime && (!v.time || v.time >= v.endTime)) ||
    (v.time && !v.date) ||
    (name !== "calendar_remind" &&
      v.lead != null &&
      (!v.time || v.lead < 0 || v.lead > 10080))
  )
    throw Error("时间或提醒无效");
}
export function plan(
  name: string,
  v: Record<string, any>,
  items: Item[],
  projectId?: string,
): Item[] {
  check(name, v);
  if (name === "search")
    return items
      .filter((x) =>
        searchable(x).toLowerCase().includes(v.query.toLowerCase()),
      )
      .slice(0, 60);
  if (name === "record_create") {
    if(v.localId!==undefined||v.attachment!==undefined||v.folder!==undefined) throw Error("请先在助手中添加附件")
    if (v.project != null || v.projectRev != null) {
      if (
        (projectId && v.project !== projectId) ||
        !items.some(
          (t) =>
            t.kind === "project" &&
            t.id === v.project &&
            t.rev === v.projectRev &&
            !t.archived &&
            !t.deleted,
        )
      )
        throw Error("目标项目已变化或超出授权范围");
      projectId = v.project;
      const { project, projectRev, ...rest } = v;
      v = rest;
    }
    if (
      !Object.hasOwn(labels, v.kind) ||
      ![
        "note",
        "meeting",
        "task",
        "event",
        "experiment",
        "paper",
        "idea",
        "method",
        "analysis",
        "dataset","sourcefile","reference","sample",
      ].includes(v.kind) ||
      !v.title.trim() ||
      v.title.length > 256
    )
      throw Error("请使用详细编辑器");
    if(v.experimentId||v.batchId){
      const experiment=items.find(t=>t.id===v.experimentId&&t.kind==="experiment"&&t.exp10&&!t.experimentId&&!t.deleted)
      if(!experiment||experiment.projectId!==projectId)throw Error("请在同一项目选择实验")
      if(v.batchId&&(v.kind==="experiment"||!items.some(t=>t.kind==="experiment"&&t.id===v.batchId&&t.experimentId===experiment.id&&!t.deleted&&t.projectId===projectId)))throw Error("请检查实验批次")
    }
    if(v.kind==="reference"&&items.some(t=>t.kind==="reference"&&!t.deleted&&t.projectId===projectId&&((v.pmid&&v.pmid===t.pmid)||(v.doi&&t.doi?.toLowerCase()===v.doi.toLowerCase()))))throw Error("项目内已有该文献，请直接引用")
    return [
      {
        ...makeItem(
          v.kind,
          v.title,
          v.kind === "project" ? undefined : projectId,
        ),
        ...v,
        ...(v.kind === "experiment" ? {...sequence10(items,projectId,v.experimentId),date:v.date||dateKey()} : {}),
      },
    ];
  }
  const x = items.find((t) => t.id === v.id && t.rev === v.rev && !t.deleted);
  if (!x || (projectId && x.projectId !== projectId))
    throw Error("记录已变化或超出范围，请重新选择");
  if (name === "asset_profile" && x.files?.some((f) => f.hash === v.hash))
    return [x];
  if (
    name === "calendar_reschedule" &&
    ["event", "task", "meeting"].includes(x.kind) &&
    !x.plan
  )
    return [movePlan({...x,date:x.date||v.date,...(v.endTime?{time:v.time,endTime:v.endTime}:{})},v.date,v.time||"",items)];
  if (name === "task_complete" && x.kind === "task" && !x.inactive)
    return prepareSave({ ...x, status: "done",stage8:"已完成",follow:undefined }, items);
  if (
    name === "record_append" &&
    v.body.trim() &&
    [
      "meeting",
      "note",
      "task",
      "question",
      "method",
      "paper",
      "reference",
    ].includes(x.kind)
  )
    return [{ ...x, body: [x.body, v.body].filter(Boolean).join("\n\n") }];
  throw Error("此操作需要在详细编辑器中核对");
}
export type Host = {
  items: Item[];
  history?: (id: string) => Promise<Item[]>;
  effect?: (change: Change) => void;
  project?: string;
  read: (h: string) => Promise<Uint8Array>;
  review: (rows: Item[], signal: AbortSignal) => Promise<void>;
};
export function localServer(h: Host) {
  const jobs = new Map<number | string, AbortController>();
  let ready = false;
  return async (request: any): Promise<any> => {
    const { method, id, params: p } = request;
    const err = (code: number, message: string) => ({
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code, message },
    });
    if (request.jsonrpc !== "2.0") return err(-32600, "Invalid Request");
    if (method === "notifications/cancelled") {
      jobs.get(p?.requestId)?.abort();
      return;
    }
    if (method === "notifications/initialized") {
      return;
    }
    const ctrl = new AbortController();
    if (jobs.has(id)) return err(-32600, "重复的请求编号");
    jobs.set(id, ctrl);
    try {
      const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
      if (method === "initialize") {
        ready = true;
        return ok({
          protocolVersion: "2025-03-26",
          capabilities: { tools: {}, resources: {} },
          serverInfo: { name: "ResearchOS", version: "1.1.0" },
        });
      }
      if (!ready) return err(-32002, "尚未初始化");
      const rows = h.items.filter(
        (t) =>
          !t.deleted &&
          (!h.project ||
            t.projectId === h.project ||
            (t.kind === "project" && t.id === h.project)),
      );
      if (method === "tools/list") return ok({ tools });
      if (method === "resources/list")
        return ok({
          resources: rows
            .slice(0, 100)
            .map((t) => ({ uri: "research://record/" + t.id, name: t.title })),
        });
      if (method === "resources/read") {
        const x = rows.find((t) => "research://record/" + t.id === p.uri);
        if (!x) throw Error("记录不可用");
        return ok({
          contents: [{ uri: p.uri, mimeType: "text/plain", text: x.body }],
        });
      }
      if (method !== "tools/call") return err(-32601, "方法不存在");
      check(p.name, p.arguments);
      if (Object.hasOwn(extra, p.name)) {
        const result = await extended(
          p,
          rows,
          h.items,
          h.project,
          h.read,
          h.history,
        );
        if (ctrl.signal.aborted) throw Error("已取消");
        if (result.rows?.length) await h.review(result.rows, ctrl.signal);
        if (result.show || result.open) {
          if (!h.effect) throw Error("此界面未连接导航");
          h.effect(result);
        }
        if (ctrl.signal.aborted) throw Error("已取消");
        return ok({
          content: [
            {
              type: "text",
              text: JSON.stringify(
                result.data ?? {
                  status: "prepared",
                  affected_ids: result.rows?.map((x) => x.id),
                },
              ),
            },
          ],
        });
      }
      const changes = plan(p.name, p.arguments, rows, h.project);
      let result: any;
      if (p.name === "search")
        result = changes.map((x) => ({
          id: x.id,
          title: x.title,
          rev: x.rev,
          kind: x.kind,
        }));
      else if (p.name === "asset_profile") {
        const f = changes[0].files!.find((f) => f.hash === p.arguments.hash)!;
        result = profile(await h.read(f.hash), f);
      } else {
        await h.review(changes, ctrl.signal);
        result = { status: "reviewed", affected_ids: changes.map((x) => x.id) };
      }
      if (ctrl.signal.aborted) throw Error("已取消");
      return ok({ content: [{ type: "text", text: JSON.stringify(result) }] });
    } catch (e) {
      return err(-32602, String(e));
    } finally {
      jobs.delete(id);
    }
  };
}
