export type Attachment = {
  hash: string;
  name: string;
  size: number;
  duplicate?: boolean;
};
export type Item = {
  id: string;
  kind: string;
  title: string;
  body: string;
  projectId?: string;
  rev: number;
  updatedAt: string;
  createdAt: string;
  date?: string;
  time?: string;
  endTime?: string;
  follow?: string;
  status?: "todo" | "doing" | "waiting" | "done";
  fixed?: boolean;
  deleted?: boolean;
  files?: Attachment[];
  [key: string]: any;
};
export function makeItem(kind: string, title = "", projectId?: string): Item {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    kind,
    title,
    body: "",
    rev: 0,
    updatedAt: now,
    createdAt: now,
    projectId,
    status: "todo",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}
export const labels: Record<string, string> = {
  event: "日程",
  task: "任务",
  note: "记录",
  experiment: "实验",
  project: "项目",
  meeting: "会议与汇报",
  idea:"随手记",sourcefile:"文件",
  delivery: "送测",
  dataset: "数据集",
  analysis: "分析",
  method: "方法",
  reference: "文献",
  paper: "论文",
  sample: "样本",
  question: "研究问题",
  run: "运行",
  snapshot: "冻结稿",
  external: "外部运行",
};
export const statuses = {
  todo: "待办",
  doing: "进行中",
  waiting: "等待",
  done: "已完成",
};
export const colors = [
  "#657d89",
  "#748879",
  "#887792",
  "#9b795f",
  "#986e7a",
  "#557f80",
  "#847f6d",
  "#62739a",
  "#9d7060",
  "#547a67",
  "#826887",
  "#606773",
  "#726c60",
  "#537384",
];
export const plannable = (x: Item) =>
  !x.inactive &&
  ["event", "task", "meeting", "experiment", "delivery", "analysis"].includes(
    x.kind,
  );
export const labKind = (x: Item) =>
  ["dataset", "analysis", "run"].includes(x.kind);
export const frozen = (x: Item) => !!x.locked8||["run", "snapshot"].includes(x.kind);
export const byUpdated = (a: Item, b: Item) =>
  b.updatedAt.localeCompare(a.updatedAt);
export const display = (x: Item) => x.title || labels[x.kind] || "记录";
export const dateKey = (d: Date = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const parseDay = (str: string) => new Date(str + "T12:00:00");
export const shift = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
export const weekStart = (d: Date) => shift(d, -((d.getDay() + 6) % 7));
export const timeText = (x: Item) =>
  [x.time, x.endTime].filter(Boolean).join("–");
export const refOf = (x: Item) => ({
  id: x.id,
  rev: x.rev,
  kind: x.kind,
  title: x.run?.summary?.comparison?.blocked ? x.title+" · 仅描述统计，组间比较未执行" : x.title,
});
export function actionFor(x: Item, line: string, items: Item[]) {
  const quote = line.trim();
  const prev = items.find(
    (a) => a.origin?.id === x.id && a.quote === quote && a.kind === "task",
  );
  return (
    prev || {
      ...makeItem("task", quote.slice(0, 100), x.projectId),
      origin: refOf(x),
      quote,
    }
  );
}
export function searchable(x: Item) {
  return [
    x.title,
    x.body,
    ...(x.tags||[]).map((s:string)=>"#"+s),x.sourceLabel,x.sourceLocal?.name,
    x.date,
    x.doi,
    x.pmid,
    x.location,
    x.identifier,
    x.activity,
    x.waitingFor,x.number10,x.design10,x.results10,x.goals10,x.writingType,x.writingStage,
    ...(x.contacts10||[]).map((v:any)=>v.text),
    x.outcome,
    x.nextStep,
    ...(x.checklist || []).map((c: any) => c.text),
    x.jobId,
    x.stage,
    labels[x.kind],
    statuses[x.status || "todo"],
    ...(x.files?.map((f) => f.name) ?? []),
  ]
    .filter(Boolean)
    .join(" ");
}
export type TimeRange = { start: number; end: number };
export function timeRange(time: string, endTime?: string): TimeRange {
  const minute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const start = minute(time);
  // Match the day view's default duration for a start without an explicit end.
  return { start, end: endTime ? minute(endTime) : Math.min(start + 45, 1440) };
}
export const overlaps = (a: TimeRange, b: TimeRange) => a.start < b.end && b.start < a.end;
export function calendarBookings(rows: Item[]) {
  const timed = rows.filter(x => x.time && !x.deleted && !x.archived && !x.inactive &&
    !x.exp10 && x.status !== "waiting" && x.status !== "done" && x.kind !== "delivery");
  // A task and its event at the same time represent one appointment.
  const projection = (id: string, x: Item) => [id, x.date, x.time].join("/");
  const children = new Set(timed.filter(x => x.kind === "event" && x.parentId)
    .map(x => projection(x.parentId, x)));
  return timed.filter(x => x.kind !== "task" || !children.has(projection(x.id, x)))
    .map(item => ({item, ...timeRange(item.time!, item.endTime)}))
    .filter(range => range.end > range.start)
    .sort((a,b) => (a.item.date || "").localeCompare(b.item.date || "") || a.start - b.start);
}
export function occupied(rows: Item[]) {
  const ranges = calendarBookings(rows);
  let end = -1,
    total = 0,
    overlap = false;
  for (const { start: a, end: b } of ranges) {
    if (a < end) overlap = true;
    total += Math.max(0, b - Math.max(end, a));
    end = Math.max(b, end);
  }
  return { total, overlap };
}
