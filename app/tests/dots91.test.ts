import {describe,it,expect} from "vitest"
import {makeItem,Item} from "../src/model"
import {roadmap,duePlan,planStamp,review,live,applyStep,packet,scheduleTimes,recall,parsePlan} from "../src/agent/dots"
import {mergeWatch,unreadHits,unreadStamp,pendingMemo,dueWatch} from "../src/agent/pulse"
import {requestedService} from "../src/agent/intent9"

const date="2026-12-28"
const now=new Date(2026,11,28,8,0)
const project={...makeItem("project","随访研究"),rev:1,updatedAt:"2026-12-11"}
const item=(kind:string,title:string,body:Partial<Item>={})=>({...makeItem(kind,title,project.id),rev:1,...body})
const t=item("task","病例回访",{date})
const event=item("event","讨论",{date,time:"09:30",endTime:"10:30",lead:15})
const task=item("task","校对",{plan:{needs:[{id:t.id,gate:"done"}]}})
const rows=[project,t,task,event]
describe("DOTS",()=>{
 it("按课题隔离归档及撤回的内容",()=>{
   expect(live([{...project,archived:true},task])).toEqual([])
   expect(packet([{...project,restricted:true},task])).toEqual([])
   expect(packet(rows,"unrelated")).toEqual([])
 })
 it("核对近期活动、依赖和相交时段",()=>{
   const all=review([...rows,item("event","交接",{date,time:"09:45",endTime:"10:00"}),item("event","报告",{date,time:"10:30",endTime:"10:55"})],project.id,date)
   expect(all[0].label).toBe("时间冲突")
   expect(all.filter(x=>x.label==="时间冲突")).toHaveLength(1)
   expect(all.some(x=>x.label==="等待前置")).toBe(true)
   expect(all.some(x=>x.label==="今日到期")).toBe(true)
 })
 it("忽略已完成任务；项目长时间无变化时跟进",()=>{
   const list=review([project,{...t,updatedAt:"2026-12-19",status:"done"}],project.id,date)
   expect(list.map(x=>x.label)).toEqual(["一周未更新"])
 })
 it("同一时刻只提醒一次；提前量和推迟独立",()=>{
   const times=scheduleTimes([...rows,{...event,id:"e2"}],[{id:"a",text:"讨论",day:date,time:"09:15"}],now.getTime())
   expect(times).toEqual(["09:00","09:15"].map(k=>Date.parse(date+"T"+k)/1000))
   expect(scheduleTimes([{...project,archived:true},event],[],now.getTime())).toEqual([])
 })
 it("关注版本更新只在有变化时提示",()=>{
   const m={id:"m",text:t.title,rev:t.rev,target:t.id,project:project.id}
   expect(pendingMemo(m,rows,date)).toBe(false)
   expect(pendingMemo(m,[project,{...t,rev:2}],date)).toBe(true)
   expect(pendingMemo({...m,project:undefined},rows,date)).toBe(false)
 })
 it("历史资料只引用当前可见且未被移除的会话",()=>{
   const turn={q:"数据编号",text:"BK91",ids:[t.id]}
   const threads=[{id:"1",turns:[turn]},{id:"2",turns:[{...turn,text:"旧版本",ids:["gone"]}]}]
   expect(recall(threads,"3","上回说的编号",rows).map(r=>r.answer)).toEqual(["BK91"])
   expect(recall(threads,"1","继续",rows)).toEqual([])
   expect(recall(threads,"3","今天天气",rows)).toEqual([])
 })
 it("拒绝无来源计划，不覆盖已排时段",()=>{
   const p=packet(rows,project.id,date)
   const input={title:"回访",reason:"待办",date,time:"10:00",endTime:"11:00"}
   expect(()=>parsePlan(JSON.stringify([input]),p,date)).toThrow()
   const [step]=parsePlan(JSON.stringify([{...input,source:p[0].key}]),p,date)
   expect(step.time).toBeUndefined()
   expect(()=>applyStep({...step,...input},rows,true,now)).toThrow()
 })
 it("给现有任务安排子日程；版本变化后拒绝写入",()=>{
   const step={source:t.id,rev:1,title:"提醒",reason:"今日",date,time:"11:00",endTime:"12:00"}
   expect(applyStep(step,rows,true,now)).toMatchObject([{parentId:t.id,projectId:project.id}])
   expect(()=>applyStep({...step,rev:0},rows,true,now)).toThrow()
 })
 it("自然语言可以订阅或停止，检索失败后等待重试",()=>{
   expect(requestedService("reminder_set","帮我忘记先写编号的偏好，明天的提醒保留。")).toBe(false)
   expect(requestedService("memory_save","明天上午十点提醒我清点目录。")).toBe(false)
   expect(requestedService("reminder_set","明天上午十点提醒我清点目录。")).toBe(true)
   expect(requestedService("watch_publications","每天帮我看看有没有新的睡眠研究。")).toBe(true)
   expect(requestedService("watch_publications","帮我找两篇睡眠研究")).toBe(false)
   expect(dueWatch({id:"p",feeds:["PubMed"],daily:true,query:"sleep",hidden:[],hits:[],retryAfter:Date.now()+50000})).toBe(false)
 })
})

describe("0.9.2 连续跟进",()=>{
 const hit=(id:string)=>({id,title:"论文"+id,source:"PubMed",pmid:id,type:"article",via:["PubMed"]})
 const watch={id:"w",query:"a",feeds:["PubMed"],daily:true,hidden:[],hits:[hit("1"),hit("2")],unseen:0}
 it("文献刷新按标识去重，先来的旧文献不会挤掉未读项",()=>{
   const next={...watch,...mergeWatch(watch,[hit("1"),hit("3"),hit("3")])}
   expect(unreadHits(next).map(x=>x.id)).toEqual(["3"])
   expect(next.unseen).toBe(1)
   const other={...next,...mergeWatch(next,[hit("2"),hit("1"),hit("3")])}
   expect(unreadStamp(next)).toEqual(unreadStamp(other))
   expect(planStamp([], [watch])).not.toBe(planStamp([],[next]))
   expect(planStamp([], [watch],"foreign")).toBe(planStamp([],[next],"foreign"))
 })
 it("同一天冷却，跨天后重新检查",()=>{
   const plan={stamp:"a",at:now.getTime(),steps:[],horizon:90,model:"test"}
   expect(duePlan(plan,"b",90,plan.at+60000)).toBe(false)
   expect(duePlan(plan,"b",90,plan.at+14400000)).toBe(true)
   expect(duePlan(plan,"a",90,plan.at+14400000)).toBe(false)
   expect(duePlan(plan,"a",90,plan.at+86400000)).toBe(true)
 })
 it("季度里程碑按周期校验且同批计划避免交叠",()=>{
   const p=packet(rows,project.id,date)
   const x={source:p.find(r=>r.item.id===t.id)!.key,date:"2027-02-01",reason:"回访",title:"阶段小结",time:"14:00",endTime:"15:00"}
   const s=JSON.stringify([x,{...x,title:"核查",time:"14:30"}])
   expect(()=>parsePlan(s,p,date,30)).toThrow()
   expect(parsePlan(s,p,date,90).map(t=>t.time)).toEqual(["14:00",undefined])
 })
 it("计划回查使用调整后的真实日期，归档时隐藏",()=>{
   const plan={stamp:"",at:0,model:"test",steps:[{title:t.title,source:t.id,rev:t.rev,date,reason:"",done:event.id}]}
   expect(roadmap(plan,[project,t,{...event,date:"2027-01-10"}],project.id,date)[0].date).toBe("2027-01-10")
   expect(roadmap(plan,[{...project,archived:true},t,event],project.id,date)).toEqual([])
 })
 it("完成或受限的任务不会按旧建议写入",()=>{
   const step={source:t.id,rev:1,title:"核对",reason:"",date,time:"14:00",endTime:"15:00"}
   for(const change of [{status:"done" as const},{restricted:true}])expect(()=>applyStep(step,[project,{...t,...change}],true,now)).toThrow()
 })
 it("提醒随日程移动，原时刻撤销",()=>{
   const next={...event,time:"11:00",endTime:"12:00"}
   expect(scheduleTimes([project,next],[],now.getTime())).toEqual([Date.parse(date+"T10:45")/1000])
   expect(scheduleTimes([project,{...next,status:"done"}],[],now.getTime())).toEqual([])
 })
 it("已排日程的任务不再提示待安排",()=>{
   expect(review([project,{...t,date:undefined},{...event,parentId:t.id}],project.id,date).some(x=>x.label==="待安排")).toBe(false)
 })
 it("最新更正排在原说法之前，并携带当前记录",()=>{
   const a={q:"随访编号",text:"MO-308",ids:[t.id],at92:1}
   const b={...a,q:"随访编号更正",text:"MO-412",at92:2}
   const hits=recall([{id:"1",turns:[a,b]}],"2","上回的随访编号？",[project,{...t,rev:2}])
   expect(hits.map(t=>t.answer)).toEqual(["MO-412","MO-308"])
   expect(hits[0].latest[0].rev).toBe(2)
 })
})
