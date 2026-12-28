import type {Item} from "./model"
export function runNumber(t:Item, items:Item[]){
  if(t.run?.sequence)return t.run.sequence
  const num=t.title.match(/(?:描述统计|本机复算|再次描述|事后调整)\s+(\d+)$/)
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
export const why=(x:Item)=>[...(x.run?.summary?.stats||[]).map((g:any)=>g.group+" · n="+(g.n??g.rows)),x.run?.summary?.comparison?.blocked].filter(Boolean).join("　")
export const taskOnly=(x:Item)=>!x.inactive&&["task","experiment"].includes(x.kind)
export const asset=(x:Item)=>!["task","experiment","event","delivery","project","sample"].includes(x.kind)
export function overview(rows:Item[]){
 const datasets=rows.filter(x=>x.kind==="dataset"),refs=rows.filter(x=>x.kind==="reference"),runs=rows.filter(x=>x.kind==="run"&&x.run).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)), latest=runs[0]
 const gaps=[!refs.length&&"尚缺文献证据",!datasets.length&&"尚未关联队列",!runs.length&&"尚无冻结结果",latest?.run.summary.comparison?.blocked&&"组间比较待验证",runs.some(x=>!rows.some(y=>y.id===x.analysisId))&&"运行来源缺失"].filter(Boolean)
 const planned=rows.filter(taskOnly)
 return {datasets,refs,runs,latest,gaps,planned,done:planned.filter(t=>t.status==="done").length}
}
