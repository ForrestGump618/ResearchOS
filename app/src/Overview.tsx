import {Item,dateKey} from "./model"
import {Actions} from "./types"
import {overview,runNumber,resultLabel,why} from "./results"
import {IconBtn,Glyph} from "./ui"
import {ChevronDown,CalendarDays,Tags,ArrowUpRight,Plus,Orbit, PencilLine,Lightbulb,LibraryBig,Database,ChartSpline,ChartGantt,FilePenLine,Files,MessageCircle,ChevronRight,ArrowRight} from "lucide-react"

export function Overview({a,p,rows,choose}:{a:Actions,p:Item,rows:Item[],choose:(s:string)=>void}){
 const {datasets,refs,latest,gaps,done,planned}=overview(rows),s=latest?.run.summary
 const parts=[
  ["假设","question","讨论",Lightbulb],["文献","reference","文献",LibraryBig],
  ["数据集","dataset","数据集",Database],["方案","analysis","数据集",Files],
  ["结果","run","数据集",ChartSpline],["论文","paper","论文",FilePenLine]
 ] as const
 const pending=planned.filter(t=>t.status!=="done").sort((a,b)=>(a.dueOn||a.date||"9999").localeCompare(b.dueOn||b.date||"9999"))
 const hypotheses=rows.filter(r=>r.tags?.includes("研究假设")||r.kind==="question")
 const hypothesis=()=>a.create("note",{projectId:p.id,tags:["研究假设"]})
 const review=refs.filter(t=>!t.screening||t.screening==="待定").length
 const meetings=rows.filter(x=>x.kind==="meeting")
 const experiments=pending.filter(t=>(t.kind==="experiment"||t.activity==="实验")&&(t.status==="doing"||!!t.startedAt||!!t.date&&t.date<=dateKey()))
 const upcoming=rows.filter(t=>t.kind==="event"&&t.status!=="done"&&t.date&&t.date>=dateKey()).sort((a,b)=>((a.date||"")+(a.time||"")).localeCompare((b.date||"")+(b.time||"")))
 const notes=rows.filter(t=>["note","method","paper","idea","dataset"].includes(t.kind)&&!hypotheses.includes(t)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
 const unit=latest?.run?.headers?.[latest.run.plan?.id]||""
 const unitLabel=/^(patient|patient_id|患者|患者编号)$/i.test(unit)?"患者":/^(sample|sample_id|样本)$/i.test(unit)?"样本":"独立单位"
 const blocked=s?.comparison?.blocked
 const tagged=(x:Item,n=2)=>(x.tags||[]).filter((t:string)=>t!=="研究假设").slice(0,n).map((t:string)=><span className="chip7" key={t}>{t}</span>)
 const recent=(list:Item[],date=false)=>list.slice(0,4).map(x=><button className="list7 bar7" key={x.id} onClick={()=>a.open(x)}><span className="kind7" data-kind={x.kind}>{date?<CalendarDays size={16}/>:<Glyph kind={x.kind}/>}</span><span className="grow">{x.title}</span>{!date&&tagged(x)}<time>{date?[x.date?.slice(5),x.time].join(" "):new Date(x.updatedAt).toLocaleDateString("zh-CN",{month:"short",day:"numeric"})}</time></button>)
 return <div className="glass scroll grow overview7">
  <div className="bar7"><h2>{p.title}</h2>{tagged(p,3)}<IconBtn title="编辑课题" onClick={()=>a.edit(p)}><PencilLine/></IconBtn><span className="spacer"/><button className="btn primary" onClick={()=>a.agent?.("梳理课题进展，列出有来源的结果和下一步需要补齐的证据。",p)}><Orbit/>课题简报</button></div>
  {p.body&&<div className="lead7" title={p.body}>{p.body}</div>}
  <div className="cols7"><section>
   {!!experiments.length&&<><div className="heading7 bar7"><h3 className="grow">进行中的实验</h3><IconBtn title="查看看板" onClick={()=>choose("看板")}><ArrowUpRight/></IconBtn></div>{recent(experiments)}</>}
   {!!notes.length&&<><div className="heading7 bar7"><h3>最近更新</h3></div>{recent(notes)}</>}
   
   {latest?<><div className="bar7 heading7"><h3>最新结果</h3><span className="chip7" title={latest.title}>运行 {runNumber(latest,rows)}</span><span className="spacer"/><IconBtn title="查看结果" onClick={()=>a.open(latest)}><ArrowUpRight/></IconBtn></div>
   <div className="result7">
    <div className="bar7"><button className="resultTitle7" onClick={()=>a.open(latest)}><ChartSpline size={18}/>{latest.title.replace(/\s*·\s*(?:本机复算|描述统计|再次描述|事后调整)\s*\d+$/,"")}</button>
    <details className="method7"><summary title={resultLabel(latest)} className={"chip7 "+(blocked?"warn7":"ok7")}>{blocked?"仅描述统计":s.comparison?.result?"已比较":"描述统计"}<ChevronDown size={13}/></summary>
    <p>{resultLabel(latest)}<br/>{why(latest)}</p></details></div>
    <div className="flow7"><div className="barStats7"><span>纳入 <b>{s.used}</b><em> / {s.total}</em></span>
    {s.total>s.used&&<span>未纳入 <b>{s.total-s.used}</b></span>}{s.units!=null&&<span>{unitLabel} <b>{s.units}</b></span>}</div>
    <div className="meter7" role="meter" aria-label="纳入行数" aria-valuemin={0} aria-valuenow={s.used} aria-valuemax={s.total}><i style={{transform:"scaleX("+s.used/Math.max(s.total,1)+")"}}/></div></div>
   </div></>:<button className="start7" onClick={()=>choose("数据集")}><Database/>{datasets.length?"查看数据集":"导入队列"}<ArrowRight/></button>}
   {(!!review||gaps.length>0)&&<div className="bar7 review7">
    {!!review&&<button className="chip7" onClick={()=>choose("文献")}><LibraryBig size={15}/>待筛选 {review}<ChevronRight size={13}/></button>}
    {gaps.length>0&&<details><summary className="chip7 warn7">证据缺口 {gaps.length}<ChevronDown size={13}/></summary>{gaps.map(t=><p key={String(t)}>{t}</p>)}</details>}
   </div>}
   {!!hypotheses.length&&<div className="bar7 heading7"><h3 className="grow">待验证</h3><IconBtn title="记录假设" onClick={hypothesis}><Plus/></IconBtn></div>}
   {hypotheses.map(x=><button className="list7 bar7" key={x.id} onClick={()=>a.open(x)}><Lightbulb size={17}/><span className="grow">{x.title}</span>{tagged(x)}</button>)}
  </section><section>
   <div className="bar7 heading7"><h3>待办</h3><span key={done} className="digit7">{pending.length}</span><span className="spacer"/><IconBtn title="查看甘特图" onClick={()=>choose("甘特图")}><ChartGantt/></IconBtn><IconBtn title="新建任务" onClick={()=>a.create("task",{projectId:p.id})}><Plus/></IconBtn></div>
   {done>0&&<div className="meter7 sage" title={"完成 "+done+" / "+planned.length}><i style={{transform:"scaleX("+done/Math.max(1,planned.length)+")"}}/></div>}
   
   {pending.slice(0,10).map(x=><div className="bar7 list7" key={x.id}><button className="round7" aria-label={"完成 "+x.title} onClick={()=>a.save([{...x,status:"done"}]).catch(a.error)}/><button className="grow" onClick={()=>a.open(x)}>{x.title}</button><time className={(x.dueOn||x.date)===dateKey()?"due7":""}>{(x.dueOn||x.date)===dateKey()?"今天":(x.dueOn||x.date)?.slice(5)}</time></div>)}
   {!!upcoming.length&&<><div className="bar7 heading7"><h3>日程</h3></div>{recent(upcoming,true)}</>}
   {!!meetings.length&&<div className="bar7 heading7"><h3 className="grow">讨论</h3><IconBtn title="新建讨论" onClick={()=>a.create("meeting",{projectId:p.id})}><Plus/></IconBtn></div>}
   {meetings.slice(0,4).map(x=><button className="list7 bar7" key={x.id} onClick={()=>a.open(x)}><MessageCircle size={16}/>{x.title}</button>)}
   <details className="index7"><summary><Tags size={17}/>项目资源<ChevronDown size={15}/></summary>
  <div className="steps7">{parts.map(([t,k,v,Icon])=>{
   const count=k==="question"?hypotheses.length:rows.filter(x=>x.kind===k).length
   return <button key={k} onClick={()=>k==="question"?hypotheses[0]?a.open(hypotheses[0]):hypothesis():choose(v)}><span><Icon size={17}/>{t}</span><strong key={count}>{count}</strong></button>
  })}</div>
   </details>
  </section></div></div>
}
