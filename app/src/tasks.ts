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
  x.kind === "experiment" && !x.exp10 ? { ...x, kind: "task", activity: "实验" } : x;
export const taskState = (t: Item, old?: Item): Item => {
  const x = normalize(t);
  if (x.kind !== "task") return x;
  const now = new Date().toISOString();
  const y = { ...x };
  if (x.status !== old?.status) {
    if (x.status === "doing" && !x.startedAt) y.startedAt = now;
    if (x.status === "done") {y.completedAt = now;if(x.waitingSince)y.follow=undefined;}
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
      x.experimentId, x.batchId, ...(x.links10 || []),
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
  if (x.follow && (!x.cadence10 || x.status==="waiting")) {
    const at = nextContact(x);
    if(Number.isFinite(at))events.push({text:"跟进 · "+(x.waitingFor||x.nextStep||x.follow),at});
  }
  for (const c of checks(x))
    if (!c.done && (c.alarm || c.due))
      events.push({
        text: "准备 · " + c.text,
        at: Date.parse(c.alarm || c.due + "T09:00"),
      });
  return events;
}

export function nextContact(x:Item, now=Date.now()){
 const start=Date.parse(x.follow+"T"+(x.contactTime||"09:00"));
 if(!Number.isFinite(start))return start;
 if(!x.cadence10){
  const d=new Date(start);if(x.weekdays10)while([0,6].includes(d.getDay()))d.setDate(d.getDate()+1);
  return +d
 }
 const t=new Date(start), current=new Date(now);
 const each=Math.max(1,Math.floor(Number(x.cadence10)||1));
 // Anchor to the first contact in local calendar days, including DST transitions.
 const local=(d:Date)=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());
 const days=Math.max(0,Math.floor((local(current)-local(t))/86400000/each)*each);
 t.setDate(t.getDate()+days);
 if(x.weekdays10)while(t.getDay()===0||t.getDay()===6)t.setDate(t.getDate()+1);
 return +t;
}
