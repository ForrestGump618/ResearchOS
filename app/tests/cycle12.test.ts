import {it,expect,vi} from "vitest";
import {Receipts,requestKey,dataTools,tableReceipt} from "../src/agent/cycle12";
import {canResume,Stream} from "../src/agent/protocol";
import {contactDay,fallsIn,taskSortKey} from "../src/workspace10";
import {makeItem} from "../src/model";
import {pendingNotices} from "../src/tasks";

const write = {name:"cohort_save",arguments:{id:"d",rev:1,sql:"select * from cohort",batchId:"b"}};
it("工具调用按参数内容判重，值、步骤顺序或数据版本改变时不能复用",()=>{
  const key=requestKey([write]);
  const reordered={name:write.name,arguments:Object.fromEntries(Object.entries(write.arguments).reverse())};
  expect(requestKey([reordered])).toBe(key);
  const v2={...write,arguments:{...write.arguments,rev:2}};
  expect(requestKey([v2])).not.toBe(key);
  expect(requestKey([write,v2])).not.toBe(requestKey([v2,write]));
  const ledger=new Receipts();
  ledger.remember(key,[JSON.stringify({id:"r",rows:[[2,9]]})],[write]);
  expect(JSON.parse(ledger.recall(key)![0])).toMatchObject({reuse:true,result:{id:"r",rows:[[2,9]]}});
  expect(()=>ledger.check([v2])).not.toThrow();
  expect(()=>ledger.check([v2,reordered])).toThrow();
  ledger.recall(key);
  expect(()=>ledger.recall(key)).toThrow();
  ledger.clear();
  expect(ledger.recall(key)).toBeUndefined();
  expect(()=>ledger.check([write,reordered])).toThrow();
});
it("截断的工具片段不执行，重连后只解析完整消息",()=>{
  const first=new Stream();
  first.push('data: {"choices":[{"delta":{"tool_calls":[{"id":"broken","function":{"name":"record_create","arguments":"{"}}]}}]}\n');
  expect(()=>first.finish(false)).toThrow(/中断/);
  const second=new Stream();
  second.push('{"choices":[{"message":{"content":"核算完毕"},"finish_reason":"stop"}]}');
  expect(second.finish(false)).toMatchObject({text:"核算完毕",calls:[]});
  expect(canResume(Error("响应超时"))).toBe(true);
  for(const message of ["已停止","HTTP 401","工作区已切换","没有修改权限","输出受限","响应超出 2 MiB"])expect(canResume(Error(message))).toBe(false);
});
it("数据工具随上一轮变化，能展开完整的已授权列表",()=>{
  const tools=["cohort_save","record_connect","reference_add"].map(name=>({function:{name}}));
  const focused=dataTools(tools,false,"table_dictionary");
  expect(focused.map(x=>x.function.name)).toEqual(["cohort_save","record_connect","workspace_tools"]);
  expect(dataTools(tools,true,"table_dictionary")).toEqual(tools);
  expect(dataTools(tools,false,"lab_entry")).toEqual(tools);
});
it("核算时仅给出当前项目已关联批次，不包含正文",()=>{
  const batch={...makeItem("experiment","第 1 轮","p"),exp10:true,experimentId:"e",body:"private"};
  const other={...batch,id:"other",projectId:"elsewhere"};
  const data={...makeItem("dataset","评分记录","p"),links10:[batch.id,other.id]};
  const out=tableReceipt(data,[batch,other],{},"table_dictionary");
  expect(out.batches).toEqual([{title:batch.title,batchId:batch.id}]);
  expect(JSON.stringify(out)).not.toContain("private");
});
it("周末联系时间在筛选、排序、提醒中一致，完成任务关闭提醒",()=>{
  vi.useFakeTimers();
  try{
    vi.setSystemTime(new Date(2027,0,2,8));
    const waiting={...makeItem("task","等待确认","p"),date:"2026-12-28",status:"waiting" as const,
      follow:"2027-01-03",contactTime:"10:00",weekdays10:true,cadence10:3};
    expect(contactDay(waiting)).toBe("2027-01-04");
    expect(fallsIn(waiting,"今日","","")).toBe(false);
    expect(fallsIn(waiting,"明日","","")).toBe(false);
    expect(fallsIn(waiting,"自定义","2027-01-04","2027-01-04")).toBe(true);
    expect(taskSortKey(waiting)).toBe("2027-01-04T10:00");
    expect(pendingNotices(waiting)[0].at).toBe(+new Date(2027,0,4,10));
    expect(pendingNotices({...waiting,status:"done"})).toEqual([]);
  }finally{vi.useRealTimers()}
});

import {guardTab,singleResultsTab} from "../src/agent/cycle12";
import {editExperiment} from "../src/agent/workspace11";
it("结果与讨论是单一栏目，防止把同一结果另外写入实验记录",()=>{
  const request="把结果追加到这个批次的结果与讨论，写明模拟数据。";
  const before={...makeItem("experiment","质控","p"),exp10:true,body:"原记录",design10:"原设计"};
  const after=editExperiment(before,"结果与讨论","有效 2 人，均值 9");
  expect(after).toMatchObject({body:"原记录",design10:"原设计",results10:"有效 2 人，均值 9"});
  expect(()=>guardTab(before,after,request)).not.toThrow();
  expect(()=>guardTab(before,{...after,body:"副本"},request)).toThrow(/结果与讨论/);
  expect(singleResultsTab("同时更新实验记录和结果与讨论")).toBe(false);
  expect(editExperiment(after,"结果","有效 2 人，均值 9")).toBe(after);
});
