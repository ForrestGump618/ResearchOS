import { statusLabel } from "./studio/project";
import {useState,useRef,useMemo,useEffect,PointerEvent} from "react"
import {ArrowDown,ArrowUp,SlidersHorizontal,Copy,Tag,X,Check,Table2,Database,ChartSpline,FileText,BookOpen,FolderOpen,FileChartColumn,MessageSquare} from "lucide-react"
import {Item,labels} from "./model"
import {Actions} from "./types"
import {Pop} from "./ui"
import {toast} from "sonner"
import {runNumber,openResearchResult} from "./results"

const icons:Record<string,typeof FileText>={dataset:Database,analysis:ChartSpline,run:FileChartColumn,meeting:MessageSquare,reference:BookOpen,sourcefile:FolderOpen}
export function compactStatus(x: Item) {
  if (x.kind === "external" && x.trace)
    return [x.trace.origin, statusLabel(x.trace.status), x.trace.replay, x.trace.review].filter(Boolean).join(" · ");
  const r = x.run;
  if (r) {
    const input = r.dataset?.rev ? "输入 v" + r.dataset.rev :
      r.source?.hash ? "输入 " + r.source.hash.slice(0, 8) : "输入版本待核对";
    const comparison = r.summary?.comparison;
    return [input, "已冻结", comparison?.blocked ? "推断暂停" :
      comparison?.result ? "已比较" : "仅描述",
      r.equal === false ? "复算有差异" : r.equal === true ? "复算一致" : ""].filter(Boolean).join(" · ");
  }
  if (x.querySnapshot) return (x.origin?.rev ? "输入 v" + x.origin.rev : "输入版本待核对") + " · 已保存查询";
  return [labels[x.kind] || x.kind, x.rev ? "v" + x.rev : "", recordState(x)].filter(Boolean).join(" · ");
}
export function recordState(x:Item) {
 if(x.kind==="external")return statusLabel(x.trace?.status) || "状态待核对"
 if(x.run)return x.run.equal===false?"复算有差异":x.run.summary?.comparison?.blocked?"仅描述统计":x.run.equal?"复算一致":"已冻结"
 if(x.kind==="reference")return x.screening||"待筛选"
 if(x.querySnapshot)return "已保存查询"
 if(x.kind==="dataset")return x.files?.length?"已入库":x.url?"已关联":"待关联"
 if(x.kind==="analysis")return x.lab?.plan?"已配置":"待配置"
 if(x.kind==="paper")return x.status==="done"?"已完成":"草稿"
 return x.status==="done"?"已完成":x.files?.length?"已入库":"已记录"
}
function structure(x:Item){
 if(x.kind==="external" && x.trace)return [x.trace.origin, x.trace.review].filter(Boolean).join(" · ")
 const data=x.run?.summary, fields=x.run?.headers?.length
 if(data)return (data.used??0)+"/"+data.total+" 行"+(fields?" · "+fields+" 列":"")
 if(x.lab?.plan)return x.lab.plan.design==="independent"?"独立组":x.lab.plan.design==="paired"?"配对":"描述统计"
 const file=x.files?.[0]
 if(!file)return x.url?"外部链接":"—"
 return (file.name.split(".").pop()||"").toUpperCase()+" · "+(file.size<1024?file.size+" B":file.size<1048576?Math.ceil(file.size/1024)+" KB":(file.size/1048576).toFixed(1)+" MB")
}
const stamp=new Intl.DateTimeFormat("zh-CN",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})
export function ResourceTable({a,rows,local}:{a:Actions;rows:Item[];local:boolean}){
 const [order,sort]=useState({index:4,dir:-1}),[filters,set]=useState<Record<number,string>>({}),[selected,pick]=useState<string[]>([]),[limit,more]=useState(150),[tag,type]=useState(""),[busy,lock]=useState(false)
 const key="research.table7."+(local?"data":"assets")
 const [sizes,resize]=useState<number[]>(()=>{try{const x=JSON.parse(localStorage.getItem(key)||"null");if(Array.isArray(x)&&x.length===5&&x.every(n=>Number.isFinite(n)&&n>=85&&n<=680))return x}catch{}return [230,115,170,138,150]})
 const grid=useRef<HTMLDivElement>(null),drag=useRef<{x:number,i:number,size:number}|undefined>(undefined)
 const columns=["名称","类型",local?"结构与处理":"所属项目",local?"处理状态":"状态","更新时间"]
 const entries=useMemo(()=>{
   const names=new Map(a.projects.map(p=>[p.id,p.title]))
   return rows.map(x=>({x,values:[x.title,labels[x.kind]||x.kind,local?structure(x):names.get(x.projectId||"")||"独立资产",recordState(x),x.updatedAt]}))
 },[rows,a.projects,local])
 const shown=useMemo(()=>entries.filter(e=>Object.entries(filters).every(([k,v])=>!v||e.values[+k]===v)).sort((a,b)=>order.dir*a.values[order.index].localeCompare(b.values[order.index],"zh-CN",{numeric:true})),[entries,filters,order])
 const chosen=new Set(selected), batch=shown.filter(t=>chosen.has(t.x.id)),all=!!shown.length&&batch.length===shown.length
 const writable=batch.filter(({x})=>!x.run&&!x.locked8&&!x.restricted&&!x.frozen&&!a.projects.find(p=>p.id===x.projectId)?.restricted)
 useEffect(()=>{grid.current?.scrollTo({top:0});more(150)},[order,filters])
 function change(i:number,n:number){
   const next=sizes.slice()
   next[i]=Math.max(i===0?170:90,Math.min(n,680))
   resize(next)
 }
 function stop(){drag.current=undefined;try{localStorage.setItem(key,JSON.stringify(sizes))}catch{}}
 async function apply(){
   if(!tag.trim()||busy||!writable.length||writable.length>100)return
   lock(true)
   try{await a.save(writable.map(({x})=>({...x,tags:Array.from(new Set([...(x.tags||[]),tag.trim()]))})),"已添加标签");pick([]);type("")}catch(e){a.error(e)}finally{lock(false)}
 }
 const sorted=(i:number)=>order.index!==i?"none":order.dir===1?"ascending":"descending"
 const active=Object.values(filters).some(Boolean)
 return <div className="resource7 column grow">
 <div className="tableMeta7 row">
 <span>{shown.length} 项</span>
 <Pop title="筛选资源" cls={"btn "+(active?"filtered7":"")} button={<><SlidersHorizontal/>筛选</>}>{end=><div className="facet7 scroll">{(local?[1,3]:[1,2,3]).map(i=><section key={i}><b>{columns[i]}</b>{Array.from(new Set(entries.map(e=>e.values[i]))).map(v=><button key={v} aria-pressed={filters[i]===v} onClick={()=>{set({...filters,[i]:filters[i]===v?"":v});pick([]);end()}}>{v}{filters[i]===v&&<Check/>}</button>)}</section>)}</div>}</Pop>
 {active&&<button className="btn" onClick={()=>{set({});pick([])}}>重置<X/></button>}
 {!!batch.length&&<><span className="spacer"/><b>已选 {batch.length}</b>
 <button className="btn" aria-label="复制所选" onClick={()=>navigator.clipboard.writeText([columns,...batch.map(e=>e.values)].map(row=>row.map(v=>v.replace(/[\r\n\t]/g," ")).join("\t")).join("\n")).then(()=>toast.success("已复制")).catch(a.error)}><Copy/>复制</button>
 {!!writable.length&&<Pop title="批量标签" button={<><Tag/>标签</>}>{end=><div className="tagBatch7"><input value={tag} maxLength={40} placeholder="标签名称" onChange={e=>type(e.target.value)}/><button className="btn primary" disabled={!tag.trim()||busy||writable.length>100} onClick={()=>{void apply();end()}}>{writable.length>100?"最多 100 项":"添加至 "+writable.length+" 项"}</button></div>}</Pop>}
 <button className="icon" aria-label="取消选择" onClick={()=>pick([])}><X/></button></>}
 </div>
 <div className="grid7 grow scroll" ref={grid} role="table" aria-label={local?"课题数据集":"跨项目资产"} style={Object.fromEntries(sizes.map((n,i)=>["--c"+i,n+"px"]))}>
 <div className="gridRow7 gridHead7" role="row">
 <div role="columnheader"><input aria-label="全选当前结果" type="checkbox" checked={all} ref={n=>{if(n)n.indeterminate=!!batch.length&&!all}} onChange={()=>pick(all?[]:shown.map(t=>t.x.id))}/></div>
 {columns.map((label,i)=><div role="columnheader" aria-sort={sorted(i)} key={label}><button aria-label={"按"+label+"排序"} onClick={()=>sort({index:i,dir:order.index===i?-order.dir:1})}>{label}{order.index===i&&(order.dir===1?<ArrowUp/>:<ArrowDown/>)}</button>
 <span role="separator" aria-orientation="vertical" tabIndex={0} aria-label={"调整"+label+"列宽"} aria-valuemin={i?90:170} aria-valuemax={680} aria-valuenow={sizes[i]}
 onKeyDown={e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();change(i,sizes[i]+(e.key==="ArrowLeft"?-12:12))}}} onBlur={stop}
 onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={i,size:sizes[i],x:e.clientX}}}
 onPointerMove={(e:PointerEvent)=>{const d=drag.current;if(d&&d.i===i)change(i,Math.round(d.size+e.clientX-d.x))}} onPointerUp={stop} onPointerCancel={stop}/></div>)}
 </div>
 {shown.slice(0,limit).map(({x,values:v})=>{
  const Icon=icons[x.kind]||FileText
  const sub=x.run?(/(?:描述统计|组间比较|本机复算|再次描述|事后调整)\s+\d+$/.test(x.title)?"":"运行 "+runNumber(x,rows)):x.kind==="reference"?[x.journal,x.year].filter(Boolean).join(" · "):x.files?.[0]?.name!==x.title?x.files?.[0]?.name:""
  const summary = compactStatus(x)
  return <div className={"gridRow7 dataRow7 "+(chosen.has(x.id)?"picked7":"")} role="row" key={x.id} onClick={()=>openResearchResult(x,a.open)}>
   <div role="cell" onClick={e=>e.stopPropagation()}><input type="checkbox" aria-label={"选择 "+x.title} checked={chosen.has(x.id)} onChange={()=>pick(chosen.has(x.id)?selected.filter(id=>id!==x.id):selected.concat(x.id))}/></div>
   <div role="cell"><button className="recordLine resourceName7" aria-label={x.title} aria-describedby={"state-"+x.id} title={x.title + " · " + summary}><Icon data-kind={x.kind}/><span>{x.title}{sub&&<small className="resourceSubtitle">{sub}</small>}<small id={"state-"+x.id} className="compactResourceStatus">{summary}</small></span></button></div>
   <div role="cell">{v[1]}</div><div role="cell" title={v[2]}>{v[2]}</div>
   <div role="cell" title={x.run?.summary?.comparison?.blocked||v[3]}><i className={"stateDot7 "+(/待|仅描述|差异/.test(v[3])?"amber7":"")}/>{v[3]}</div>
   <div role="cell"><time title={new Date(v[4]).toLocaleString("zh-CN")}>{stamp.format(new Date(v[4]))}</time></div>
  </div>
 })}
 {shown.length>limit&&<button className="btn" onClick={()=>more(limit+150)}>继续显示</button>}
 {!shown.length&&<div className="dayEmpty"><Table2/>{active?"无匹配项":local?"暂无数据集":"暂无资产"}</div>}
 </div></div>
}
