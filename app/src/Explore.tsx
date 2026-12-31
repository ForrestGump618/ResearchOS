import {Discover,categories} from "./Discover"
import {useEffect} from "react"
import {watchQuery} from "./agent/pulse"
import {BellPlus,ArrowUpRight,Check,NotebookPen,MessagesSquare,ListChecks} from "lucide-react"
import "./explore71.css"
import {Segments} from "./Segments"
import {useState,useRef} from "react"
import {Orbit,Link2,Search,ChevronLeft,ChevronRight,BookOpenCheck,Plus,Compass} from "lucide-react"
import {Item,makeItem,refOf} from "./model"
import {Actions} from "./types"
import {Select} from "./Select"
import {call} from "./bridge"
import {scope} from "./assistant/rules"
import {sameHit} from "./agent/pulse"
import {RadarToggle} from "./Radar"
import {toast} from "sonner"
export const sources7=["PubMed","AI4S","临床证据"]
export function pubmed(xml:string){
 if(!xml)return []
 const doc=new DOMParser().parseFromString(xml,"application/xml")
 if(doc.querySelector("parsererror"))throw Error("文献格式异常，请重试")
 return [...doc.querySelectorAll("PubmedArticle,PubmedBookArticle")].map(e=>{
  const get=(k:string)=>e.querySelector(k)?.textContent?.trim()||""
  const pmid=get("MedlineCitation > PMID, BookDocument > PMID")||get("PMID")
  return {title:get("ArticleTitle")||get("BookTitle"),pmid,doi:get('PubmedData > ArticleIdList > ArticleId[IdType="doi"],PubmedBookData > ArticleIdList > ArticleId[IdType="doi"]')||get('Article > ELocationID[EIdType="doi"]'),year:get("PubDate Year")||get("ArticleDate Year")||get("PubDate MedlineDate").slice(0,4),journal:get("Journal Title"),url:"https://pubmed.ncbi.nlm.nih.gov/"+pmid+"/",authors:[...e.querySelectorAll("AuthorList Author")].map(n=>[n.querySelector("LastName")?.textContent||n.querySelector("CollectiveName")?.textContent,n.querySelector("Initials")?.textContent].filter(Boolean).join(" ")).join(", "),abstract:[...e.querySelectorAll("Abstract AbstractText")].map(n=>[n.getAttribute("Label"),n.textContent].filter(Boolean).join("　")).join("\n"),type:get("PublicationType")}
 }).filter(x=>x.title)
}
export type Paper=ReturnType<typeof pubmed>[number]
export async function searchPapers(provider:string,query:string,page:number,sort:string,p?:Item){
 if(p?.restricted||localStorage.getItem("research.localOnly")==="1")throw Error("此范围已关闭外部检索")
 const v=await call<any>("explore",{scope:scope(p),provider,query,page,sort})
 if(provider==="PubMed"&&Number(v.total)>0&&page*20<Number(v.total)&&!/<Pubmed(?:Article|BookArticle)[ >]/.test(v.xml||""))throw Error("检索服务繁忙，请稍后重试")
 const rows:Paper[]=provider==="PubMed"?pubmed(v.xml):v.rows.map((x:any)=>({title:x.title||x.title_zh,abstract:[x.title_zh,x.summary_zh,x.abstract].filter(Boolean).join("\n\n"),journal:x.venue||x.organization||x.source_name,year:x.published_at?.slice(0,10),pmid:String(x.pmid||""),doi:x.doi||"",authors:Array.isArray(x.authors)?x.authors.join(", "):x.authors||"",type:x.item_type,url:x.url||(provider==="临床证据"&&x.id?"https://forrestgump618.github.io/clinical-evidence-radar/#/item/"+encodeURIComponent(x.id):"")}))
 return {rows,total:Number(v.total),translation:v.translation as string}
}
export function paperItem(h:Paper,provider:string,query:string,projectId?:string){
 const clue=["news","drug_news","repository","trial","conference"].includes(h.type)
 return {...makeItem(clue?"note":"reference",h.title.slice(0,220),projectId),...h,title:h.title.slice(0,220),body:h.abstract||"",tags:[provider],publicQuery:query,checkedAt:new Date().toISOString(),screening:"待定",scope:"unknown",publication:"unknown"}
}
export function Explore({a,seed}:{a:Actions,seed?:{provider?:string,query?:string,project?:string}}){
 const [provider,set]=useState(sources7.includes(seed?.provider||"")?seed!.provider!:"PubMed"),[q,edit]=useState(seed?.query||""),[pid,project]=useState(seed?.project||""),[sort,order]=useState("relevance"),[state,update]=useState<Awaited<ReturnType<typeof searchPapers>> &{page:number,term:string}>(),[busy,wait]=useState(false),[err,msg]=useState(""),[adding,add]=useState(false)
 const p=a.projects.find(x=>x.id===pid&&!x.archived),job=useRef(0)
 const [selected,choose]=useState<number[]>([]),[active,focus]=useState(-1)
 const [narrow,compact]=useState(()=>window.innerWidth<=1020)
 useEffect(()=>{const resize=()=>compact(window.innerWidth<=1020);window.addEventListener("resize",resize);return ()=>window.removeEventListener("resize",resize)},[])
 const selectedIndex=active<0&&!narrow?0:active
 const activePaper=state?.rows[selectedIndex]
 const rows=state?.rows||[]
 const chosen=selected.map(i=>rows[i]).filter(Boolean)
 function existing(h:Paper){return a.items.find(t=>!t.deleted&&t.projectId===(pid||undefined)&&["reference","note"].includes(t.kind)&&sameHit(h,t as any))}
 const watching=!!state?.term&&!!a.ws&&!p?.restricted
 async function archive(list:Paper[],kind?:string){
   if(adding||!list.length)return
   if(pid&&!p)return a.error("课题已归档，请重新选择")
   add(true)
   try{
     const records:Item[]=[]
     const refs=list.map(h=>{
       const old=existing(h)||records.find(x=>sameHit(h,x as any))
       if(old)return refOf(old)
       const x=paperItem(h,provider,state?.term||q.trim(),pid||undefined)
       records.push(x)
       return {...refOf(x),rev:1}
     })
     if(kind){
       const article=list[0]
       const prefix=kind==="task"?"精读":kind==="meeting"?"讨论":"阅读笔记"
       const draft={...makeItem(kind,(prefix+" · "+article.title).slice(0,215),pid||undefined),origin:refs[0],sourceRefs:refs,tags:[provider,"阅读"],body:list.map(t=>[t.title,t.pmid&&"PMID "+t.pmid,t.doi&&"DOI "+t.doi,t.url].filter(Boolean).join("\n")).join("\n\n")}
       records.push(draft)
       await a.save(records,"已关联"+prefix,undefined,p?{[p.id]:p.rev}:undefined)
       a.open(draft)
     }else if(records.length)await a.save(records,"已收录 "+records.length+" 条",undefined,p?{[p.id]:p.rev}:undefined)
     else toast("已全部收录")
     choose([])
   }catch(e){a.error(e)}finally{add(false)}
 }
 function analyze(list:Paper[]){
    const text=list.map((h,i)=>[(i+1)+". "+h.title.slice(0,180),h.pmid&&"PMID "+h.pmid,h.doi,(h.abstract||"无摘要").slice(0,Math.floor(3900/list.length))].filter(Boolean).join("\n")).join("\n\n")
    a.agent?.((list.length>1?"用表格对比这些研究的设计、人群、主要结果和局限，指出哪些问题还没有研究回答。":"评估这篇文献与研究主题的相关性，概括设计、结果和局限。")+"仅依据所给题录与摘要，按序号引用，区分摘要与全文。以下是资料。\n"+text,p)
 }
 function details(h:Paper){
   const old=existing(h)
   return <article className="article71" key={h.title}>
   <div className="bar7"><b>{categories[h.type]||h.type||provider}</b><span className="spacer"/>{h.url&&<button className="icon" title="复制来源" aria-label="复制来源" onClick={()=>navigator.clipboard.writeText(h.url).then(()=>toast.success("已复制链接")).catch(a.error)}><Link2 size={16}/></button>}</div>
   <h2>{h.title}</h2><p className="by71">{[h.journal,h.year].filter(Boolean).join(" · ")}</p>
   <div className="bar7 tools71">
   <button className="btn primary" disabled={adding} onClick={()=>old?a.open(old):archive([h])}>{old?<><BookOpenCheck size={16}/>查看已收录</>:<><Plus size={16}/>收录</>}</button>
   <button className="btn" onClick={()=>analyze([h])}><Orbit size={16}/>助手解读</button>
   {([["note","笔记",NotebookPen],["task","精读任务",ListChecks],["meeting","讨论",MessagesSquare]] as const).map(([kind,label,Icon])=><button key={kind} className="icon" aria-label={label} title={label} disabled={adding} onClick={()=>archive([h],kind)}><Icon size={17}/></button>)}</div>
   {h.authors?.length>130?<details className="by71"><summary>{h.authors.slice(0,105)}…</summary>{h.authors}</details>:<p className="by71">{h.authors}</p>}
   {h.pmid&&<span className="id71">PMID {h.pmid}</span>}{h.doi&&<span className="id71">DOI {h.doi}</span>}
   {h.abstract&&<><h3>摘要</h3><p className="abstract71">{h.abstract}</p></>}
   </article>
 }
 function clear(){choose([]);focus(-1);job.current++;wait(false);update(undefined);msg("")}
 async function run(page=0){
  const id=++job.current;wait(true);msg("")
  try{const r=await searchPapers(provider,q.trim(),page,sort,p);if(job.current===id){choose([]);focus(-1);update({...r,page,term:q.trim()});document.querySelector(".results7")?.scrollTo(0,0)}}catch(e){if(job.current===id)msg(String(e))}finally{if(job.current===id)wait(false)}
 }
 return <div className="glass explore7 column stretch"><div className="bar7 top71"><Segments label="来源">{sources7.map(t=><button key={t} className={provider===t?"active":""} onClick={()=>{if(t!==provider){clear();edit("");set(t)}}}>{t}</button>)}</Segments>
 <span className="spacer"/><Select aria-label="收录到" value={pid} onChange={e=>{project(e.target.value);clear()}}><option value="">独立资产库</option>{a.projects.filter(t=>!t.archived).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</Select>{provider!=="AI4S"&&<RadarToggle a={a} project={p}/>}<button className="icon" aria-label="文献库" title="文献库" onClick={()=>a.view?.("文献",pid)}><BookOpenCheck size={17}/></button></div>
 {provider!=="PubMed"?<Discover key={provider+pid} a={a} project={p} provider={provider} q={q} edit={edit} details={details} analyze={analyze} existing={existing} narrow={narrow}/>:<>
 <div className="search7"><Search size={19}/><input aria-label="探索检索词" value={q} onChange={e=>{edit(e.target.value);clear()}} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing&&!busy)void run()}} placeholder={provider==="PubMed"?"主题、PMID、DOI 或 PubMed 检索式":"筛选公开索引，留空查看最新条目"}/>
 {provider==="PubMed"&&<Select aria-label="排序" value={sort} onChange={e=>{order(e.target.value);clear()}}><option value="relevance">相关性</option><option value="date">最新发表</option></Select>}
 <button className="btn primary" disabled={busy||(!q.trim()&&provider==="PubMed")} onClick={()=>run()}>{busy?"检索中…":"检索"}</button></div>
 <div className="bar7">{state?<><b>{state.total.toLocaleString()} 条</b><span>{state.rows.length?state.page*20+1:0}–{state.page*20+state.rows.length}</span><button aria-label="上一页" disabled={busy||!state.page} onClick={()=>run(state.page-1)}><ChevronLeft/></button><button aria-label="下一页" disabled={busy||state.page>=499||(state.page+1)*20>=state.total} onClick={()=>run(state.page+1)}><ChevronRight/></button></>:provider==="PubMed"&&["近五年","系统综述","临床试验"].map((t,i)=><button key={t} className="btn" onClick={()=>{edit((q?"("+q+") AND ":"")+['"last 5 years"[dp]','systematic review[pt]','clinical trial[pt]'][i]);clear()}}>{t}</button>)}<span className="spacer"/>{watching&&<button className="btn" onClick={()=>{try{watchQuery(a.ws,state!.term,provider,p?.id);toast.success("已开启每日追踪")}catch(e){a.error(e)}}}><BellPlus size={16}/>追踪</button>}
 <button className="icon" title="助手拟检索式" aria-label="助手拟检索式" onClick={()=>a.agent?.("请根据研究主题优化"+provider+"公开检索词，实际检索并对比有代表性的文献，列出来源。主题："+q,p)}><Orbit size={18}/></button></div>
 {err&&<p role="alert">{err}</p>}
 {busy&&<div className="searching71" role="progressbar" aria-label="正在检索"/>}
 {!state&&!busy&&!err&&<div className="welcome7"><Compass size={32}/><h2>{provider==="PubMed"?"检索文献":provider==="AI4S"?"医学与人工智能":"指南与临床试验"}</h2>
 <div className="recent71">{[...new Set(a.items.filter(t=>!t.deleted&&t.projectId===(pid||undefined)&&t.tags?.includes(provider)&&t.publicQuery).map(t=>String(t.publicQuery)))].slice(0,4).map(t=><button key={t} className="btn crop" onClick={()=>edit(t)}>{t}<ArrowUpRight size={15}/></button>)}</div></div>}
 {state&&!rows.length&&!busy&&<div className="welcome7">未找到匹配文献</div>}
 {!!rows.length&&<div className="workspace71 grow">
 <section className="list71">
 <div className="bar7 batch71"><button aria-label="全选本页" aria-pressed={selected.length===rows.length} className="mark71" onClick={()=>choose(selected.length===rows.length?[]:rows.map((_,i)=>i))}><Check size={14}/></button>
 {chosen.length?<><span>{chosen.length} 篇</span><button disabled={adding} onClick={()=>archive(chosen)}>批量收录</button><button onClick={()=>archive(chosen,"meeting")}>发起讨论</button>{chosen.length<=6&&<button onClick={()=>analyze(chosen)}>对比解读</button>}</>:<span>检索结果</span>}</div>
 <div className="scroll grow results7">
 {rows.map((h,i)=><div className={"hit7 "+(selectedIndex===i?"current71":"")} key={state!.page+"-"+i+"-"+h.title}>
 <button className="mark71" aria-pressed={selected.includes(i)} aria-label={"选择第 "+(i+1)+" 条"} onClick={()=>choose(selected.includes(i)?selected.filter(v=>v!==i):[...selected,i])}><Check size={14}/></button>
 <button className="grow hitTitle71" aria-current={selectedIndex===i} onClick={()=>{focus(narrow&&i===active?-1:i);document.querySelector(".preview71")?.scrollTo(0,0)}}>
 <h3 title={h.title}>{h.title}</h3><small><span className="crop">{h.journal||h.type}</span>{existing(h)&&<BookOpenCheck size={15}/>}<time>{h.year}</time></small></button>
 {selectedIndex===i&&narrow&&<div className="inline71">{details(h)}</div>}</div>)}</div></section>
 {!narrow&&<div className="scroll preview71">{activePaper&&details(activePaper)}</div>}
 </div>}</>}</div>
}
export function CitationTools({a,rows}:{a:Actions,rows:Item[]}){
 const list=rows.filter(x=>x.kind==="reference")
 const clean=(s:any)=>String(s||"").replace(/[{}\r\n]/g," ")
 async function copy(fmt:string){
 const text=list.map((t,i)=>fmt==="RIS"?["TY  - JOUR","TI  - "+clean(t.title),...clean(t.authors).split(", ").filter(Boolean).map(v=>"AU  - "+v),"JO  - "+clean(t.journal),"PY  - "+clean(t.year),"DO  - "+clean(t.doi),"UR  - "+clean(t.url),"ER  - "].join("\n"):fmt==="BibTeX"?"@article{ref"+t.id.slice(0,8)+",\n"+Object.entries({title:t.title,author:clean(t.authors).split(", ").join(" and "),journal:t.journal,year:t.year,doi:t.doi}).filter(([,v])=>v).map(([k,v])=>k+" = {"+clean(v)+"}").join(",\n")+"\n}":"["+(i+1)+"] "+[t.authors,t.title,t.journal,t.year,t.doi].filter(Boolean).join(". ")).join("\n\n")
 try{await navigator.clipboard.writeText(text);toast.success("已复制 "+list.length+" 条")}catch(e){a.error(e)}
 }
 return <><button className="btn" onClick={()=>a.view?.("探索")}>探索</button>{!!list.length&&<Select aria-label="复制引用" value="" onChange={e=>void copy(e.target.value)}><option value="">复制引用 · {list.length}</option>{["编号列表","RIS","BibTeX"].map(t=><option key={t}>{t}</option>)}</Select>}</>
}
