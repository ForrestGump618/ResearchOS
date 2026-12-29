import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"
import {createElement} from "react"
import {renderToStaticMarkup} from "react-dom/server"
import {makeItem, occupied, type Item} from "../src/model"
import type {Actions} from "../src/types"
import {applyStep, dotsKey, duePlan, packet, parsePlan, planOptions, planStamp, recordAccepted,
  review, scheduleTimes, type Plan, type Step} from "../src/agent/dots"
import {DotsPanel, type useDots} from "../src/agent/DotsPanel"
import {checkIn} from "../src/agent/zhiwei"
import {acknowledgeMemo, brief, ignoreHit, mergeWatch, pendingMemo, scan,
  type Hit, type Memo, type Watch} from "../src/agent/pulse"
import {due, evaluate, stamp, type Trigger} from "../src/agent/scheduler"

const today = "2027-01-04", tomorrow = "2027-01-05"
const now = new Date(today + "T08:30")
const at = (time:string) => Date.parse(today + "T" + time)
const project = {...makeItem("project","课题"), id:"p", rev:1, updatedAt:now.toISOString()}
const item = (kind:string,title:string,props:Partial<Item>={}):Item => ({
  ...makeItem(kind,title,project.id),rev:1,updatedAt:now.toISOString(),...props,
})
const slot = {date:tomorrow,time:"10:15",endTime:"10:45"}
const meeting = item("meeting","组会",{date:tomorrow,time:"10:00",endTime:"11:00"})
const task = item("task","核对样本",{dueOn:today})
const step:Step = {source:task.id,rev:1,title:"核对登记表",reason:"会前准备",...slot}
const items = [project,task,meeting]
const snapshot = (rows:Item[]) => planStamp(packet(rows,project.id),[],project.id)
const makePlan = (rows:Item[],s:Step):Plan => ({stamp:snapshot(rows),at:+now,steps:[s],model:"fixture"})

beforeEach(()=>{
  vi.useFakeTimers()
  vi.setSystemTime(now)
})
afterEach(()=>{
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("Milo 1.0 · 日历和阶段计划",()=>{
  it("M01 日历、近况、解析、保存共用半开区间，识别会议，11:00 可接续",()=>{
    const event=item("event","复核",slot)
    expect(occupied([meeting,event])).toEqual({total:60,overlap:true})
    expect(review([...items,event]).find(r=>r.label==="时间冲突")?.title).toBe("组会 · 复核")
    const rows=packet(items)
    const advice=JSON.stringify([{...step,source:rows.find(r=>r.item.id===task.id)!.key}])
    const [parsed]=parsePlan(advice,rows)
    expect(parsed.time).toBeUndefined()
    expect(parsed.conflictTime).toEqual({time:"10:15",endTime:"10:45"})
    const {alternative}=planOptions(parsed,task,items,[parsed])
    expect(alternative).toEqual({date:tomorrow,time:"11:00",endTime:"11:30"})
    expect(()=>applyStep(step,items,true,now,today)).toThrow("已有安排")
    const [saved]=applyStep({...step,...alternative},items,true,now,today)
    expect(occupied([meeting,saved])).toEqual({total:90,overlap:false})
    expect(review([...items,saved]).some(r=>r.label==="时间冲突")).toBe(false)
  })
  it("M01 限制资料只在本地避让，已完成或已回收的会议不占用时段",()=>{
    const calendar=[project,task,{...meeting,restricted:true}]
    const p=packet(calendar)
    expect(p.some(r=>r.item.id===meeting.id)).toBe(false)
    const reply=JSON.stringify([{...step,source:p.find(r=>r.item.id===task.id)!.key}])
    const [parsed]=parsePlan(reply,p,today,14,calendar)
    expect(JSON.stringify(parsed)).not.toContain("组会")
    expect(parsed.time).toBeUndefined()
    for(const update of [{deleted:true},{status:"done" as const},{archived:true}]){
      expect(planOptions(parsed,task,[project,task,{...meeting,...update}],[parsed]).conflict).toBe(false)
    }
  })
  it("M02 晚于截止日须明确接受，旧确认不能覆盖调整后的截止日期",()=>{
    const pool=[project,task]
    const options=planOptions(step,task,pool,[step])
    expect(options).toMatchObject({late:true,deadline:today,earlier:{...slot,date:today}})
    expect(()=>applyStep(step,pool,true)).toThrow("晚于截止日")
    expect(()=>applyStep(step,[project,{...task,dueOn:"2027-01-03"}],true,now,today)).toThrow("晚于截止日")
    expect(applyStep({...step,...options.earlier},pool,true)[0].date).toBe(today)
    expect(applyStep(step,pool,true,now,today)[0].date).toBe(tomorrow)
  })
  it("M01/M02 界面允许提前或明确延后，冲突时隐藏原排入键",()=>{
    const plan=makePlan(items,step)
    vi.stubGlobal("localStorage",{getItem:(k:string)=>k===dotsKey("ws","plan","p")?JSON.stringify(plan):null})
    const view=renderToStaticMarkup(createElement(DotsPanel,{
      a:{items,ws:"ws",projects:[project]} as Actions, project,
      dots:{running:"",problem:"",proactive:false} as ReturnType<typeof useDots>,
      journal:false,close:()=>{},remember:()=>{},
    }))
    expect(view).toContain("截止 "+today)
    expect(view).toContain("备选 11:00–11:30")
    expect(view).toContain("提前至 "+today)
    expect(view).toContain("确认延后至 "+tomorrow+" 11:00")
    expect(view).not.toContain("排入日历")
  })
  it("U09 自己接受建议后同步计划版本，外部编辑和旧失效状态保留",()=>{
    const plan=makePlan(items,step)
    const saved=item("event","核对登记表",{...slot,date:today,parentId:task.id})
    const next=recordAccepted(plan,0,items,[saved],[],project.id)
    expect(next.stamp).toBe(snapshot([saved,...items]))
    expect(next.steps[0].done).toBe(saved.id)
    const changed=[project,task,{...meeting,rev:2}]
    expect(next.stamp).not.toBe(snapshot([saved,...changed]))
    expect(recordAccepted(plan,0,changed,[saved],[],project.id).stamp).toBe(plan.stamp)
  })
})

describe("Milo 1.0 · 时钟、关注和自动化",()=>{
  it("M03 旧记录无时间与显式 09:00 的到期时刻相同，已阅撤销队列",()=>{
    for(const time of [undefined,"09:00"]){
      const m:Memo={id:"m",text:"提醒",day:today,time}
      expect(pendingMemo(m,[],today,at("08:59"))).toBe(false)
      expect(pendingMemo(m,[],today,at("09:00"))).toBe(true)
      expect(scheduleTimes([],[m])).toEqual([at("09:00")/1000])
      expect(scheduleTimes([],[{...m,...acknowledgeMemo(m,[])}])).toEqual([])
    }
  })
  it("M04 同日截止与 15:00 跟进分别计时",()=>{
    const follow={...task,status:"waiting" as const,follow:today,contactTime:"15:00",waitingFor:"小周"}
    const pool=[project,follow]
    expect(brief(pool)).toMatchObject({due:[follow],contacts:[]})
    expect(checkIn(review(pool),[],{})).toBeUndefined()
    vi.setSystemTime(at("15:00"))
    expect(brief(pool).contacts).toEqual([follow])
    expect(checkIn(review(pool),[],{})?.question).toContain("小周")
  })
  it("M05 移出、回收、归档各自允许确认，恢复原版本及后续修订可再提醒",()=>{
    const m:Memo={id:"m",target:task.id,text:task.title,project:project.id,read:true,rev:1}
    for(const update of [{projectId:"other"},{archived:true},{deleted:true}]){
      const gone=[project,{...task,...update}]
      expect(pendingMemo(m,gone)).toBe(true)
      const ack={...m,...acknowledgeMemo(m,gone)}
      expect(pendingMemo(ack,gone)).toBe(false)
      expect(pendingMemo(ack,items)).toBe(true)
      const restored={...ack,...acknowledgeMemo(ack,items)}
      expect(pendingMemo(restored,items)).toBe(false)
      expect(pendingMemo(restored,[project,{...task,rev:2}])).toBe(true)
    }
  })
  it("M06 同一天与跨午夜都至少间隔 4 小时",()=>{
    const plan={...makePlan(items,step),at:at("23:59")}
    expect(duePlan(plan,plan.stamp,14,plan.at+120000)).toBe(false)
    expect(duePlan(plan,"new",30,plan.at+14399999)).toBe(false)
    expect(duePlan(plan,plan.stamp,14,plan.at+14400000)).toBe(true)
  })
  it.each([["新增讨论","meeting"],["新增随手记","idea"],["新增文件","sourcefile"],["任务截止","task"]])
    ("M07 %s 只响应新增，移除不扣次数",async(when,kind)=>{
      const trigger:Trigger={id:"tr",when,at:"",enabled:true,auto:true,last:"",query:"列出待办",left:5,scope:project.id}
      const row=item(kind,"记录",{dueOn:today})
      trigger.last=stamp(trigger,[project,row])
      for(const update of [{deleted:true},{projectId:"other"},{archived:true},{status:"done" as const}]){
        const after=[project,{...row,...update}]
        expect(due(trigger,after)).toBe(false)
        expect(await evaluate(trigger,after,new AbortController().signal)).toBe(trigger)
      }
      expect(due(trigger,[project,{...row,id:"new"}])).toBe(true)
    })
  it("M08 忽略 PMID 后补齐 DOI，后续仅 DOI 的结果也保持忽略，近似标题仍可见",async()=>{
    const hit:Hit={id:"old",title:"TNBC cohort",source:"PubMed",type:"article",via:["PubMed"],pmid:"123"}
    const w:Watch={id:"w",query:"tnbc",feeds:["Europe PMC"],daily:true,hits:[hit],hidden:[],unseen:1}
    const hidden={...w,...ignoreHit(w,hit)}
    expect(hidden.unseen).toBe(0)
    const enriched={...hit,doi:"https://doi.org/10.0000/Sample"}
    vi.stubGlobal("localStorage",{getItem:()=>null})
    const updated=await scan(hidden,undefined,async<T>()=>({rows:[enriched]}) as T)
    expect(updated.state?.[0]).toContain("新增 0")
    expect(updated.hidden).toContain("doi:10.0000/sample")
    const another={...hit,id:"new",pmid:"222",title:"TNBC cohort."}
    expect(mergeWatch(updated,[{...enriched,pmid:undefined},another])).toMatchObject({hits:[another],unseen:1})
  })
})
