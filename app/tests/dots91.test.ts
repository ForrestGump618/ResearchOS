import {describe,it,expect} from "vitest"
import {makeItem,Item} from "../src/model"
import {review,live,applyStep,packet,scheduleTimes,recall,parsePlan} from "../src/agent/dots"
import {pendingMemo,dueWatch} from "../src/agent/pulse"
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
