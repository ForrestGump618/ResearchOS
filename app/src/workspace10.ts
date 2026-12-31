import { dateKey, Item, makeItem, refOf, shift } from "./model";
import { liveRows, setPhase, phases } from "./studio";
import { nextContact, references } from "./tasks";

export type Section = {
  key: string;
  title: string;
  parent?: string;
  hidden?: boolean;
  color?: string;
  icon?: string;
};
export const baseSections: Section[] = [
  ["papers", "文献"],
  ["experiments", "实验"],
  ["files", "数据"],
  ["meetings", "会议与汇报"],
  ["writing", "写作"],
].map(([key, title]) => ({ key, title }));
export const personal10 = "@personal";
export const scoped = (items: Item[], pid?: string) =>
  liveRows(items).filter(
    (x) =>
      x.kind !== "project" &&
      (!pid ||
        (pid === personal10
          ? !x.projectId
          : x.projectId === pid || (x.shared10 || []).includes(pid))),
  );
export const owner10 = (pid?: string) =>
  pid && pid !== personal10 ? pid : undefined;
export const openTasks = (rows: Item[]) =>
  rows.filter(
    (x) =>
      ["task", "event", "meeting"].includes(x.kind) &&
      !x.inactive &&
      (x.kind !== "meeting" || x.date),
  );
export const group10 = (x: Item) =>
  x.status === "done" ? 2 : x.status === "waiting" ? 1 : 0;
export const day10 = (n: number) => dateKey(shift(new Date(), n));
export const dayAfter = (s: string, n: number, weekdays = false) => {
  const t = new Date((s || day10(0)) + "T12:00");
  t.setDate(t.getDate() + n);
  if (weekdays) while ([0, 6].includes(t.getDay())) t.setDate(t.getDate() + 1);
  return dateKey(t);
};
// Keep the original appointment intact. The contact date can move to Monday
// and repeats independently; use the same occurrence for sorting and display.
export function contactDay(x:Item, now=Date.now()) {
  if (!x.follow || x.status === "done") return;
  const at=nextContact(x,now);
  return Number.isFinite(at)?dateKey(new Date(at)):undefined;
}
export function taskSortKey(x:Item, now=Date.now()) {
  const day=x.status==="waiting" && contactDay(x,now);
  return day ? day+"T"+(x.contactTime || "09:00") : (x.date || x.dueOn || "z")+"T"+(x.time || "");
}
export function fallsIn(x: Item, range: string, start: string, end: string) {
  if (range === "全部") return true;
  const low = range === "自定义" ? start : day10(range === "明日" ? 1 : 0);
  const high = range === "近七天" ? day10(6) : range === "自定义" ? end : low;
  const follow=contactDay(x);
  const dates = [
    x.date,
    x.dueOn,
    follow,
    x.completedAt && dateKey(new Date(x.completedAt)),
  ].filter(Boolean);
  return (
    dates.some((d) => (!low || d >= low) && (!high || d <= high)) ||
    (range === "今日" &&
      x.status !== "done" &&
      [x.dueOn, follow, ...(x.status==="waiting" && follow ? [] : [x.date])].some((d) => d && d < low))
  );
}
export const progress10 = (x: Item, index: number): Item => ({
  ...x,
  ...setPhase(phases[[0, 2, 4][index]]),
  follow: index === 1 ? x.follow || day10(1) : undefined,
  waitingSince: index === 1 ? x.waitingSince || day10(0) : undefined,
});
export const defaultCodes={experiment:"EXP-",method:"MT",template:"TP",batch:"B-"}
export type CodeKind=keyof typeof defaultCodes
export function series(rows:Item[],pid?:string,parent?:string,category:CodeKind=parent?"batch":"experiment"){
  const rules=rows.find(x=>x.kind==="project"&&x.id===pid)?.numberRules||{}
  const base=(category==="batch"&&rules.byParent&&parent?rows.find(x=>x.id===parent)?.number10:undefined)
  const prefix=base?base+"-":rules[category]||defaultCodes[category]
  let max=0
  const used=new Set<string>()
  for(const t of rows) {
    if(t.projectId!==pid)continue
    const family:CodeKind|undefined=t.kind==="experiment"?(t.experimentId?"batch":"experiment"):t.kind==="method"?(t.template8?"template":"method"):undefined
    if(!family)continue
    const code=String(t.number10||"")
    if((t.experimentId||undefined)===(parent||undefined))used.add(code.toUpperCase())
    if(family!==category||(category==="batch"&&parent!==t.experimentId))continue
    const n=Number(t.serial10||code.match(/\d+$/)?.[0])
    if(Number.isSafeInteger(n)&&n>0&&n<1e9)max=Math.max(n,max)
  }
  let number10=""
  do{number10=prefix+String(++max).padStart(base?2:3,"0")}while(used.has(number10.toUpperCase()))
  return {number10,serial10:max}
}
export function sequence10(rows: Item[], pid?:string,parent?:string) {
  return {exp10:true,...series(rows,pid,parent)}
}
// Use the full snapshot, including the recycle bin. A batch may contain several new records.
export function allocateNumbers(changes:Item[],snapshot:Item[]){
  const all=[...snapshot]
  return changes.map(x=>{
    if(x.rev||x.deleted||!["experiment","method"].includes(x.kind))return x
    const codes=x.kind==="experiment"?sequence10(all,x.projectId,x.experimentId):series(all,x.projectId,undefined,x.template8?"template":"method")
    const next={...x,...codes}
    all.push(next)
    return next
  })
}
export function bindings(x: Item) {
  return {
    projectId: x.projectId,
    experimentId:
      x.kind === "experiment" ? x.experimentId || x.id : x.experimentId,
    batchId: x.kind === "experiment" && x.experimentId ? x.id : x.batchId,
    origin: refOf(x),
    ...(x.kind === "meeting" ? { discussionId: x.id } : {}),
  };
}
export const belongs = (row: Item, x: Item) =>
  row.id !== x.id &&
  (row.experimentId === x.id ||
    row.batchId === x.id ||
    references(row).has(x.id) ||
    references(x).has(row.id));
export function attached10(rows: Item[], x: Item) {
  const ids = new Set(
    rows
      .filter((t) => t.kind === "experiment" && t.experimentId === x.id)
      .map((t) => t.id),
  );
  const direct = rows.filter(
    (t) =>
      t.id !== x.experimentId &&
      (belongs(t, x) ||
        ids.has(t.batchId) ||
        t.links10?.some((k: string) => ids.has(k))),
  );
  const tasks = new Set(
    direct.filter((t) => t.kind === "task").map((t) => t.id),
  );
  return [
    ...direct,
    ...rows.filter((t) => tasks.has(t.artifactOf) && !direct.includes(t)),
  ];
}
export function link10(row: Item, target: Item): Item {
  if (row.id === target.id) return row;
  const scope = target.kind === "project" ? target.id : target.projectId;
  const shared10 = [
    ...new Set([
      ...(row.shared10 || []),
      ...(scope && scope !== row.projectId ? [scope] : []),
    ]),
  ];
  return {
    ...row,
    shared10,
    links10: [...new Set([...(row.links10 || []), target.id])],
  };
}
export const isData = (x: Item) =>
  !!x.querySnapshot || !!x.sourceLocal?.grant || ["sourcefile", "dataset", "analysis", "run"].includes(x.kind) ||
  !!x.files?.length;
export function linked10(
  rows: Item[],
  file: any,
  projectId?: string,
  target?: Item,
) {
  const old = rows.find(
    (t) =>
      t.kind === "sourcefile" &&
      t.sourceLocal?.hash === file.hash &&
      !t.deleted,
  );
  let row = old || {
    ...makeItem("sourcefile", file.name, projectId),
    sourceLocal: file,
  };
  if (old && projectId && old.projectId !== projectId)
    row = {
      ...old,
      shared10: [...new Set([...(old.shared10 || []), projectId])],
    };
  if (old && file.path !== old.sourceLocal.path)
    row = {
      ...row,
      alternate10: [...new Set([...(old.alternate10 || []), file.path])],
    };
  return target ? link10(row, target) : row;
}
export function removeSection(list: Section[], key: string) {
  return list
    .filter((x) => x.key !== key)
    .map((x) =>
      x.parent === key
        ? { ...x, parent: list.find((t) => t.key === key)?.parent }
        : x,
    );
}
export function descendants(list: Section[], key: string) {
  const found = new Set([key]);
  for (let i = 0; i < list.length; i++)
    for (const c of list) if (c.parent && found.has(c.parent)) found.add(c.key);
  return found;
}

export function recent10(ws?: string) {
  try {
    return JSON.parse(
      localStorage.getItem("recent10." + ws) || "[]",
    ) as string[];
  } catch {
    return [];
  }
}
export function opened10(x: Item, ws?: string) {
  try {
    localStorage.setItem(
      "recent10." + ws,
      JSON.stringify(
        [x.id, ...recent10(ws).filter((v) => v !== x.id)].slice(0, 80),
      ),
    );
  } catch {}
}
