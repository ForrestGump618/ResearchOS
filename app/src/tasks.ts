import { Item, makeItem, refOf } from "./model";
export type CheckItem = {
  id: string;
  text: string;
  done?: boolean;
  owner?: string;
  due?: string;
  alarm?: string;
  asset?: string;
  note?: string;
};
export const checks = (t: Item): CheckItem[] => t.checklist || [];
export const progressOf = (t: Item) =>
  checks(t).length
    ? "准备 " +
      checks(t).filter((c) => c.done).length +
      " / " +
      checks(t).length
    : "";
export const normalize = (x: Item): Item =>
  x.kind === "experiment" ? { ...x, kind: "task", activity: "实验" } : x;
export const taskState = (t: Item, old?: Item): Item => {
  const x = normalize(t);
  if (x.kind !== "task") return x;
  const now = new Date().toISOString();
  const y = { ...x };
  if (x.status !== old?.status) {
    if (x.status === "doing" && !x.startedAt) y.startedAt = now;
    if (x.status === "done") y.completedAt = now;
    else delete y.completedAt;
  }
  if (x.dueOn && x.date && x.dueOn < x.date)
    throw Error("请核对截止日和开始日");
  if (x.checklist) y.checklist = checks(x).filter((c) => c.text.trim());
  if (x.waitingFor && !x.waitingFor.trim()) delete y.waitingFor;
  return y;
};
export const child = (x: Item, title: string, output = false): Item => ({
  ...makeItem(output ? "note" : "task", title.trim(), x.projectId),
  origin: refOf(x),
  [output ? "artifactOf" : "parentId"]: x.id,
});
export const references = (x: Item) =>
  new Set(
    [
      x.origin?.id,
      x.methodId,
      x.parentId,x.discussionId,...(x.sourceRefs||[]).map((r:any)=>r.id),
      x.artifactOf,
      ...checks(x).map((c) => c.asset),
      ...Array.from(
        x.body.matchAll(/\]\(#ros-([a-zA-Z0-9_-]+)\)/g),
        (m) => m[1],
      ),
    ].filter(Boolean),
  );
export function related(x: Item, all: Item[]) {
  const direct = references(x);
  return all.filter(
    (t) => t.id !== x.id && (direct.has(t.id) || references(t).has(x.id)),
  );
}
export function pendingNotices(x: Item) {
  if (x.status === "done" || x.inactive || x.deleted) return [];
  const events: { text: string; at: number }[] = [];
  if (x.date && x.time && x.lead != null)
    events.push({
      text: x.date + " " + x.time,
      at: Date.parse(x.date + "T" + x.time) - x.lead * 60000,
    });
  if (x.dueOn)
    events.push({ text: "今日截止", at: Date.parse(x.dueOn + "T09:00") });
  if (x.remindAt) events.push({ text: "提醒", at: Date.parse(x.remindAt) });
  if (x.follow)
    events.push({
      text: "跟进 · " + (x.waitingFor || x.nextStep || x.follow),
      at: Date.parse(x.follow + "T09:00"),
    });
  for (const c of checks(x))
    if (!c.done && (c.alarm || c.due))
      events.push({
        text: "准备 · " + c.text,
        at: Date.parse(c.alarm || c.due + "T09:00"),
      });
  return events;
}
