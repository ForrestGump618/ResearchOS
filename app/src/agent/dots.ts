import {dateKey,shift,parseDay,makeItem,refOf,type Item} from "../model"
import {pendingNotices} from "../tasks"
import {key6,type Memo} from "./pulse"
import {groupKey,read} from "./runtime"
import type {Exchange} from "./Answer"
import {restricted} from "../evidence/record"

export const dotsKey=(ws:string|undefined,id:string,pid?:string)=>key6(ws,"dots."+id+"."+(pid||"all"))
export type Thread={id:string;name?:string;turns:Exchange[];at?:number;pinned?:boolean}
export type Follow={key:string;label:string;title:string;source:Item;rank:number}
export type Step={source:string;rev:number;title:string;reason:string;date:string;time?:string;endTime?:string;done?:string}
export type Plan={stamp:string;at:number;steps:Step[];model:string}

export function live(items:Item[],pid?:string){
  const projects=new Set(items.filter(t=>t.kind==="project"&&!t.deleted&&!t.archived&&!t.inactive).map(t=>t.id))
  return items.filter(x=>!x.deleted&&!x.archived&&!x.inactive&&(!x.projectId||projects.has(x.projectId))&&(!pid||x.id===pid||x.projectId===pid))
}
export function review(items:Item[],pid?:string,today=dateKey()){
  const rows=live(items,pid)
  const out:Follow[]=[]
  const add=(x:Item,label:string,rank:number,title=x.title)=>out.push({key:[x.id,x.rev,label].join("/"),source:x,label,rank,title})
  const ids=new Map(rows.map(x=>[x.id,x]))
  const tomorrow=dateKey(shift(parseDay(today),1))
  const last=new Map<string,string>()
  const events=rows.filter(x=>x.kind==="event"&&x.status!=="done"&&x.date&&x.date>=today&&x.date<=tomorrow)
    .sort((a,b)=>(a.date!+(a.time||"")).localeCompare(b.date!+(b.time||"")))
  let previous:Item|undefined
  for(const x of events){
    if(x.time&&previous?.date===x.date&&previous?.endTime&&previous.endTime>x.time)
      add(x,"时间冲突",0,previous.title+" · "+x.title)
    else add(x,x.date===today?"今天":"明天",x.date===today?2:4)
    if(x.time&&x.endTime&&(previous?.date!==x.date||!previous?.endTime||previous.endTime<x.endTime))previous=x
  }
  for(const x of rows){
    if(x.projectId) last.set(x.projectId,[last.get(x.projectId)||"",x.updatedAt||""].sort()[1])
    if(x.kind==="task"&&x.status!=="done"){
      const due=x.dueOn||x.through||x.date
      const deps=(x.plan?.needs||[]).map((d:{id:string})=>ids.get(d.id)).filter((d:Item|undefined)=>d&&d.status!=="done")
      if(x.follow&&x.follow<=today)add(x,"待跟进",1)
      else if(due&&due<=today)add(x,due===today?"今日到期":"已逾期",1)
      else if(due===tomorrow)add(x,"明日到期",4)
      else if(!due&&!deps.length)add(x,"待安排",6)
      if(deps.length)add(x,"等待前置",3,x.title+" · "+deps[0].title)
    }
    if(x.kind==="reference"&&x.screening==="待定")add(x,"待筛文献",5)
  }
  const cutoff=dateKey(shift(parseDay(today),-7))
  for(const x of rows)if(x.kind==="project"&&[x.updatedAt||"",last.get(x.id)||""].sort()[1].slice(0,10)<cutoff)add(x,"一周未更新",5)
  return out.sort((a,b)=>a.rank-b.rank)
}

// Only minimal fields from live, permitted records enter an advisory request.
export function packet(items:Item[],pid?:string,today=dateKey()){
  const rows=live(items,pid).filter(t=>!restricted(t,items))
  const focus=review(rows,pid,today)
  const labels=new Map<string,string[]>()
  for(const r of focus)labels.set(r.source.id,[...(labels.get(r.source.id)||[]),r.label])
  const ordered=[...new Set([...focus.map(f=>f.source),...rows.filter(t=>t.kind==="project"),...rows.filter(x=>["task","event","meeting","paper","reference","analysis","run","note","dataset"].includes(x.kind)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))])]
  return ordered.slice(0,32).map((x,i)=>({key:"R"+(i+1),item:x,info:{kind:x.kind,title:x.title.slice(0,90),project:rows.find(p=>p.id===x.projectId)?.title.slice(0,50),date:x.date,time:x.time,end:x.endTime,due:x.dueOn,follow:x.follow,status:x.status,priority:x.priority,issues:labels.get(x.id)}}))
}
export type Packet=ReturnType<typeof packet>
export const stamp=(rows:Packet)=>rows.map(r=>r.item.id+":"+r.item.rev).join("|")
export function parsePlan(text:string,rows:Packet,today=dateKey()):Step[]{
  const list:unknown=JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,"").replace(/```$/,""))
  if(!Array.isArray(list))throw Error("没有收到有效计划")
  const first=parseDay(today)
  const steps:Step[]=[]
  const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/
  for(const s of list.slice(0,8)){
    const x=rows.find(r=>r.key===s?.source)?.item
    if(!x||typeof s.title!=="string"||!s.title.trim()||typeof s.reason!=="string"||!s.reason.trim())continue
    if(typeof s.date!=="string"||!/^\d{4}-\d\d-\d\d$/.test(s.date)||s.date<today||s.date>dateKey(shift(first,14))||dateKey(parseDay(s.date))!==s.date)continue
    const clarify=(v:string)=>v.replace(/\bR\d+\b\s*(?:的\s*)?/g,id=>rows.find(r=>r.key===id.match(/R\d+/)?.[0])?.item.title||"").trim()
    const title=clarify(s.title).slice(0,100)
    if(steps.some(t=>t.source===x.id&&t.title===title))continue
    const timed=time.test(s.time)&&time.test(s.endTime)&&s.time<s.endTime&&!rows.some(({item:t})=>t.kind==="event"&&t.status!=="done"&&t.date===s.date&&t.time&&t.time<s.endTime&&(t.endTime?t.endTime>s.time:t.time>=s.time))
    steps.push({source:x.id,rev:x.rev,title,reason:clarify(s.reason).slice(0,240),date:s.date,...(timed?{time:s.time,endTime:s.endTime}:{})})
    if(steps.length===4)break
  }
  if(list.length&&!steps.length)throw Error("计划的来源或日期有误，请重新规划")
  return steps
}
export function applyStep(step:Step,items:Item[],withTime:boolean,now=new Date()){
  const x=live(items).find(t=>t.id===step.source)
  if(!x||x.rev!==step.rev||restricted(x,items)||step.date<dateKey(now)||step.done)throw Error("资料或日期已变化，请重新规划")
  const pid=x.kind==="project"?x.id:x.projectId
  const task=x.kind==="task"&&x.status!=="done"?x:{...makeItem("task",step.title,pid),date:step.date,body:step.reason,origin:refOf(x)}
  if(task!==x&&items.some(t=>!t.deleted&&t.projectId===pid&&t.kind==="task"&&t.title===task.title))throw Error("已有同名任务")
  if(!withTime){
    if(task===x)throw Error("请直接打开原任务")
    return [task]
  }
  if(!step.time||!step.endTime||Date.parse(step.date+"T"+step.time)<=now.getTime())throw Error("请重新选择时间")
  if(live(items).some(t=>t.kind==="event"&&t.status!=="done"&&t.date===step.date&&t.time&&t.time<step.endTime!&&(t.endTime||t.time)>=step.time!&&t.endTime!==step.time))throw Error("时段已有安排，请调整时间")
  const slot={...makeItem("event",step.title,pid),date:step.date,time:step.time,endTime:step.endTime,parentId:task.id,body:step.reason}
  return task===x?[slot]:[task,slot]
}

export function recall(threads:Thread[],current:string,q:string,visible:Item[]){
  const ids=new Set(visible.map(x=>x.id))
  const terms=(s:string)=>new Set([...(s.toLowerCase().match(/[a-z0-9]+/g)||[]),...Array.from(s.matchAll(/(?=([\u3400-\u9fff]{2}))/g),m=>m[1])])
  const keys=terms(q)
  const resume=/上次|上回|之前|此前|继续|接着|上个会话|昨天|前面|刚才|那份|前次|resume|previous/i.test(q)
  return threads.filter(t=>t.id!==current).flatMap(t=>t.turns.map((v,i)=>{
    const refs=[...new Set([v.source8,...(v.ids||[]),...(v.refs8||[]).map(r=>r.id)].filter((id):id is string=>!!id))]
    if(refs.some(id=>!ids.has(id)))return
    const query=[v.q,...(v.supplements||[])].join(" ")
    const matched=[...terms((t.name||"")+" "+query+" "+v.text.slice(0,500))].filter(k=>keys.has(k)).length
    if(!resume&&matched<2)return
    return {session:t.name||t.turns[0]?.q.slice(0,48),query:query.slice(0,300),answer:v.text.slice(0,480),refs,score:matched,at:t.at||0,i}
  })).filter((x):x is NonNullable<typeof x>=>!!x).sort((a,b)=>b.score-a.score||b.at-a.at||b.i-a.i).slice(0,3)
}
export function prior(ws:string|undefined,pid:string|undefined,current:string,q:string,visible:Item[]){
  if(!read(groupKey(ws,"history"),true)||!read(dotsKey(ws,"recall",pid),true))return []
  return recall(read<Thread[]>(groupKey(ws,"chat."+(pid||"all"))+".list8",[]),current,q,visible)
}

export function scheduleTimes(items:Item[],memories:Memo[],now=Date.now()){
  const rows=live(items)
  const projects=new Set(rows.filter(t=>t.kind==="project").map(t=>t.id))
  const times=new Set<number>()
  const push=(ms:number)=>{if(ms>now&&Number.isFinite(ms))times.add(Math.floor(ms/1000))}
  for(const t of rows) {
    for(const n of pendingNotices(t))push(n.at)
    if(t.kind==="task"&&!t.dueOn&&t.status!=="done"&&(t.through||t.date))push(Date.parse((t.through||t.date)+"T09:00"))
  }
  for(const m of memories)if(!m.read&&m.day&&(!m.project||projects.has(m.project)))push(Date.parse(m.day+"T"+(m.time||"09:00")))
  return [...times].sort((a,b)=>a-b).slice(0,512)
}
