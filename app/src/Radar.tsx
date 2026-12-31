import {checkIn,chronicle} from "./agent/zhiwei"
import {savedThreads,dotsKey,review} from "./agent/dots"
import {read} from "./agent/runtime"
import {restricted} from "./evidence/record"
import {DotsPanel,useDots,MiloPreferences} from "./agent/DotsPanel"
import {Pin,Pencil,Ellipsis} from "lucide-react"
import { Breakdown, category } from "./Signals";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Radar,
  RefreshCw,
  BellRing,
  Trash2,
  EyeOff,
} from "lucide-react";
import { Actions } from "./types";
import { Item, makeItem, dateKey } from "./model";
import { Modal, Head, IconBtn, Pop } from "./ui";
import { DateInput } from "./DateInput";
import {
  Memo,
  Watch,
  Hit,
  read6,
  store6,
  key6,
  refreshWatch, unreadHits,
  sameHit,
  identity,
  sources,
  dueWatch,
  remember,
  pendingMemo,brief,withoutLegacy,ignoreHit,memoTarget,memoTime,acknowledgeMemo,defaultMemoTime,
} from "./agent/pulse";
const msg = (e: any) => toast.error(String(e).replace(/^Error: /, ""));
function useRows<T>(key: string) {
  const [, render] = useState(0);
  useEffect(() => {
    const tick = () => render((n) => n + 1);
    window.addEventListener("ros-pulse", tick);
    return () => window.removeEventListener("ros-pulse", tick);
  }, []);
  return read6<T>(key);
}
export function RadarToggle({ a, project }: { a: Actions; project?: Item }) {
  const [filters, filter] = useState<Record<string, string>>({});
  const [open, set] = useState(false),
    [q, edit] = useState(""),
    [daily, repeat] = useState(false),
    [feeds, pick] = useState(["PubMed"]),
    [busy, setBusy] = useState("");
  const key = key6(a.ws, "radar"),
    all = useRows<Watch>(key),
    list = all.filter((w) => w.project === project?.id);
  const locked =
    project?.restricted || localStorage.getItem("research.localOnly") === "1";
  function update(w: Watch, v?: Partial<Watch>) {
    store6(
      key,
      read6<Watch>(key).flatMap((t) =>
        t.id !== w.id ? [t] : v ? [{ ...t, ...v }] : [],
      ),
    );
  }
  async function run(w?: Watch) {
    if (!a.ws || busy || locked) return;
    try {
      if (!w) {
        if (!q.trim() || !feeds.length || all.length >= 12)
          throw Error("请填写关键词并选择来源，最多保存 12 组追踪");
        if (
          list.some(
            (t) => t.query === q.trim() && t.feeds.join() === feeds.join(),
          )
        )
          throw Error("已有相同追踪，请直接刷新");
        w = {
          query: q.trim(),
          feeds,
          project: project?.id,
          daily,
          id: crypto.randomUUID(),
          hits: [],
          hidden: [],
        };
        store6(key, [w, ...all]);
        edit("");
      }
      setBusy(w.id);
      if (!(await refreshWatch(a.ws, w, project)))
        throw Error("已有检索在运行，稍后可再次刷新");
    } catch (e) {
      msg(e);
    } finally {
      setBusy("");
    }
  }
  function known(hit:Hit){return a.items.find(t=>t.projectId===project?.id&&["reference","note"].includes(t.kind)&&sameHit(hit,t as any))}
  function collect(hit: Hit, w: Watch) {
    const paper = !["news", "repository", "trial"].includes(hit.type);
    const saved = a.items.find(
      (t) =>
        t.projectId === project?.id &&
        t.kind === (paper ? "reference" : "note") &&
        sameHit(hit, t as any),
    );
    set(false);
    if (saved) return a.open(saved);
    const url =
      hit.url ||
      "https://europepmc.org/article/" +
        encodeURIComponent(hit.source) +
        "/" +
        encodeURIComponent(hit.id);
    a.edit({
      ...makeItem(paper ? "reference" : "note", hit.title, project?.id),
      body: [
        hit.journal,
        hit.year || hit.date,
        hit.type,
        hit.via.join(" / "),
        hit.origin,
        url,
        paper ? "题录待核对" : "信息线索，未作为论文证据",
      ]
        .filter(Boolean)
        .join("\n\n"),
      doi: hit.doi || undefined,
      pmid: hit.pmid || undefined,
      url,
      publicQuery: w.query,
      checkedAt: w.checked,
      radar: hit.via,
      scope: "unknown",
      publication: "unknown",
      tags: [hit.type === "preprint" ? "预印本" : "雷达收录"],
    });
  }
  return (
    <>
      <button className="btn" onClick={() => set(true)}>
        <Radar />
        文献雷达
      </button>
      {open && (
        <Modal
          label="文献雷达"
          cls="panel6 column leafAgent"
          onClose={() => set(false)}
        >
          <Head title="文献雷达" onClose={() => set(false)} />
          <div className="scroll grow inner6">
            <div className="box6">
              <input
                aria-label="追踪关键词"
                placeholder="研究关键词，如 AI imaging"
                maxLength={300}
                value={q}
                onChange={(e) => edit(e.target.value)}
              />
              <div className="bar6">
                {sources.map((t) => (
                  <button
                    aria-pressed={feeds.includes(t)}
                    key={t}
                    onClick={() =>
                      pick(
                        feeds.includes(t)
                          ? feeds.filter((f) => f !== t)
                          : [...feeds, t],
                      )
                    }
                  >
                    {t}
                  </button>
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={daily}
                    onChange={(e) => repeat(e.target.checked)}
                  />
                  每日追踪
                </label>
              </div>
              <small>
                {locked
                  ? "当前设置限制联网"
                  : ""}
              </small>
              <div className="bar6">
                <button
                  disabled={!!busy || locked || !q.trim() || !feeds.length}
                  className="btn primary"
                  onClick={() => run()}
                >
                  添加追踪
                </button>
              </div>
            </div>
            {list.map((w) => (
              <section key={w.id} className="group6">
                <div className="bar6">
                  <b className="grow">{w.query}</b>
                  <button
                    onClick={() => update(w, { daily: !w.daily })}
                    disabled={!w.feeds.length||(locked && !w.daily)}
                  >
                    {!w.feeds.length?"历史记录":w.daily ? "暂停追踪" : "开启每日追踪"}
                  </button>
                  <IconBtn
                    title="刷新追踪"
                    disabled={!!busy||locked||!w.feeds.length}
                    onClick={() => {if(w.feeds.length)void run(w)}}
                  >
                    <RefreshCw />
                  </IconBtn>
                  <IconBtn title="移除追踪" onClick={() => update(w)}>
                    <Trash2 />
                  </IconBtn>
                </div>
                <small>
                  {w.checked
                    ? new Date(w.checked).toLocaleString()
                    : "尚未完成"}
                  　{busy === w.id ? "检索中…" : w.daily ? "每日追踪" : ""}
                </small>
                {!!w.unseen && (
                  <button
                    className="leafLink"
                    onClick={() => update(w, { unseen: 0,unreadIds:[] })}
                  >
                    标记 {w.unseen} 条新增为已读
                  </button>
                )}
                <Breakdown
                  w={w}
                  choose={(v) => filter({ ...filters, [w.id]: v })}
                />
                {w.hits
                  .filter(
                    (h) => !filters[w.id] || category(h) === filters[w.id],
                  )
                  .map((h) => (
                    <div key={identity(h)} className="bar6 result6">
                      <div className="grow">
                        {h.title}<small>{[h.pmid&&"PMID "+h.pmid,h.doi].filter(Boolean).join(" · ")}</small>{(h as any).abstract&&<details><summary>摘要</summary>{(h as any).abstract}</details>}
                        <small>
                          {[
                            category(h),
                            h.origin || h.journal,
                            h.via.join(" · "),
                            h.date?.slice(0, 10) || h.year,
                          ]
                            .filter(Boolean)
                            .join("　")}
                        </small>
                      </div>
                      <button onClick={() => collect(h, w)}>
                        {known(h)?"查看已收录":["news", "repository", "trial"].includes(h.type)
                          ? "存线索"
                          : "收录"}
                      </button>
                      <IconBtn
                        title="忽略此条"
                        onClick={() => update(w, ignoreHit(w, h))}
                      >
                        <EyeOff />
                      </IconBtn>
                    </div>
                  ))}
              </section>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
export function Companion({ a, project }: { a: Actions; project?: Item }) {
  const [open, set] = useState(false),
    [q, edit] = useState(""),
    [day, date] = useState(""),
    [now, tick] = useState(dateKey());
  const [tab,page]=useState<"近况"|"足迹"|"记忆">("近况")
  const display=(name:typeof tab="近况")=>{page(name);set(true);a.reveal8?.()}
  useEffect(()=>{
    const toggle=()=>set(v=>!v),hide=()=>set(false)
    const openTab=(event:Event)=>display((event as CustomEvent).detail)
    window.addEventListener("ros:show88",openTab)
    window.addEventListener("ros:milo",toggle)
    window.addEventListener("ros:chat88",hide)
    return ()=>{window.removeEventListener("ros:show88",openTab);window.removeEventListener("ros:milo",toggle);window.removeEventListener("ros:chat88",hide)}
  },[])
  const dots=useDots(a,()=>display(),project?.id)
  const [time,clock]=useState(""),[editing,beginEdit]=useState(""),[term,search]=useState("")
  useEffect(()=>{page("近况");edit("");date("");clock("");beginEdit("");search("")},[project?.id,a.ws])
  const tomorrow = new Date(now+"T12:00:00"); tomorrow.setDate(tomorrow.getDate()+1)
  const key = key6(a.ws, "memory"),
    all = useRows<Memo>(key),
    rows = all.filter((m) => m.project === project?.id);
  const feeds = useRows<Watch>(key6(a.ws, "radar"));
  const snapshot = a.items;
  const {due,contacts}=brief(snapshot,project?.id,now)
  const contactStamp = contacts.map(t=>t.id+":"+t.follow+":"+t.contactTime).join("|")

  useEffect(()=>{
    const k=key6(a.ws,"radar"),data=read6<Watch>(k)
    if(data.some(w=>w.feeds.includes("AI4S")))store6(k,data.map(withoutLegacy))
  },[a.ws])
  // A single in-app check-in per day, only while the user is in this workspace.
  useEffect(()=>{
    const pid=project?.id,ws=a.ws
    if(!ws||!dots.proactive||dots.silent||project?.restricted||project?.archived)return
    const stamp=dotsKey(ws,"greeting",pid)
    if(read(stamp,"")===now)return
    if(open){localStorage.setItem(stamp,JSON.stringify(now));return}
    const timer=setTimeout(()=>{
      if(document.visibilityState!=="visible"||document.querySelector('[role="dialog"]'))return
      const cue=checkIn(review(snapshot,pid).filter(r=>!restricted(r.source,snapshot)),chronicle(snapshot,savedThreads(ws,pid),pid),read(dotsKey(ws,"ignored",pid),{}))
      if(!cue||read(stamp,"")===now)return
      localStorage.setItem(stamp,JSON.stringify(now))
      // A due task or reminder already has a notification.
      if(due.length||rows.some(m=>pendingMemo(m,snapshot,now)))return
      toast(cue.question,{id:"zhiwei-check-in",description:cue.title.slice(0,55),action:{label:"查看",onClick:()=>display()}})
    },4200)
    return ()=>clearTimeout(timer)
  },[a.ws,project?.id,project?.restricted,project?.archived,snapshot,now,open,dots.silent,dots.proactive,dots.version])
  useEffect(()=>()=>{toast.dismiss("zhiwei-check-in")},[a.ws,project?.id])
  const pending = rows.filter((m) => pendingMemo(m, a.items, now)).length
  const count = pending +
    feeds.filter((t) => t.project === project?.id && t.unseen).length + due.length;
  useEffect(() => {
    const active = rows.filter((m) => pendingMemo(m, snapshot, now));
    const ids = active.map(
      (m) =>
        m.id +
        "-" +
        (m.target ? memoTarget(m,snapshot)?.rev ?? "missing" : (m.day||"")+memoTime(m)),
    );
    ids.push(...due.map(t=>"due:"+t.id+":"+now))
    const contactKey=(t:Item)=>["contact",t.id,now,t.follow,t.contactTime].join(":")
    ids.push(...contacts.map(contactKey))
    const shown = key6(a.ws, "shown." + (project?.id || "all"));
    const previous = new Set(read6<string>(shown))
    if (ids.some((id) => !previous.has(id)) && !open && (!dots.silent||active.some(m=>m.day))) {
      const contact=contacts.find(t=>!previous.has(contactKey(t)))
      const newMemos=active.filter((_,i)=>!previous.has(ids[i]))
      const summary=newMemos.length?newMemos.some(m=>m.day)?"有一条提醒到时间了":
        newMemos.some(m=>!memoTarget(m,snapshot))?"关注的资料已移走":"关注的资料有更新":
        contact?.waitingFor?"该联系"+contact.waitingFor+"了":due.length===1?"今天要留意「"+due[0].title.slice(0,32)+"」":due.length+" 件事需要看一下"
      toast(summary, {
        action: { label: "查看", onClick: () => display(newMemos.length?"记忆":"近况") },
      });
    }
    if(!dots.silent||open)localStorage.setItem(shown, JSON.stringify(ids))
    else if(active.some(m=>m.day))localStorage.setItem(shown,JSON.stringify(ids.filter(id=>active.some(m=>m.day&&id.startsWith(m.id+"-")))))
  }, [a.ws, project?.id, now, count, snapshot, open, dots.silent, contactStamp, dots.version]);
  useEffect(() => {
    const run = () => {
      tick(dateKey());
      if (!a.ws || localStorage.getItem("research.localOnly") === "1") return;
      const watches = read6<Watch>(key6(a.ws, "radar"));
      for (const t of watches.filter(dueWatch)) {
        const p = a.projects.find((p) => p.id === t.project);
        if (t.project && (!p || p.restricted || p.archived)) continue;
        void refreshWatch(a.ws, t, p).catch(msg);
        break;
      }
    };
    window.addEventListener("ros-dots-tick",run)
    const trigger=()=>{void Promise.resolve().then(run)}
    window.addEventListener("ros-pulse",trigger)
    const timer = setInterval(run, 60000);
    const soon = setTimeout(run, 1500);
    return () => {
      window.removeEventListener("ros-dots-tick",run)
      window.removeEventListener("ros-pulse",trigger)
      clearInterval(timer);
      clearTimeout(soon);
    };
  }, [a.ws, now, a.projects.map((p) => p.id + p.rev).join(",")]);
  function update(m: Memo, v?: Partial<Memo>) {
    store6(
      key,
      read6<Memo>(key).flatMap((t) =>
        m.id !== t.id ? [t] : v ? [{ ...t, ...v }] : [],
      ),
    );
  }
  return (
    <>
      {open && (
        <section aria-label="Milo" className="panel6 column leafAgent miloPanel100 embedded88">
          <button className="back88" onClick={()=>set(false)}>‹ 返回对话{count?" · "+count+" 项动态":""}</button>
          <div className="weaveTabs" role="group" aria-label="Milo视图">
            {(["近况","足迹","记忆"] as const).map(name=><button key={name} aria-current={tab===name?"page":undefined} onClick={()=>page(name)}>{name}{name==="记忆"&&pending>0?<i>{pending}</i>:null}</button>)}
            <span>{project?.title||"工作区"}</span>
          </div>
          <div className="inner6 scroll grow" key={tab}>
            {tab!=="记忆"?<DotsPanel a={a} project={project} dots={dots} close={()=>set(false)}
              journal={tab==="足迹"} remember={text=>{edit(text.slice(0,600));date("");clock("");beginEdit("");page("记忆")}}/>:<>

            <MiloPreferences a={a} project={project} dots={dots}/>
            <div className="box6 memo91">
              <input
                placeholder="有什么想让我记住的？"
                aria-label="记忆内容"
                value={q}
                maxLength={600}
                onChange={(e) => edit(e.target.value)}
              />
              <div className="bar6 memoTime91">
                <DateInput
                  aria-label="提醒日"
                  placeholder="设置提醒"
                  type="date"
                  value={day}
                  onChange={(e) => {date(e.target.value);clock(e.target.value ? time||defaultMemoTime : "")}}
                />
                {day&&<DateInput aria-label="提醒时间" type="time" value={time} onChange={e=>clock(e.target.value)}/>}
                {day&&!time&&<small>默认 {defaultMemoTime}</small>}
                {editing&&<button onClick={()=>{beginEdit("");edit("");clock("");date("")}}>取消</button>}
                <button
                  className="btn primary"
                  disabled={!q.trim()}
                  onClick={() => {
                    try {
                      const old=rows.find(t=>t.id===editing)
                      const next={text:q.trim(),day:day||undefined,time:day?(time||defaultMemoTime):undefined,read:false,at:Date.now()}
                      if(old)update(old,{...next,include:day?false:old.include})
                      else remember(a.ws,{...next,project:project?.id})
                      clock("")
                      beginEdit("")
                      edit("");
                      date("");
                    } catch (e) {
                      msg(e);
                    }
                  }}
                >
                  {editing?"保存":day?"提醒我":"记住"}
                </button>
              </div>

            </div>
            {feeds.some((w) => w.project === project?.id) && (
              <div className="group6">
                <RadarToggle a={a} project={project} />
                <small>
                  {feeds
                    .filter((w) => w.project === project?.id)
                    .map((w) => w.query + " · 新增 " + (w.unseen || 0))
                    .join("　")}
                </small>
              </div>
            )}
            {rows.length>3&&<input className="query91" aria-label="搜索记忆" placeholder="搜索记忆与关注" value={term} onChange={e=>search(e.target.value)}/>}
            {[...rows].filter(r=>rows.length<=3||r.text.toLowerCase().includes(term.trim().toLowerCase()))
              .sort(
                (s, t) =>
                  Number(pendingMemo(t, a.items)) -
                  Number(pendingMemo(s, a.items))||Number(!!t.pinned)-Number(!!s.pinned),
              )
              .map((m) => {
                const t = memoTarget(m,a.items);
                return (
                  <section key={m.id} className="group6">
                    <div className="bar6 memoTitle100">
                      <b className="grow">{m.text}</b>
                      {!m.target&&<button title="编辑记忆" aria-label="编辑记忆" onClick={e=>{beginEdit(m.id);edit(m.text);date(m.day||"");clock(m.time||"");e.currentTarget.closest(".inner6")?.querySelector("input")?.closest(".inner6")?.querySelector(".box6")?.scrollIntoView({block:"center",behavior:"smooth"})}}><Pencil size={15}/></button>}
                      <button aria-label={m.pinned?"取消固定":"固定记忆"} aria-pressed={!!m.pinned} onClick={()=>update(m,{pinned:!m.pinned})}><Pin size={15}/></button>
                      {t && (
                        <button
                          onClick={() => {
                            set(false);
                            a.open(t);
                          }}
                        >
                          打开
                        </button>
                      )}
                      <Pop cls="icon" title="更多记忆操作" button={<Ellipsis size={16}/>}>
                        {close=><div className="menu10">
                          <button onClick={()=>{
                            close()
                            set(false)
                            a.create("task",{title:m.text.slice(0,100),body:m.text,date:m.day,projectId:m.project})
                          }}>转为任务</button>
                          <button onClick={()=>{close();update(m)}}><Trash2 />{m.target?"取消关注":"忘记此条"}</button>
                        </div>}
                      </Pop>
                    </div>
                    <div className="bar6 memoActions100">
                      <small>
                        {m.target
                          ? !t
                            ? "原记录已移走"
                            : m.missingAcknowledged
                              ? "原记录已恢复 · v" + t.rev
                            : t.rev !== m.rev
                              ? "有新版本 · v" + t.rev
                              : "关注中 · v" + t.rev
                          : m.day ? [m.day,memoTime(m),m.read?"已阅":""].filter(Boolean).join(" ") : "长期记忆"}
                      </small>
                      {pendingMemo(m, a.items) && (
                        <button
                          onClick={() => update(m, acknowledgeMemo(m,a.items))}
                        >
                          {m.target&&!t?"知道了":"已阅"}
                        </button>
                      )}
                      {m.target&&!t&&<button onClick={()=>update(m)}>取消关注</button>}
                      {!m.target && m.day && pendingMemo(m,a.items,now) &&
                        <button className="btn" onClick={()=>update(m,{day:dateKey(tomorrow),read:false})}>明天提醒</button>}
                      {!m.target && m.day && pendingMemo(m,a.items,now) && <button onClick={()=>{const d=new Date(Date.now()+600000);update(m,{day:dateKey(d),time:d.toTimeString().slice(0,5),read:false})}}>10 分钟后</button>}
                      {!m.target && !m.day && (
                        <label title="开启后，助手会在对话中参考这条记忆">
                          <input
                            type="checkbox"
                            role="switch"
                            checked={!!m.include}
                            onChange={() => update(m, { include: !m.include })}
                          />
                          用于助手
                        </label>
                      )}
                    </div>
                  </section>
                );
              })}
            </>}
          </div>
        </section>
      )}
    </>
  );
}
