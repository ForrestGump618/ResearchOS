import {dateKey,shift,parseDay,makeItem,refOf,calendarBookings,overlaps,timeRange,type Item,type TimeRange} from "../model"
import {pendingNotices,nextContact} from "../tasks"
import {key6,memoAt,unreadStamp,type Watch,type Memo} from "./pulse"
import {groupKey,read} from "./runtime"
import type {Exchange} from "./Answer"
import {restricted} from "../evidence/record"

export const dotsKey=(ws:string|undefined,id:string,pid?:string)=>key6(ws,"dots."+id+"."+(pid||"all"))
export type Thread={id:string;name?:string;turns:Exchange[];at?:number;pinned?:boolean}
export type Follow={key:string;label:string;title:string;source:Item;rank:number}
export type Step={source:string;rev:number;title:string;reason:string;date:string;time?:string;endTime?:string;done?:string;skipped?:boolean;conflictTime?:{time:string;endTime:string}}
export type Plan={horizon?:number;stamp:string;at:number;steps:Step[];model:string;preferences?:string}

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
  const children=new Map<string,Item[]>()
  for(const x of rows)if(x.parentId&&x.kind==="event"&&x.status!=="done")children.set(x.parentId,[...(children.get(x.parentId)||[]),x])
  const scheduled=new Set(rows.filter(x=>x.kind==="event"&&x.parentId&&x.date&&x.date>=today&&x.status!=="done").map(x=>x.parentId))
  const week=dateKey(shift(parseDay(today),7))
  const conflicts=new Set<string>()
  const nearby=rows.filter(x=>x.date&&x.date>=today&&x.date<=tomorrow)
  let previous:(TimeRange & {item:Item})|undefined
  for(const slot of calendarBookings(nearby)){
    const x=slot.item
    if(previous && previous.item.date===x.date && overlaps(previous,slot)){
      add(x,"时间冲突",0,previous.item.title+" · "+x.title)
      conflicts.add(x.id)
    }
    if(!previous||previous.item.date!==x.date||previous.end<slot.end)previous=slot
  }
  for(const x of nearby){
    if((x.kind==="event"||x.kind==="meeting")&&x.status!=="done"&&x.status!=="waiting"&&!conflicts.has(x.id))
      add(x,x.date===today?"今天":"明天",x.date===today?2:4)
  }
  for(const x of rows){
    if(x.projectId) last.set(x.projectId,[last.get(x.projectId)||"",x.updatedAt||""].sort()[1])
    if(x.kind==="task"&&x.status!=="done"){
      const due=x.dueOn||x.through||x.date
      const deps=(x.plan?.needs||[]).map((d:{id:string})=>ids.get(d.id)).filter((d:Item|undefined)=>d&&d.status!=="done")
      const contact=x.follow?nextContact(x,+parseDay(today)):NaN
      if(!conflicts.has(x.id)){
        if(x.follow&&Number.isFinite(contact)&&dateKey(new Date(contact))<=today)add(x,"待跟进",1)
        else if(due&&due<=today)add(x,due===today?"今日到期":"已逾期",1)
        else if(due===tomorrow)add(x,"明日到期",4)
        else if(due&&due<=week)add(x,"一周内到期",5)
        else if(!due&&!deps.length&&!scheduled.has(x.id))add(x,"待安排",6)
      }
      const overdue=deps.find((t:Item)=>due && (t.dueOn||t.through||t.date||"")>due)
      if(overdue)add(x,"排期倒置",0,overdue.title+" → "+x.title)
      const future=children.get(x.id)?.find(t=>due&&t.date&&t.date>due)
      if(future)add(future,"晚于截止日",1,x.title+" · "+future.title)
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
  const ordered=[...new Set([...focus.map(f=>f.source),...rows.filter(t=>t.kind==="project"),...rows.filter(x=>["task","event","meeting","experiment","method","paper","reference","analysis","run","note","dataset"].includes(x.kind)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))])]
  return ordered.slice(0,32).map((x,i)=>({key:"R"+(i+1),item:x,info:{kind:x.kind,title:x.title.slice(0,90),project:rows.find(p=>p.id===x.projectId)?.title.slice(0,50),
    experiment:rows.find(t=>t.id===x.experimentId)?.title.slice(0,60),
    batch:rows.find(t=>t.id===x.batchId)?.title.slice(0,60),
    nextContact:x.status==="waiting"&&Number.isFinite(nextContact(x,+parseDay(today)))?dateKey(new Date(nextContact(x,+parseDay(today)))):undefined,date:x.date,time:x.time,end:x.endTime,due:x.dueOn||x.through,parent:x.parentId?rows.find(t=>t.id===x.parentId)?.title.slice(0,48):undefined,needs:x.plan?.needs?.map((n:{id:string})=>rows.find(t=>t.id===n.id&&t.status!=="done")?.title).filter(Boolean).slice(0,4),follow:x.follow,status:x.status,priority:x.priority,issues:labels.get(x.id)}}))
}
export type Packet=ReturnType<typeof packet>
export const stamp=(rows:Packet)=>rows.map(r=>r.item.id+":"+r.item.rev).join("|")
export function planningPrefs(memory:Memo[],pid?:string){
  return memory.filter(m=>m.project===pid&&m.include&&!m.target&&!m.day)
    .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(b.at||0)-(a.at||0)).slice(0,5)
}
export function preferenceStamp(memory:Memo[],pid?:string){
  return planningPrefs(memory,pid).map(m=>[m.id,m.at,!!m.pinned].join(":")).join("|")
}
export function planStamp(rows:Packet,watches:Watch[],pid?:string,memory:Memo[]=[]){
  return stamp(rows)+"#"+watches.filter(w=>w.project===pid&&w.unseen).map(w=>w.id+":"+unreadStamp(w)).sort().join(";")+"#"+preferenceStamp(memory,pid)
}
export function recordAccepted(plan:Plan,index:number,before:Item[],saved:Item[],watches:Watch[],pid?:string,memory:Memo[]=[]):Plan{
  // Advance only over the confirmed writes. Unrelated edits before or during save remain visible.
  const unchanged=plan.stamp===planStamp(packet(before,pid),watches,pid,memory)
  const after=[...saved,...before].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
  return {
    ...plan,
    stamp:unchanged?planStamp(packet(after,pid),watches,pid,memory):plan.stamp,
    steps:plan.steps.map((s,i)=>i===index?{...s,done:saved.at(-1)!.id}:s),
  }
}
export function roadmap(plan:Plan|undefined,items:Item[],pid?:string,today=dateKey()){
  if(!plan)return []
  const sources=new Map(live(items,pid).filter(x=>!restricted(x,items)).map(x=>[x.id,x]))
  return plan.steps.flatMap(s=>{
    const original=sources.get(s.source)
    if(!original||s.skipped)return []
    const applied=s.done?sources.get(s.done):undefined
    const changed=original.rev!==s.rev||original.status==="done"||s.date<today
    if(s.done&&!applied)return []
    return [{
      title:applied?.title||s.title,source:original.title,
      date:applied?applied.date:s.date,time:applied?applied.time:s.time,
      state:!applied&&original.status==="done"?"已完成":applied?(applied.status==="done"?"已完成":"已安排"):changed?"待调整":"建议",
    }]
  })
}
export function duePlan(previous:Plan|undefined,snapshot:string,horizon:number,now=Date.now()){
  return !previous||now-previous.at>=4*3600000&&(
    dateKey(new Date(previous.at))!==dateKey(new Date(now))||
    previous.stamp!==snapshot||(previous.horizon||14)!==horizon)
}
export function parsePlan(text:string,rows:Packet,today=dateKey(),horizon=14,calendar=rows.map(r=>r.item)):Step[]{
  const list:unknown=JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,"").replace(/```$/,""))
  if(!Array.isArray(list))throw Error("没有收到有效计划")
  const first=parseDay(today)
  const steps:Step[]=[]
  const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/
  for(const s of list.slice(0,8)){
    const x=rows.find(r=>r.key===s?.source)?.item
    if(!x||typeof s.title!=="string"||!s.title.trim()||typeof s.reason!=="string"||!s.reason.trim())continue
    if(typeof s.date!=="string"||!/^\d{4}-\d\d-\d\d$/.test(s.date)||s.date<today||s.date>dateKey(shift(first,horizon))||dateKey(parseDay(s.date))!==s.date)continue
    const clarify=(v:string)=>v.replace(/\bR\d+\b\s*(?:的\s*)?/g,id=>rows.find(r=>r.key===id.match(/R\d+/)?.[0])?.item.title||"").trim()
    const title=clarify(s.title).slice(0,100)
    // A scheduled task is already on the calendar. Keep preparation, not duplicates.
    if(["task","event","meeting"].includes(x.kind)&&x.date&&title===x.title&&x.date===s.date)continue
    if(!title||steps.some(t=>t.title===title&&(t.source===x.id||t.date===s.date)))continue
    if(["task","event","meeting"].includes(x.kind)&&x.status==="done")continue
    const timed=!(s.date===dateKey()&&today===dateKey()&&s.time<=new Date().toTimeString().slice(0,5))&&
      typeof s.time==="string"&&typeof s.endTime==="string"&&time.test(s.time)&&time.test(s.endTime)&&s.time<s.endTime
    const conflict=timed&&busyOn(calendar,steps,s.date).some(r=>overlaps(r,timeRange(s.time,s.endTime)))
    // Reasons are shown over several days. Never save relative dates from a generated explanation.
    const reason=clarify(s.reason).slice(0,160)
    const relative=/今天|今日|明天|明日|后天|昨天|昨日|本周|下周|这周|上周|月底|下月/
    const wait=x.kind==="task"&&x.status==="waiting"&&!!x.follow
    const date=wait&&Number.isFinite(nextContact(x,+first))?dateKey(new Date(nextContact(x,+first))):undefined
    if(wait&&(!date||date<today||date>dateKey(shift(first,horizon))||steps.some(t=>t.source===x.id)))continue
    const basis=wait?[x.contactTime||"09:00",x.dueOn?"约定 "+x.dueOn.slice(5).replace("-"," 月 ")+" 日回复":""].filter(Boolean).join(" · "):
      relative.test(reason)?(x.dueOn?"截止 "+x.dueOn:""):reason
    const slot={time:s.time,endTime:s.endTime}
    steps.push({source:x.id,rev:x.rev,title:wait?"跟进「"+x.title+"」":title,reason:basis,date:date||s.date,...(!wait&&timed?(conflict?{conflictTime:slot}:slot):{})})
    if(steps.length===(horizon>14?8:4))break
  }
  if(list.length&&!steps.length)throw Error("计划的来源或日期有误，请重新规划")
  return steps
}
function busyOn(items:Item[],steps:Step[],date:string):TimeRange[]{
  return [
    ...calendarBookings(items.filter(t=>t.date===date)),
    ...steps.filter(s=>!s.done&&!s.skipped&&s.time&&s.endTime&&s.date===date)
      .map(s=>timeRange(s.time!,s.endTime!))
  ].sort((a,b)=>a.start-b.start)
}
export const taskDeadline=(x:Item):string|undefined=>x.kind==="task"?(x.dueOn||x.through||x.date):undefined
export function planOptions(step:Step,source:Item,items:Item[],steps:Step[],now=new Date()){
  const deadline=taskDeadline(source)
  const late=!!deadline&&step.date>deadline
  const time=step.time||step.conflictTime?.time
  const endTime=step.endTime||step.conflictTime?.endTime
  if(!time||!endTime)return {deadline,late,conflict:false}
  const span=timeRange(time,endTime)
  const length=span.end-span.start
  const others=steps.filter(t=>t!==step)
  const calendar=live(items)
  const busy=busyOn(calendar,others,step.date)
  const conflict=busy.some(r=>overlaps(span,r))
  const fmt=(m:number)=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0")
  const find=(date:string,from:number,until:number)=>{
    if(date<dateKey(now)||length<=0)return
    const ranges=date===step.date?busy:busyOn(calendar,others,date)
    let start=Math.max(from,date===dateKey(now)?now.getHours()*60+now.getMinutes()+1:0)
    for(const r of ranges){
      if(r.start>=start+length)break
      start=Math.max(start,r.end)
    }
    if(start+length<=until)return {date,time:fmt(start),endTime:fmt(start+length)}
  }
  const earlier=late&&deadline
    ? find(deadline,span.start,1439)??find(deadline,8*60,span.start)
    : undefined
  const alternative=conflict?find(step.date,span.start,1439)??find(step.date,8*60,span.start):undefined
  return {deadline,late,conflict,earlier,alternative}
}
export function applyStep(step:Step,items:Item[],withTime:boolean,now=new Date(),approvedDeadline?:string){
  const x=live(items).find(t=>t.id===step.source)
  if(!x||x.rev!==step.rev||restricted(x,items)||step.date<dateKey(now)||step.done||step.skipped)throw Error("资料或日期已变化，请重新规划")
  if(["task","event","meeting"].includes(x.kind)&&x.status==="done")throw Error("这件事已经完成")
  if(x.plan?.needs?.some((n:{id:string})=>!items.some(t=>t.id===n.id&&t.status==="done"&&!t.deleted)))throw Error("先完成前置任务，再安排这一步")
  const pid=x.kind==="project"?x.id:x.projectId
  const task=x.kind==="task"&&x.status!=="done"?x:{...makeItem("task",step.title,pid),date:step.date,body:step.reason,origin:refOf(x),
    experimentId:x.kind==="experiment"&&!x.experimentId?x.id:x.experimentId,
    batchId:x.kind==="experiment"&&x.experimentId?x.id:x.batchId}
  if(task!==x&&items.some(t=>!t.deleted&&t.projectId===pid&&t.kind==="task"&&t.title===task.title))throw Error("已有同名任务")
  if(!withTime){
    if(task===x)throw Error("请直接打开原任务")
    return [task]
  }
  const due=taskDeadline(x)
  if(due&&step.date>due&&approvedDeadline!==due)throw Error("该时段晚于截止日 "+due+"，请提前安排或确认延后")
  if(!step.time||!step.endTime||step.endTime<=step.time||!(Date.parse(step.date+"T"+step.time)>now.getTime()))throw Error("请重新选择时间")
  const range=timeRange(step.time,step.endTime)
  if(busyOn(live(items),[],step.date).some(t=>overlaps(t,range)))throw Error("时段已有安排，请调整时间")
  const slot={...makeItem("event",step.title,pid),date:step.date,time:step.time,endTime:step.endTime,parentId:task.id,experimentId:task.experimentId,batchId:task.batchId,body:step.reason}
  return task===x?[slot]:[task,slot]
}

export function turnRefs(v:Exchange){
  return [...new Set([v.source8,...(v.ids||[]),...(v.refs8||[]).map(r=>r.id)].filter((id):id is string=>!!id))]
}
export function savedThreads(ws:string|undefined,pid?:string){
  if(!read(groupKey(ws,"history"),true)||!read(dotsKey(ws,"recall",pid),true))return []
  return read<Thread[]>(groupKey(ws,"chat."+(pid||"all"))+".list8",[])
}
export function recall(threads:Thread[],current:string,q:string,visible:Item[]){
  const blocked=new Set(visible.filter(t=>t.deleted||t.archived||t.restricted||t.inactive).map(t=>t.id))
  const ids=new Map(visible.filter(x=>!blocked.has(x.id)&&!blocked.has(x.projectId||"")).map(x=>[x.id,x]))
  const terms=(s:string)=>new Set([...(s.toLowerCase().match(/[a-z0-9]+/g)||[]),...Array.from(s.matchAll(/(?=([\u3400-\u9fff]{2}))/g),m=>m[1])])
  const keys=terms(q)
  const resume=/我回来了|上次|上回|之前|此前|继续|接着|上个会话|昨天|前面|刚才|那份|前次|resume|previous/i.test(q)
  const matches=threads.filter(t=>t.id!==current).flatMap(t=>t.turns.map((v,i)=>{
    const refs=turnRefs(v)
    if(refs.some(id=>!ids.has(id)))return
    const query=[v.q,...(v.supplements||[])].join(" ")
    const words=terms(query+" "+v.text.slice(0,500))
    const matched=[...words].filter(k=>keys.has(k)).length
    const exact=[...keys].some(k=>/^[a-z0-9]{4,}$/.test(k)&&words.has(k))
    const matchesQuery=resume||matched>=2||exact
    const latest=refs.slice(0,4).map(id=>{const x=ids.get(id)!
      return {title:x.title.slice(0,60),status:x.status,date:x.date,time:x.time,due:x.dueOn,rev:x.rev}
    })
    const at=v.at92||t.at||0
    const correction=/更正|改为|改成|调整为|推迟到|作废|取消|以此为准/.test(query)
    return {matchesQuery,correction,thread:t.id,latest,session:t.name||t.turns[0]?.q.slice(0,48),query:query.slice(0,300),answer:v.text.slice(0,480),refs,score:Math.min(matched,12)+(correction&&matched>=2?2:0),at,i}
  })).filter((x):x is NonNullable<typeof x>=>!!x)
  // A short correction may share no words with the original query. Resolve by record.
  const recent=(a:typeof matches[number],b:typeof matches[number])=>b.at-a.at||b.i-a.i
  const sorted=matches.filter(m=>m.matchesQuery).sort((a,b)=>b.score-a.score||recent(a,b))
  // A short exchange must not drown out other relevant sessions.
  const best=[...new Set([...sorted.filter((x,i)=>sorted.findIndex(y=>y.thread===x.thread)===i).slice(0,3),...sorted])].slice(0,5)
  const updates=matches.filter(m=>m.correction&&!best.includes(m)&&best.some(hit=>m.at>hit.at&&hit.refs.some(id=>m.refs.includes(id))))
  return [...best,...updates].sort(recent).slice(0,5).map(({matchesQuery,correction,thread,...entry})=>entry)
}
export function prior(ws:string|undefined,pid:string|undefined,current:string,q:string,visible:Item[]){
  return recall(savedThreads(ws,pid),current,q,visible)
}

export function quietUntil(ms:number,quiet:boolean){
  if(!quiet)return ms
  const date=new Date(ms),hour=date.getHours()
  if(hour>=8&&hour<22)return ms
  if(hour>=22)date.setDate(date.getDate()+1)
  date.setHours(8,0,0,0)
  return +date
}
export function scheduleTimes(items:Item[],memories:Memo[],now=Date.now(),quiet=false){
  const rows=live(items)
  const projects=new Set(rows.filter(t=>t.kind==="project").map(t=>t.id))
  const times=new Set<number>()
  const push=(ms:number)=>{if(ms>now&&Number.isFinite(ms))times.add(Math.floor(ms/1000))}
  for(const t of rows) {
    for(const n of pendingNotices(t.follow?{...t,follow:undefined}:t))push(n.at)
    if(t.follow&&t.status!=="done"&&(!t.cadence10||t.status==="waiting")){
      const at=nextContact(t,now)
      const first=quietUntil(at,quiet)
      if(first>now)push(first)
      if(t.cadence10&&Number.isFinite(at)){
        // Schedule beyond today even when the current occurrence already passed.
        let cursor=new Date(at)
        for(let i=0;i<8;i++){
          cursor.setDate(cursor.getDate()+Math.max(1,Math.floor(Number(t.cadence10)||1)))
          const later=nextContact(t,+cursor)
          if(later>at)push(quietUntil(later,quiet))
        }
      }
    }
    if(t.kind==="task"&&!t.dueOn&&t.status!=="done"&&(t.through||t.date)&&!t.remindAt&&t.lead==null&&!t.follow)
      push(Date.parse((t.through||t.date)+"T"+(t.time||"09:00")))
  }
  for(const m of memories)if(!m.read&&m.day&&(!m.project||projects.has(m.project)))push(memoAt(m))
  return [...times].sort((a,b)=>a-b).slice(0,512)
}
