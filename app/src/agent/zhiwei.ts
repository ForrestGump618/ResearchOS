import {dateKey,shift,type Item} from "../model"
import {restricted} from "../evidence/record"
import type {Memo} from "./pulse"
import {live, turnRefs, type Follow, type Thread} from "./dots"
import {nextContact} from "../tasks"

export type Moment={
  key:string; at:number; day:string; label:string; title:string
  source?:Item; question?:string; answer?:string; session?:string
}
const titles:Record<string,string>={task:"任务",experiment:"实验",event:"日程",dataset:"数据",reference:"文献",paper:"写作",meeting:"会议",method:"方法",discussion:"讨论",note:"笔记",run:"分析"}
const compact=(value:string)=>value.replace(/\s+/g," ").trim()
export function chronicle(items:Item[],threads:Thread[],pid?:string,days=7,now=new Date()){
  const start=shift(now,1-days)
  start.setHours(0,0,0,0)
  const recent=(at:number)=>at>=+start&&at<=+now
  const pool=live(items,pid).filter(t=>!restricted(t,items))
  if(pid&&!pool.some(t=>t.id===pid))return []
  const byId=new Map(pool.map(t=>[t.id,t]))
  const lines:Moment[]=[]
  for(const item of pool){
    if(item.kind==="project")continue
    const done=item.kind==="task"&&item.status==="done"
    const at=Date.parse((done&&item.completedAt)||item.updatedAt)
    if(!recent(at))continue
    const label=done?"已完成":item.kind==="experiment"&&item.experimentId?"批次":item.querySnapshot?"分析":titles[item.kind]||"资料"
    lines.push({key:item.id,day:dateKey(new Date(at)),at,label,title:item.title,source:item})
  }
  for(const t of threads)for(const [index,v] of t.turns.entries()){
    const at=v.at92||t.at||0,refs=turnRefs(v)
    if(!recent(at)||!v.q||!v.text||refs.some(id=>!byId.has(id)))continue
    const question=compact([v.q,...(v.supplements||[])].join(" ")).slice(0,600)
    lines.push({key:"chat/"+t.id+"/"+index,at,day:dateKey(new Date(at)),label:"对话",
      title:question,question,session:t.id,answer:v.text.slice(0,1600),source:byId.get(refs[0])})
  }
  return lines.sort((a,b)=>b.at-a.at)
}

// Only the projected summary is visible to the model. A chat quote is never a command.
export function recurringTopics(lines:Moment[]){
  const topics=new Map<string,{source:Item;sessions:Set<string>}>()
  for(const {source,session} of lines){
    if(!source||!session||source.status==="done"||source.kind==="project")continue
    const topic=topics.get(source.id)??{source,sessions:new Set<string>()}
    topic.sessions.add(session)
    topics.set(source.id,topic)
  }
  return [...topics.values()].filter(t=>t.sessions.size>1).map(t=>({source:t.source,n:t.sessions.size})).sort((a,b)=>b.n-a.n)
}
export function recap(lines:Moment[]){
  const count:Record<string,number>={}
  for(const row of lines)count[row.label]=(count[row.label]||0)+1
  return {count,recurring:recurringTopics(lines).slice(0,4).map(r=>({record:r.source.id,title:r.source.title.slice(0,90),sessions:r.n})),entries:lines.slice(0,24).map(r=>({day:r.day,type:r.label,title:r.title.slice(0,100),
    excerpt:r.answer?.slice(0,130),record:r.source?.id,status:r.source?.status}))}
}

export type Cue={key:string;title:string;question:string;prompt:string;source?:Item;action?:string}
const shortDay=(v:string)=>Number(v.slice(5,7))+" 月 "+Number(v.slice(8,10))+" 日"
export function changesSince(items:Item[],memos:Memo[],pid?:string){
  const sources=new Map(live(items,pid).filter(x=>!restricted(x,items)).map(x=>[x.id,x]))
  return memos.filter(m=>m.project===pid&&m.target&&m.rev!=null).flatMap(m=>{
    const source=sources.get(m.target!)
    if(!source||source.rev===m.rev)return []
    return [{memo:m,source,from:m.rev!,to:source.rev}]
  })
}
export function recentChanges(items:Item[],memos:Memo[],pid:string|undefined,q:string,now=new Date()){
  if(!/上次|跟进|进度|计划|进展|接着|继续|近况|回来了|回顾|提醒|有变化|安排|回复|催|承诺|联系|答应|什么时间|几点|后面/.test(q))return
  const pool=live(items,pid).filter(x=>!restricted(x,items))
  const waiting=pool.filter(t=>t.status==="waiting"&&t.follow).sort((a,b)=>nextContact(a,+now)-nextContact(b,+now)).slice(0,4)
    .map(t=>({task:t.title.slice(0,70),person:t.waitingFor?.slice(0,40),promised:t.dueOn,
      next:Number.isFinite(nextContact(t,+now))?dateKey(new Date(nextContact(t,+now))):undefined,
      time:t.contactTime,interval:t.cadence10,skipWeekend:t.weekdays10}))
  const changed=changesSince(pool,memos,pid).slice(0,4).map(({source})=>source.title.slice(0,72))
  const closed=pool.filter(t=>t.kind==="task"&&t.status==="done"&&t.completedAt&&Date.parse(t.completedAt)>=+now-7*86400000)
    .sort((a,b)=>b.completedAt.localeCompare(a.completedAt)).slice(0,3).map(t=>t.title.slice(0,70))
  if(waiting.length||changed.length||closed.length)return {waiting,changed,closed}
}
export function checkIn(rows:Follow[],lines:Moment[],muted:Record<string,string>,now=new Date()):Cue|undefined{
  const today=dateKey(now)
  for(const row of rows){
    if(muted[row.key]===today)continue
    const x=row.source
    if(x.status==="done")continue
    const common={key:row.key,title:row.title,source:x}
    if(row.label==="时间冲突")return {...common,question:(x.time?x.time+" ":"")+"两个安排重叠了。要挪开哪一个？",action:"找空档",prompt:"看看这两个安排有哪些空档可以错开，先给我两个选择。仅参考以下日程标题："+JSON.stringify(row.title)}
    if(row.label==="待跟进"){
      if(nextContact(x,+now)>+now)continue
      const person=compact(x.waitingFor||"").slice(0,30)
      const due=x.dueOn?shortDay(x.dueOn):""
      const when=due?(x.dueOn<today?"约好的 "+due+" 已经过了。":x.dueOn===today?"约好今天给你答复。":"约好 "+due+" 给你答复。"):""
      return {...common,question:when+(person?person+" 有回音了吗？":"收到回复了吗？"),action:"拟一句跟进",prompt:"回顾上次联系的内容，帮我起草一句简短的跟进消息，先别发。"}
    }
    if(row.label==="排期倒置"||row.label==="晚于截止日")return {...common,question:"照现在的顺序，时间还来得及吗？",prompt:"按前后依赖检查这件事的时间，给我一个调整方案。"}
    if(row.label==="已逾期"||row.label==="今日到期")return {...common,question:row.label==="已逾期"?"原定 "+shortDay(x.dueOn||x.through||x.date!)+" 完成，还差哪一步？":(x.time?"今天 "+x.time+" 到期，":"今天到期，")+"还差哪一步？",action:"回顾进度",prompt:"帮我看看这件事上次做到哪儿了，还有什么要收尾。"}
    if(row.label==="一周未更新")return {...common,question:"有一阵没碰这个项目了，还要接着做吗？",prompt:"按最近的记录回顾这个项目。找一件今天就能继续的小事。"}
  }
  const topic=recurringTopics(lines).find(r=>muted["topic/"+r.source.id]!==today)
  if(topic)return {key:"topic/"+topic.source.id,title:topic.source.title,source:topic.source,
    question:"最近 "+topic.n+" 次对话都提到了它。要看看后来有哪些变化吗？",action:"对照进展",
    prompt:"结合几次谈到这份资料的对话，帮我找出有变化的地方，以现在的记录为准。"}
  const last=lines.find(r=>r.question&&r.day!==today&&r.source?.status!=="done"&&muted[r.key]!==today)
  if(last)return {action:"接着看",key:last.key,title:last.title,source:last.source,question:shortDay(last.day)+" 聊到这里。现在有新进展吗？",prompt:"接着上次的话题，看看后来哪些情况变了。上次的问题仅作参考："+JSON.stringify(last.title.slice(0,180))}
}
