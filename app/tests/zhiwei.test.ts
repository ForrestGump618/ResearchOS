import {describe,it,expect,vi,afterEach} from "vitest"
import {makeItem,Item} from "../src/model"
import {contactFromRequest} from "../src/agent/workspace11"
import {parsePlan,preferenceStamp,planningPrefs,roadmap,planStamp,review,scheduleTimes,packet,applyStep,quietUntil,recall,prior,dotsKey} from "../src/agent/dots"
import {recentChanges,changesSince,chronicle,checkIn,recap,recurringTopics} from "../src/agent/zhiwei"
import {key6,read6,Memo,brief} from "../src/agent/pulse"
import {groupKey} from "../src/agent/runtime"
import {services} from "../src/agent/services"
import {requestedService} from "../src/agent/intent9"
import {modeAllowed} from "../src/agent/graph"

const day="2026-12-28", now=new Date(day+"T11:00")
const yesterday=+new Date("2026-12-27T12:00")
const project={...makeItem("project","队列"),id:"p",updatedAt:now.toISOString()}
const item=(k:string,t:string,v:Partial<Item>={})=>({...makeItem(k,t,project.id),updatedAt:now.toISOString(),rev:2,...v})
const task=item("task","核对评分",{status:"waiting",waitingFor:"小林",follow:day,contactTime:"10:30"})
const threads=[{id:"old",turns:[{at92:yesterday,q:"随访编码 ABCD",text:"按编号",ids:[task.id]}]}]
const rows=[project,task]
function setup(){
 const data=new Map<string,string>()
 vi.stubGlobal("localStorage",{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)})
 vi.stubGlobal("window",{dispatchEvent:vi.fn()})
 const put=(k:string,v:unknown)=>data.set(k,JSON.stringify(v))
 put(groupKey("ws","chat.p")+".list8",threads)
 return put
}
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers()})
describe("Milo · 项目足迹",()=>{
 it("最近七个本地日，区分修订及完成，跨月仅在长视图出现",()=>{
   const done=item("task","已结题",{status:"done",completedAt:"2026-12-16T11:00"})
   const lines=chronicle([...rows,done],threads,"p",7,now)
   expect(lines.map(x=>x.label)).toEqual(["任务","对话"])
   expect(recap(chronicle([...rows,done],threads,"p",30,now)).count).toMatchObject({"已完成":1})
 })
 it("屏蔽已移除、其他项目、受限和归档的记录以及引用它们的对话",()=>{
   for(const delta of [{restricted:true},{archived:true},{deleted:true},{projectId:"p2"}]){
     expect(chronicle([project,{...task,...delta}],threads,"p",7,now)).toEqual([])
   }
   expect(chronicle([{...project,restricted:true},task],threads,"p",7,now)).toEqual([])
 })
 it("日期和来源有效，昨天的话题才能成为回访",()=>{
   const lines=chronicle(rows,threads,"p",7,now)
   expect(checkIn([],lines,{},now)?.source?.id).toBe(task.id)
   expect(checkIn([],lines,{[lines[1].key]:day},now)).toBeUndefined()
   expect(checkIn([],chronicle([project,{...task,status:"done"}],threads,"p",7,now),{},now)).toBeUndefined()
 })
 it("同一会话的追问不算两次，跨会话关注可追溯",()=>{
   const first={...threads[0],turns:[threads[0].turns[0],threads[0].turns[0]]}
   expect(recurringTopics(chronicle(rows,[first],"p",7,now))).toEqual([])
   const lines=chronicle(rows,[first,{...threads[0],id:"more"}],"p",7,now)
   expect(recurringTopics(lines)).toEqual([{source:task,n:2}])
   expect(checkIn([],lines,{},now)?.question).toContain("2 次")
   expect(recap(lines).recurring[0].sessions).toBe(2)
 })
 it("到了约定时间才问，按天静默、完成后停止",()=>{
   const r=review(rows,"p",day)
   expect(checkIn(r,[],{},new Date(day+"T10:00"))).toBeUndefined()
   expect(checkIn(r,[],{},now)?.question).toContain("小林")
   expect(checkIn(r,[],{[r[0].key]:day},now)).toBeUndefined()
   expect(review([project,{...task,status:"done"}],"p",day)).toEqual([])
 })
 it("项目回顾工具尊重跨会话开关、当前会话和仅引用模式",async()=>{
   const put=setup()
   vi.useFakeTimers();vi.setSystemTime(now)
   const run=(thread="current",only=false)=>services("ws",project,[],()=>{},undefined,undefined,undefined,undefined,rows,thread,only).run({name:"project_chronicle",arguments:{days:"7"}})
   expect(JSON.stringify(await run())).toContain("ABCD")
   expect(JSON.stringify(await run("old"))).not.toContain("ABCD")
   await expect(run("current",true)).rejects.toThrow()
   put(dotsKey("ws","recall","p"),false)
   expect(JSON.stringify(await run())).not.toContain("ABCD")
   expect(prior("ws","p","abc","上次",rows)).toEqual([])
 })
 it("通过英文代号找到原记录和省略主题的最新更正",()=>{
   const corrections=[{id:"fix",turns:[{q:"更正一下",text:"日期改为下周",ids:[task.id],at92:+now}]}]
   const hits=recall([...threads,...corrections],"today","ABCD",rows)
   expect(hits.map(x=>x.answer)).toEqual(["日期改为下周","按编号"])
 })
 it("偏好更正原位写入，保留固定状态与其他提醒",async()=>{
   const put=setup(),k=key6("ws","memory")
   const memo={id:"pref",project:"p",text:"星期五",pinned:true,include:true}
   put(k,[memo,{id:"alarm",day,text:"出门",project:"p"}])
   const s=services("ws",project,[],()=>{},undefined,undefined,undefined,undefined,rows)
   const update=(id:string)=>s.run({name:"memory_update",arguments:{id,text:"星期四"}})
   await expect(update("alarm")).rejects.toThrow()
   await update("pref")
   expect(read6<Memo>(k)[0].text).toBe("星期五")
   s.finish()
   expect(read6<Memo>(k)).toMatchObject([{...memo,text:"星期四"},{id:"alarm",day}])
   await update("pref");put(k,[{...memo,text:"星期六"}])
   expect(()=>s.finish()).toThrow()
 })
 it("无明确修改意图、只读或否定时不更正记忆",()=>{
   expect(requestedService("memory_update","把整理时间的偏好改成周二")).toBe(true)
   for(const prompt of ["我偏好什么","不要改我的偏好","更正任务"])expect(requestedService("memory_update",prompt)).toBe(false)
   expect(modeAllowed("询问","memory_update")).toBe(false)
   expect(modeAllowed("询问","project_chronicle")).toBe(true)
 })
})
describe("Milo · 时间与关联",()=>{
 it("同一父任务的同时间投影去重，冲突识别直接排时的任务",()=>{
   const a=item("task","准备",{date:day,time:"09:00",endTime:"10:00"})
   const b=item("event","准备",{date:day,time:"09:00",endTime:"10:00",parentId:a.id})
   const other=item("task","组会",{date:day,time:"09:30",endTime:"09:55"})
   const reviewOf=(items:Item[])=>review([project,...items],"p",day).filter(x=>x.label==="时间冲突")
   expect(reviewOf([a,b])).toHaveLength(0)
   expect(reviewOf([a,b,other])).toHaveLength(1)
   expect(reviewOf([a,other])).toHaveLength(1)
 })
 it("晚间自动跟进合并到次晨，主动指定的时刻不推迟",()=>{
   const at=+new Date(day+"T23:15")
   const wake=Date.parse("2026-12-29T08:00")
   expect(quietUntil(at,true)).toBe(wake)
   expect(quietUntil(wake,true)).toBe(wake)
   expect(scheduleTimes([project,{...task,contactTime:"23:15"}],[{id:"m",day,text:"飞行",time:"23:15"}],+now,true)).toEqual([at/1000,wake/1000])
 })
 it("有明确时间的任务按原时刻提醒，提前量替代整点",()=>{
   const t=item("task","会议",{date:day,time:"14:30"})
   expect(scheduleTimes([project,t],[],+new Date(day+"T07:30"))).toEqual([Date.parse(day+"T14:30")/1000])
   expect(scheduleTimes([project,{...t,lead:15}],[],+new Date(day+"T07:30"))).toEqual([Date.parse(day+"T14:15")/1000])
 })
 it("重复提醒越过已过去的时刻，周末顺延，已完成后移除",()=>{
   const t={...task,cadence10:3,weekdays10:true}
   const times=scheduleTimes([project,t],[],+now)
   expect(times[0]).toBe(Date.parse("2026-12-31T10:30")/1000)
   expect(times[1]).toBe(Date.parse("2027-01-04T10:30")/1000)
   expect(scheduleTimes([project,{...t,status:"done"}],[],+now)).toEqual([])
   expect(brief([project,{...t,follow:"2026-12-27"}],"p","2026-12-27").due).toHaveLength(0)
 })
 it("批次进规划，生成任务与日程继承原实验及批次",()=>{
   const e=item("experiment","复核")
   const b=item("experiment","批次甲",{experimentId:e.id})
   const pool=[project,e,b]
   expect(packet(pool,"p",day).find(x=>x.item.id===b.id)?.info.experiment).toBe("复核")
   const created=applyStep({source:b.id,rev:2,title:"复查",date:day,time:"14:00",endTime:"15:00",reason:"对照记录"},pool,true,now)
   expect(created).toHaveLength(2)
   for(const x of created)expect(x).toMatchObject({projectId:"p",experimentId:e.id,batchId:b.id})
 })
})

describe("Milo · 跨会话跟进",()=>{
 const memory:Memo[]=[{id:"focus",project:"p",text:"评分表",target:task.id,rev:1},
   {id:"old",project:"p",text:"周五",include:true,at:1},
   {id:"current",project:"p",text:"下周",include:true,at:2,pinned:true},
   {id:"personal",project:"other",text:"SECRET",include:true,at:3},
   {id:"hidden",project:"p",text:"HIDDEN",include:false,at:4}]
 it("按项目回看已关注的版本，不混入受限或其他项目",()=>{
   expect(changesSince(rows,memory,"p")[0]).toMatchObject({from:1,to:2})
   expect(changesSince(rows,memory,"other")).toEqual([])
   expect(changesSince([project,{...task,restricted:true}],memory,"p")).toEqual([])
   expect(changesSince(rows,[{...memory[0],rev:2}],"p")).toEqual([])
 })
 it("只有相关问题才带入现状，关闭跟进后不再显示等待",()=>{
   expect(recentChanges(rows,memory,"p","润色这一段",now)).toBeUndefined()
   const facts=recentChanges(rows,memory,"p","还有谁要联系？",now)!
   expect(facts.waiting[0]).toMatchObject({person:"小林",next:day,time:"10:30"})
   expect(JSON.stringify(facts)).not.toMatch(/SECRET|HIDDEN/)
   const done=recentChanges([project,{...task,status:"done",completedAt:now.toISOString()}],memory,"p","最新进展",now)!
   expect(done.waiting).toEqual([])
   expect(done.closed).toEqual(["核对评分"])
 })
 it("更正偏好后旧计划失效，未共享偏好不污染规划",()=>{
   const old=preferenceStamp(memory,"p")
   expect(planningPrefs(memory,"p").map(m=>m.id)).toEqual(["current","old"])
   expect(preferenceStamp(memory.map(m=>m.id==="old"?{...m,at:10}:m),"p")).not.toBe(old)
   expect(preferenceStamp(memory.slice(1,3),"p")).toBe(old)
   expect(planStamp([],[],"p",memory)).not.toContain("周五")
 })
 it("略过的建议不出现在计划查询中，且不可执行",()=>{
   const step={source:task.id,rev:2,date:day,title:"复核",reason:"",skipped:true}
   const plan={at:+now,stamp:"",steps:[step],model:"test"}
   expect(roadmap(plan,rows,"p",day)).toEqual([])
   expect(()=>applyStep(step,rows,false,now)).toThrow()
   const done:Item[]=[project,{...task,status:"done"}]
   expect(roadmap({...plan,steps:[{...step,skipped:false}]},done,"p",day)[0].state).toBe("已完成")
 })
 it("会话里有很多近似提问时，仍保留跨会话依据",()=>{
   const many=Array.from({length:8},(_,i)=>({q:"评分编号复核",text:"前因 "+i,at92:i+50}))
   const old={id:"prev",turns:[{q:"评分编号",text:"评分编号来源",at92:1}]}
   const result=recall([{id:"new",turns:many},old],"current","评分编号复核",rows)
   expect(result).toHaveLength(5)
   expect(result.some(t=>t.answer==="评分编号来源")).toBe(true)
 })
})

it("从明确称呼补足联系人，普通指代不当作姓名",()=>{
 expect(contactFromRequest("收齐字典这件事在等小岑回复。")).toBe("小岑")
 expect(contactFromRequest("还在等对方回复")).toBeUndefined()
 expect(contactFromRequest("小岑说过两天给我")).toBeUndefined()
})
it("跟进的时刻取实际约定，去掉无依据的相对日期和已经排好的同名日程",()=>{
 const p=packet(rows,"p",day)
 const source=p.find(r=>r.item.id===task.id)!.key
 const sample={date:"2026-12-30",title:"确认字典",source,reason:"明天就到期了",time:"12:00",endTime:"12:30"}
 const s=parsePlan(JSON.stringify([sample]),p,day)
 expect(s[0].date).toBe(day)
 expect(s[0].reason).toContain("10:30")
 expect(s[0].time).toBeUndefined()
 const meeting=item("task","组会",{date:day,time:"15:00"})
 const list=packet([project,meeting],"p",day)
 expect(()=>parsePlan(JSON.stringify([{...sample,source:list.find(t=>t.item.id===meeting.id)!.key,title:"组会",date:day}]),list,day)).toThrow()
})
