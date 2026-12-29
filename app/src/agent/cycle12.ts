import type { Call } from "./actions";
import type { Item } from "../model";

// Only identical requests in the same turn can reuse a result. Preserve the
// ordering of steps and arrays, ignore JSON property order and transport IDs.
export function requestKey(calls: Call[]) {
  return JSON.stringify(calls.map(({name,arguments:args})=>[name,args]), (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0))
      : value);
}

export class Receipts {
  private saved = new Map<string, {messages:string[];replays:number}>();
  private writes = new Set<string>();
  clear() { this.saved.clear(); this.writes.clear(); }
  remember(key:string, messages:string[], writes:Call[]) {
    this.saved.set(key,{messages:[...messages],replays:0});
    for (const c of writes) if (!dependent(c)) this.writes.add(requestKey([c]));
  }
  recall(key:string) {
    const hit = this.saved.get(key);
    if(!hit) return;
    if(++hit.replays>2) throw new Error("同一步已完成，请查看已有结果");
    return hit.messages.map(x=>JSON.stringify({reuse:true, result:JSON.parse(x),
      next:"已完成这一步。请继续其余工作或直接回答。"}));
  }
  check(writes:Call[]) {
    const keys=new Set<string>();
    for (const c of writes) {
      const k=requestKey([c]);
      if (keys.has(k) || (!dependent(c) && this.writes.has(k)))
        throw Error("同一操作已经出现，请保留一次，继续剩余工作");
      keys.add(k);
    }
  }
}
function dependent(c:Call) {
  return Object.values(c.arguments || {}).some(v=>typeof v==="string" && /^\$\d+$/.test(v));
}

const dataNames = new Set([
  "research_index","record_read","lab_inspect","table_dictionary","cohort_query","cohort_save",
  "cohort_replay","record_connect","lab_entry","analysis_configure","analysis_review","analysis_run",
  "analysis_list","analysis_rows","analysis_report","analysis_compare","analysis_replay",
]);
export const expandTools = { type:"function",function:{name:"workspace_tools",
  description:"展开其余工作区工具以继续任务，如文献、日程、文件、记忆或其他操作。单独调用。",
  parameters:{type:"object",properties:{},required:[],additionalProperties:false}}};

export function dataTools(list:any[], expanded:boolean, last:string) {
  if (expanded || !["table_dictionary","cohort_query","cohort_save","cohort_replay"].includes(last)) return list;
  return [...list.filter(t=>dataNames.has(t.function.name)),expandTools];
}

// Provide the identifiers actually used for this calculation so a save can
// target the same table. Never include any new document bodies or file paths.
export function tableReceipt(item:Item, rows:Item[], data:unknown, name:string) {
  const linked = rows.filter(t=>t.kind==="experiment" && t.exp10 && t.experimentId &&
    t.projectId===item.projectId && !t.deleted && !t.archived &&
    (item.batchId===t.id || item.links10?.includes(t.id) || t.links10?.includes(item.id)));
  return {data, dataset:{id:item.id,rev:item.rev,title:item.title},
    batches: linked.slice(0,12).map(t=>({batchId:t.id,title:t.title})),
    next:name==="table_dictionary" ?
      "按原字段使用表 cohort。若需要保存，直接用 cohort_save 执行并保存同一份 SQL。否则使用 cohort_query。" :
      "计算已完成。若需保存，用同一个数据集的 id、rev 和完整 SQL 调用一次 cohort_save，可同时传 batchId。"};
}

export function reviewText() {
  return "本次执行提前结束。已保留你选中的修改，其余步骤仍需核对。";
}

// The two nouns on this tab name one destination. Keep the other tabs intact
// even if a model also proposes an append to the generic document body.
export function singleResultsTab(request:string) {
  return /结果[与和及]讨论/.test(request) &&
    /追加|写入|写到|记入|放到|补充|更新|填入|回填|添加|记到|保存/.test(request) &&
    !/实验记录|实验设计|正文|其他栏目|多个栏目|分别写|同时写|不要.{0,6}结果[与和及]讨论/.test(request);
}
export function guardTab(before:Item | undefined, after:Item, request:string) {
  if (before?.exp10 && singleResultsTab(request) &&
      (after.body!==before.body || after.design10!==before.design10))
    throw Error("指定栏目是结果与讨论。仅调用一次 lab_entry，section 传结果与讨论，结果与解释合写在 body，保留实验记录、实验设计。");
}
