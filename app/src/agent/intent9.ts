import {dateKey,shift} from "../model"
// A user can explicitly limit a request even when the composer contains other references.
export function isReadRequest(prompt: string) {
  return /(?:^|[。！？，,、；;\n])\s*(?:请|这次|本轮)?\s*(?:只读|仅查询|仅查看|仅回答|只回答|仅分析|只给建议|仅给建议|read[- ]only\b)/i.test(prompt)
    || /(?:不要|无需|禁止|别|勿|不用|先不|暂不)(?:再|直接|实际|做任何)?(?:修改|写入|更改|保存|新增记录|创建记录|执行操作|提交|落盘)/.test(prompt)
    || /(?:^|[。！？；，,\s])不(?:写入|执行|保存|修改|提交|落盘)(?:任何内容|任何记录|数据|原文)?(?:$|[。！？；，,\s])/.test(prompt)
    || /(?:撤销|撤回|取消|放弃)(?:本轮|本次|这次|刚才|之前|所有|全部)?(?:的)?(?:修改|更改|写入|保存|操作|变更|暂存)|\b(?:do not|don't)\s+(?:save|write|modify)\b/i.test(prompt)
}

export function requestedService(name: string, prompt: string) {
  if (name==="memory_update")return /(?:以后|今后|从现在起).{0,16}(?:改成|改到|改为|换成).{0,24}(?:整理|写作|摘要|汇报|复盘|组会|开会|记住)|(?:更正|更新|调整|修改|改成|改为|换成).{0,15}(?:偏好|记忆|习惯)|(?:偏好|记忆|习惯).{0,18}(?:更正|更新|调整|修改|改成|改为|换成)|memory_update|update my preference/i.test(prompt)&&!/(?:不要|不用|别|禁止|无需).{0,8}(?:改|调整|更新|更正|换)/.test(prompt)
  if (name==="memory_forget")return /忘记|删除记忆|移除记忆|取消关注|停止关注|forget|memory_forget/i.test(prompt)&&!/不要忘记|不要删除/.test(prompt)
  if(name==="follow_record")return /跟进|关注|追踪|跟踪|follow_record/.test(prompt)&&!/取消关注|停止关注|不用跟进/.test(prompt)
  if (name === "memory_save") {
    return !/(?:别|不要|勿|不用|无需)(?:再)?(?:记住|记下|记忆|保存偏好)/.test(prompt)
      && /(?:请|帮我|替我|要|给我|^|[，。；、\s])(?:记住|记下|记一下|保存偏好)|(?:保存|加入|写入|更新).{0,4}记忆|memory_save|\bremember (?:that|this|my)\b/i.test(prompt)
  }
  if (name === "reminder_set") {
    if (!/提醒|remind me|reminder_set/i.test(prompt)) return false
    if (/提醒.{0,6}(保留|照旧|不用动|别动|不变)|保留.{0,10}提醒/.test(prompt) && !/记住|记下|新建|添加|再提醒|设置/.test(prompt)) return false
    return !/(?:别|不要|勿|不用|无需|禁止|取消)(?:再|另行|设置|添加|给我|帮我)*提醒/.test(prompt)
      && /(?:请|帮我|替我|要|给我|^|[，,。；;、\s]|并且|并|同时|另外|以及|顺便|然后)(?:再)?(?:提醒我|提醒一下|记得提醒|提醒)|(?:创建|添加|设置|设个|加个|新建|给我|今天|明天|点|时|每天).{0,10}提醒|reminder_set|\bremind me\b/i.test(prompt)
  }
  if (name === "watch_publications") {
    return !/(?:别|不要|不用|停止|取消)(?:再)?(?:订阅|追踪|跟踪|关注)/.test(prompt)
      && /追踪|跟踪|订阅|持续关注|每[天日].{0,32}(?:检索|论文|文献|研究|新文章|看看|进展)|watch_publications|\b(?:track|subscribe|watch)\b/i.test(prompt)
  }
  return true
}

// Prefer explicit preferences that match the current topic. Never include reminders or tracked records.
export function relevantMemory<T extends {text:string;day?:string;include?:boolean;target?:string;pinned?:boolean}>(items:T[],prompt:string) {
  function terms(text:string) {
    const words=text.toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g)||[]
    return new Set(words.flatMap(w=>/^[a-z0-9]/.test(w)?[w]:Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2))))
  }
  const keys=terms(prompt)
  return items.filter(t=>t.include&&!t.target&&!t.day)
    .map(t=>({t,score:[...terms(t.text)].filter(x=>keys.has(x)).length}))
    .sort((a,b)=>Number(!!b.t.pinned)-Number(!!a.t.pinned)||b.score-a.score).slice(0,5).map(x=>x.t)
}

export function dayHints(now=new Date()) {
  return ["今天","明天","后天","大后天"].map((label,i)=>({label,date:dateKey(shift(now,i))}))
}

// Restrict validation to an unambiguous relative day for a single scheduled time.
export function checkSlotDay(prompt:string,name:string,args:Record<string,unknown>,now=new Date()) {
  if(!(name==="task_slot"||name==="calendar_reschedule"||(name==="record_create"&&["event","task"].includes(String(args.kind))&&args.date)))return
  const bare=prompt.replace(/[「“《][^」”》]*[」”》]/g,"")
  const days=bare.match(/大后天|后天|今天|明天/g)
  if(days?.length!==1||/周[一二三四五六日天末]|[上下本每]周|星期|每[日天]|(?:\d+|[一二三四五六七八九十])天后|\d+[-/月]\d+|工作日|顺延|推迟|之后|之前|开始连续/.test(bare))return
  if(!/(?:大后天|后天|今天|明天)\s*(?:早上|上午|中午|下午|晚上|傍晚|凌晨|[0-9]{1,2}[:：点]|安排|开会)/.test(bare))return
  const expected=dayHints(now).find(t=>t.label===days[0])!
  if(args.date!==expected.date)throw Error(expected.label+"是 "+expected.date+"，请按用户指定的日期重新安排本次日程。")
}
