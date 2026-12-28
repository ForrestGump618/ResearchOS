import {describe,expect,it} from "vitest"
import {isReadRequest,requestedService,relevantMemory,checkSlotDay} from "../src/agent/intent9"
import {makeItem} from "../src/model"
import {normalize} from "../src/tasks"
import {brief,pendingMemo} from "../src/agent/pulse"
import {phase,setPhase} from "../src/studio"
import {specs} from "../src/commands"
import {schedule} from "../src/timeline"

describe("工作台 0.9",()=>{
  it("明确只读时不写入，普通操作无需选择模式",()=>{
    expect(isReadRequest("只读，检查我的文稿")).toBe(true)
    expect(isReadRequest("检查表格，不要新增记录")).toBe(true)
    expect(isReadRequest("把结果写入文稿")).toBe(false)
  })
  it("用请求当天的本地日期核对单一时段，跨年和多日期分开处理",()=>{
    const now=new Date(2026,11,31,23,58)
    const phrase="明天上午九点到十点安排反馈会"
    expect(()=>checkSlotDay(phrase,"task_slot",{date:"2026-12-31"},now)).toThrow("2027-01-01")
    expect(()=>checkSlotDay(phrase,"task_slot",{date:"2027-01-01"},now)).not.toThrow()
    expect(()=>checkSlotDay(phrase+"，后天下午开组会","task_slot",{date:"2027-01-02"},now)).not.toThrow()
  })
  it("记忆引用与登记分开",()=>{
    expect(requestedService("memory_save","按我记住的偏好报告")).toBe(false)
    expect(requestedService("memory_save","请记住我喜欢短句")).toBe(true)
    expect(requestedService("memory_save","不用记住这个")).toBe(false)
    expect(requestedService("watch_publications","在 PubMed 查睡眠研究")).toBe(false)
    expect(requestedService("watch_publications","持续关注睡眠研究")).toBe(true)
  })
  it("优先引用相关偏好，排除提醒和未选记忆",()=>{
    const rows=[...Array.from({length:6},(_,i)=>({text:"通用偏好"+i,include:true})),{text:"评分按人计算",include:true},{text:"评分提醒",day:"2030-02-01",include:true},{text:"私人评分",include:false}]
    const refs=relevantMemory(rows,"评分如何计算")
    expect(refs.map(t=>t.text)).toEqual(["评分按人计算","通用偏好0","通用偏好1","通用偏好2","通用偏好3"])
  })
  it("旧记录保留引用、正文与任务状态",()=>{
    const x=makeItem("experiment","历史工作")
    x.body="已有记录"
    const y=normalize(x)
    expect(y).toMatchObject({id:x.id,kind:"task",body:x.body})
    expect(phase(y)).toBe("待办")
    expect(phase({...y,...setPhase("已完成")})).toBe("已完成")
    expect(phase({...y,...setPhase("待查")})).toBe("待查")
    expect(normalize(y)).toBe(y)
    expect(Object.keys(specs).filter(n=>n.startsWith("experiment_"))).toEqual([])
  })
  it("到期只列有效任务，推迟后按新日期触发",()=>{
    const x=makeItem("task","核对")
    const today="2026-05-06"
    x.date=today
    const p={...makeItem("project","旧课题"),archived:true}
    const list=brief([x,p,{...x,id:"other",projectId:p.id},{...x,status:"done"}],undefined,today)
    expect(list.due).toEqual([x])
    const m={id:"1",text:"复查",day:"2026-05-07"}
    expect(pendingMemo(m,[],today)).toBe(false)
    expect(pendingMemo(m,[],m.day)).toBe(true)
    expect(pendingMemo({...m,read:true},[],m.day)).toBe(false)
  })
  it("可排待办，不覆盖已开始的时间",()=>{
    const x=makeItem("task","检查资料")
    const y=schedule(x,"2026-05-07","2026-05-09",[x])
    expect(y.through).toBe("2026-05-09")
    expect(()=>schedule({...y,status:"doing"},"2026-05-10","2026-05-11",[y])).toThrow()
  })
})
