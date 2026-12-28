import {it,expect} from "vitest"
import {readFileSync} from "node:fs"
import {review,readSheet,emptyPlan} from "../src/data/engine"
import {makeItem,refOf} from "../src/model"
import {asset,resultLabel,runNumber,nextRun,overview,taskOnly} from "../src/results"
import {prepare} from "../src/agent/engine"
const csv = readFileSync("tests/TNBC_QA.csv","utf8").trim()
const compute=(text=csv,referenceGroup?:string)=>review(readSheet(new TextEncoder().encode(text),"TNBC_QA.csv"),{...emptyPlan,id:0,value:3,group:4,referenceGroup,design:"independent",test:true,unit:"%"})
it("TNBC: 按患者汇总，缺失结局不作阴性，小组阻止推断",()=>{
 const {summary:s}=compute()
 expect(s).toMatchObject({total:4,used:3,invalid:1,units:2})
 expect(s.stats).toEqual(expect.arrayContaining([expect.objectContaining({group:"1",mean:15,n:1}),expect.objectContaining({group:"0",mean:30,n:1})]))
 expect(s.comparison).toHaveProperty("blocked")
 const x={...makeItem("run","描述统计 1"),run:{summary:s}}
 expect(resultLabel(x)).toContain("未执行")
 expect(refOf(x).title).toContain("未执行")
 expect(overview([x]).gaps).toContain("组间比较未完成")
})
it("行顺序不改变组间方向，手动选择参照组可反转",()=>{
 const rows=(csv+"\nU5,B05,baseline,35,0\nU6,B06,baseline,14,1\nU7,B07,baseline,23,0\nU8,B08,baseline,12,1").split(/\r?\n/)
 const compare=(s:string,ref?:string)=>{const out=compute(s,ref).summary.comparison;if(!out||!("result" in out))throw Error(JSON.stringify(out));return out.result}
 const first=compare(rows.join("\n")), reversed=compare([rows[0],...rows.slice(1).reverse()].join("\n"))
 expect(first.groupA).toBe("0");expect(first.groupB).toBe("1")
 expect(reversed.delta).toBeCloseTo(first.delta)
 expect(compare(rows.join("\n"),"1").delta).toBeCloseTo(-first.delta)
})
it("历史和新冻结结果编号独立，回收后不重复",()=>{
 const a={...makeItem("run","描述统计 1"),analysisId:"a",run:{}}
 const b={...makeItem("run","本机复算 2"),analysisId:"a",run:{sequence:2},deleted:true}
 expect(runNumber(a,[b,a])).toBe(1);expect(runNumber(b,[a,b])).toBe(2);expect(nextRun("a",[b,a])).toBe(3)
})
it("资产不含日程或任务，甘特只呈现任务",()=>{
 const task=makeItem("task"),event=makeItem("event"),file=makeItem("dataset")
 expect([task,event,file].filter(taskOnly)).toEqual([task])
 expect([task,event,file].filter(asset)).toEqual([file])
})
it("多步骤保留同一课题、任务归属与版本",async()=>{
 const project={...makeItem("project","随访"),rev:1}
 const result=await prepare([{name:"record_create",arguments:{kind:"task",title:"核查"}},{name:"task_slot",arguments:{id:"$1",rev:0,date:"2027-02-11",time:"14:00",endTime:"15:00"}}],[project],project)
 const task=result.changes.find(x=>x.kind==="task")!
 expect(result.changes.find(x=>x.kind==="event")).toMatchObject({parentId:task.id,projectId:project.id,time:"14:00",endTime:"15:00"})
})

