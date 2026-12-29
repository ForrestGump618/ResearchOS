import type {Item} from "./model"
export function runNumber(t:Item, items:Item[]){
  if(t.run?.sequence)return t.run.sequence
  const num=t.title.match(/(?:描述统计|组间比较|本机复算|再次描述|事后调整)\s+(\d+)$/)
  if(num)return +num[1]
  return items.filter(r=>r.run&&r.analysisId===t.analysisId).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id)).findIndex(r=>r.id===t.id)+1
}
export function nextRun(id:string,items:Item[]){
 const runs=items.filter(r=>r.run&&r.analysisId===id)
 return 1+Math.max(runs.length,...runs.map(x=>Number(x.run.sequence||x.title.match(/ (\d+)$/)?.[1])||0))
}
export const resultLabel=(x:Item)=>{
 const s=x.run?.summary
 if(!s)return ""
 return s.comparison?.blocked?"仅描述统计，组间比较未执行":s.comparison?.result?"组间比较已完成":"描述统计"
}
export function why(x: Item) {
  const s = x.run?.summary;
  if (!s) return "";
  const groups = (s.stats || []).map((g: {group: string; n: number|null; rows: number}) =>
    g.group + (g.n == null ? " · " + g.rows + " 行" : " · n=" + g.n));
  return [
    groups.length && "描述统计 " + groups.join("，"),
    s.paired != null && "完整配对 " + s.paired + " 对",
    s.comparison?.blocked,
  ].filter(Boolean).join(" · ");
}

export function runInputWarning(x: Item, items: Item[]) {
  const input = x.run?.dataset;
  if (!input) return "";
  const current = items.find((t) => t.id === input.id && !t.deleted && t.projectId === x.projectId);
  if (!current) return "原数据记录已移除，保留冻结输入";
  if (current.rev !== input.rev) return "原数据现为 v" + current.rev + "，仍引用冻结版本";
  if (current.lab?.source?.hash && current.lab.source.hash !== x.run.source?.hash)
    return "原表指纹变化，待核对";
  return "";
}

export function runFacts(x: Item) {
  if (x.kind === "external" && x.trace) {
    const t = x.trace;
    return [t.origin, t.status, "输入 " + (t.inputs?.length ?? 0) + " 项",
      t.evidence, t.replay, t.review].filter(Boolean).join(" · ");
  }
  const r = x.run;
  if (!r?.summary) return "";
  return [resultLabel(x), why(x),
    r.dataset ? "输入 " + r.dataset.title + " v" + r.dataset.rev : r.source?.name,
    r.source?.hash && "指纹 " + r.source.hash.slice(0, 12),
    r.equal === true ? "本机复算一致" : r.equal === false ? "本机复算有差异" : "本次未复算",
  ].filter(Boolean).join(" · ");
}
export const isResearchResult = (x: Item) => x.kind === "run" || x.kind === "external" || !!x.querySnapshot;
export function openResearchResult(x: Item, open: (item: Item) => void) {
  if (!x.trace) return open(x);
  window.dispatchEvent(new CustomEvent("ros:studio", {
    detail: { mode: "history", pid: x.projectId, itemId: x.id },
  }));
}
export const taskOnly=(x:Item)=>!x.inactive&&["task","experiment"].includes(x.kind)
export const asset=(x:Item)=>!["task","experiment","event","delivery","project","sample"].includes(x.kind)
export function overview(rows:Item[]){
 const datasets=rows.filter(x=>x.kind==="dataset"),refs=rows.filter(x=>x.kind==="reference"),runs=rows.filter(x=>x.kind==="run"&&x.run).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)), latest=runs[0]
 const gaps=[latest?.run.summary.comparison?.blocked&&"组间比较未完成",runs.some(x=>!rows.some(y=>y.id===x.analysisId))&&"找不到原分析记录"].filter(Boolean)
 const planned=rows.filter(taskOnly)
 return {datasets,refs,runs,latest,gaps,planned,done:planned.filter(t=>t.status==="done").length}
}
