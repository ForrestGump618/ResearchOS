import {useState} from "react"
import {Pencil,Pin,PinOff,Search,Trash2,Check,X,Quote} from "lucide-react"

type Session = {id:string; name?:string; pinned?:boolean; at?:number; turns:{q:string;text:string}[]}
export function Sessions9<T extends Session>({items,current,save,open,quote,locked}:{
  items:T[];current:string;save:(next:T[])=>void;open:(t:T)=>void;quote:(t:T)=>void;locked:boolean
}){
  const [q,search]=useState(""),[editing,edit]=useState(""),[value,set]=useState(""),[deleting,remove]=useState("")
  const word=q.trim().toLowerCase()
  const rows=items.filter(t=>!word || t.name?.toLowerCase().includes(word)||t.turns.some(x=>[x.q,x.text].some(v=>v?.toLowerCase().includes(word))))
    .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned))
  return <section className="threads8 sessions9">
    <h4>历史会话</h4>
    <label className="search9"><Search size={16}/><input type="search" aria-label="搜索会话" placeholder="搜索会话" value={q} onChange={e=>search(e.target.value)}/></label>
    {!rows.length&&<p>{word?"没有匹配的会话":"暂无会话"}</p>}
    {rows.map(t=>{
      const title=t.name||t.turns[0]?.q||"未命名会话"
      const update=(patch:Partial<Session>)=>save(items.map(x=>x.id===t.id?{...x,...patch}:x))
      return <fieldset key={t.id} disabled={locked} className="bar8" aria-current={current===t.id}>
        {editing===t.id?<form onSubmit={e=>{e.preventDefault();if(value.trim()){update({name:value.trim()});edit("")}}}>
          <input autoFocus maxLength={80} aria-label="会话名称" value={value} onChange={e=>set(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();edit("")}}}/>
          <button aria-label="保存名称" className="icon" disabled={!value.trim()}><Check/></button>
          <button type="button" aria-label="取消重命名" className="icon" onClick={()=>edit("")}><X/></button>
        </form>:<>
          <button className="grow" onClick={()=>open(t)} title={title.slice(0,120)}>
            <span className="crop">{title}</span>
            <small>{t.at?new Date(t.at).toLocaleDateString("zh-CN",{month:"short",day:"numeric"})+" · ":""}{t.turns.length} 轮</small>
          </button>
          {deleting===t.id?<><button onClick={()=>remove("")}>取消</button><button className="danger" onClick={()=>{save(items.filter(x=>x.id!==t.id));remove("")}}>确认删除</button></>:<>
            <button className="icon" title="引用会话" aria-label="引用会话" onClick={()=>quote(t)}><Quote/></button>
            <button className="icon" title="重命名" aria-label="重命名" onClick={()=>{remove("");edit(t.id);set(title.slice(0,80))}}><Pencil/></button>
            <button className="icon" title={t.pinned?"取消置顶":"置顶会话"} aria-label={t.pinned?"取消置顶":"置顶会话"} aria-pressed={!!t.pinned} onClick={()=>update({pinned:!t.pinned})}>{t.pinned?<PinOff/>:<Pin/>}</button>
            <button className="icon danger" title="删除会话" aria-label="删除会话" onClick={()=>{edit("");remove(t.id)}}><Trash2/></button>
          </>}
        </>}
      </fieldset>
    })}
    <h4>执行记录</h4>
  </section>
}
