import {makeItem, refOf, searchable, type Attachment, type Item} from "./model"
import {emptyPlan, inheritLab, MAX_BYTES, readSheet} from "./data/engine"
import {readOriginal11} from "./data/replay81"
import {readFile, storeFile} from "./bridge"
import {references} from "./tasks"
import {restricted} from "./evidence/record"

type FileRef = Attachment & {grant?:string; path?:string; relative?:string;mtime?:string}
export type Usage = {t:Item; f?:FileRef; id:string}
export function fileEntries(rows:Item[]): Usage[] {
  return rows.flatMap(t=>{
    // A linked original and a managed copy are separate uses even in the same record.
    const refs: FileRef[] = [...(t.sourceLocal?[t.sourceLocal]:[]), ...(t.files||[])]
    return (refs.length?refs:[undefined]).map((f,index)=>({t,f,id:t.id+"-"+index}))
  })
}
export function fileGroups(entries:Usage[]) {
  const map=new Map<string,Usage[]>()
  for(const entry of entries){
    const key=entry.f?.hash?"hash/"+entry.f.hash:"row/"+entry.id
    if(!map.has(key)) map.set(key,[])
    map.get(key)!.push(entry)
  }
  // Keep original IDs, project assignments, versions and separate sampling contexts.
  return [...map.values()]
}
export function fileReferences(items:Item[]){
  const records=new Map(items.filter(t=>!t.deleted&&!t.archived).map(t=>[t.id,t]))
  const index=new Map<string,Set<Item>>()
  for(const t of records.values()) {
    const ids=new Set([...references(t),t.projectId,t.analysisId,t.lab?.dataset?.id,
      t.run?.dataset?.id,...(t.shared10||[]),...(t.evidence||[]).map((e:{id:string})=>e.id)])
    for(const id of ids){
      const other=records.get(id)
      if(!other||t.id===id)continue
      if(!index.has(t.id))index.set(t.id,new Set())
      index.get(t.id)!.add(other)
      if(other.kind!=="project"){
        if(!index.has(id))index.set(id,new Set())
        index.get(id)!.add(t)
      }
    }
  }
  return index
}
export function matchesUsage({t,f}:Usage,term:string,refs?:Set<Item>){
  if(!term.trim())return true
  const provenance=(r:Item)=>[r.title,r.number10,...(r.tags||[]),r.sourceLabel,r.trace?.origin,r.trace?.job,r.trace?.actor,r.trace?.notes]
  const haystack=[searchable(t),f?.name,f?.path,f?.relative,f?.hash,...provenance(t),
    ...(t.alternate10||[]),...Array.from(refs||[]).flatMap(provenance)]
  return haystack.join(" ").toLowerCase().includes(term.trim().toLowerCase())
}
export const isTableFile=(f?:FileRef)=>!!f&&/\.(csv|tsv)$/i.test(f.name)
export function tableIssue(t:Item,f:FileRef){
  if(!isTableFile(f))return "仅支持 CSV 或 TSV"
  if(f.size>MAX_BYTES)return "表格超过 2 MiB，请先分表"
  if(!f.hash||f.path&&(!f.grant||t.missing10))return "请先重新关联原件"
  return ""
}
export function tableQuestion(f:FileRef,t?:Item) {
  const question="请只读核对当前记录中这份表格的字段、缺失值和独立单位，说明可做哪些分析。"
  // Only disambiguate by digest when the bound record contains another table.
  const unique=t&&!fileEntries([t]).some(v=>isTableFile(v.f)&&v.f?.hash!==f.hash)
  return unique?question:question+"仅使用 SHA-256 为 "+f.hash+" 的文件。"
}
export async function analysisFromFile(t:Item,f:FileRef,all:Item[]){
  const issue=tableIssue(t,f)
  if(issue)throw Error(issue)
  const bytes=f.grant?await readOriginal11(t,f,readFile):await readFile(f.hash)
  readSheet(bytes,f.name)
  // DataLab reopens managed attachments by digest. Pin the verified bytes only on explicit request.
  const source=f.grant?await storeFile(new File([new Uint8Array(bytes)],f.name)):
    {hash:f.hash,name:f.name,size:f.size}
  if(source.hash!==f.hash)throw Error("原件内容已变化，请先完整验算")
  const prior=t.run?.source?.hash===f.hash?t.run:t.lab?.source?.hash===f.hash?t.lab:undefined
  const settings=prior?.plan?inheritLab(prior):{plan:structuredClone(emptyPlan),expected:"",layer:"来源待核对"}
  const analysis=makeItem("analysis",f.name.slice(0,100)+" · 分析",t.projectId)
  return {
    ...analysis,origin:refOf(t),experimentId:t.experimentId,batchId:t.batchId,
    files:[source],restricted:restricted(t,all),
    lab:{...settings,source,dataset:refOf(t)},
  }
}
