import {nextContact} from "../tasks"
import { dateKey, Item } from "../model";
import { scope } from "../assistant/rules";
import { call } from "../bridge";
export const sources = ["PubMed","Europe PMC", "Crossref","临床证据"];
export type Hit = {
  title: string;
  doi?: string;
  pmid?: string;
  id: string;
  source: string;
  type: string;
  url?: string;
  journal?: string;
  year?: string;
  origin?: string;
  date?: string;
  via: string[];
};
export type Watch = {
  id: string;
  query: string;
  feeds: string[];
  project?: string;
  daily: boolean;
  checked?: string;
  retryAfter?: number;
  version?: string;
  state?: string[];
  hits: Hit[];
  hidden: string[];
  unseen?: number;
  unreadIds?: string[];
};
export type Memo = {
  id: string;
  text: string;
  project?: string;
  target?: string;
  rev?: number;
  day?: string;
  time?: string;
  at?: number;
  pinned?: boolean;
  read?: boolean;
  missingAcknowledged?: boolean;
  include?: boolean;
};
export const key6 = (ws: string | undefined, key: string) =>
  "ros.six." + ws + "." + key;
export function read6<T>(key: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}
export function store6(key: string, rows: unknown[]) {
  localStorage.setItem(key, JSON.stringify(rows));
  window.dispatchEvent(new Event("ros-pulse"));
}
export function remember(ws: string | undefined, row: Omit<Memo, "id">) {
  const key = key6(ws, "memory"),
    old = read6<Memo>(key);
  if (!row.text.trim() || row.text.length > 600)
    throw Error("每条记忆需 1 至 600 字");
  if (old.length >= 1000) throw Error("已保存 1000 条，请先整理旧记忆");
  store6(key, [{ ...row, at:Date.now(), id: crypto.randomUUID() }, ...old]);
}
export const defaultMemoTime = "09:00";
export const memoTime = (m: Memo) => m.time || defaultMemoTime;
export const memoAt = (m: Memo) => m.day ? Date.parse(m.day + "T" + memoTime(m)) : NaN;
export function memoTarget(m: Memo, items: Item[]) {
  return m.target ? items.find(t => t.id === m.target && !t.deleted && !t.archived &&
    !t.inactive && (!m.project || t.projectId === m.project || t.id === m.project)) : undefined;
}
export function acknowledgeMemo(m: Memo, items: Item[]): Partial<Memo> {
  const target = memoTarget(m, items);
  if (!m.target) return { read: true };
  return target
    ? { read: true, rev: target.rev, missingAcknowledged: false }
    : { read: true, missingAcknowledged: true };
}
export function pendingMemo(m: Memo, items: Item[], today = dateKey(), now = Date.now()) {
  if (m.target) {
    const target = memoTarget(m, items);
    return target ? !!m.missingAcknowledged || target.rev !== m.rev : !m.missingAcknowledged;
  }
  return !!(!m.read && m.day && (m.day < today || (m.day === today && memoAt(m) <= now)));
}
export function identity(x: Partial<Hit>) {
  const doi = x.doi
    ?.toLowerCase()
    .trim()
    .replace(/^(doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/, "");
  return doi
    ? "doi:" + doi
    : x.pmid
      ? "pmid:" + x.pmid
      : "title:" + x.title?.toLowerCase().replace(/[\s，。.,:：-]/g, "");
}
export function sameHit(a: Partial<Hit>, b: Partial<Hit>) {
  if (a.doi && b.doi) return identity(a) === identity(b);
  if (a.pmid && b.pmid) return a.pmid === b.pmid;
  return (
    !!a.title && identity({ title: a.title }) === identity({ title: b.title })
  );
}
// Retain every stable identifier. A title is a fallback only when both are absent.
function aliases(hit: Hit) {
  const keys = [];
  if (hit.doi) keys.push(identity({ doi: hit.doi }));
  if (hit.pmid) keys.push(identity({ pmid: hit.pmid }));
  return keys.length ? keys : [identity(hit)];
}
function ignored(hit: Hit, hidden: Set<string>) {
  return aliases(hit).some(key => hidden.has(key)) || hidden.has(identity({title: hit.title}));
}
export function ignoreHit(w: Watch, hit: Hit) {
  const hidden = new Set(w.hidden);
  for (const k of aliases(hit)) hidden.add(k);
  const hits = w.hits.filter(t => !ignored(t, hidden));
  const unreadIds = unreadHits(w).filter(t => !ignored(t, hidden)).map(identity);
  return { hidden: [...hidden].slice(-1000), hits, unreadIds, unseen: unreadIds.length };
}
export function mergeHits(old: Hit[], next: Hit[]) {
  const merged: Hit[] = [];
  for (const t of [...next, ...old]) {
    if (!t.title || !t.id) continue;
    const row = merged.find((r) => sameHit(r, t));
    if (row) {
      row.via = Array.from(new Set([...row.via, ...t.via]));
      row.doi ||= t.doi;
      row.pmid ||= t.pmid;
    } else merged.push({ ...t });
  }
  return merged.slice(0, 80);
}
// Lease, expiry and stale-result fencing adapted to one desktop webview from Eve's durable runner.
export async function fenced(
  key: string,
  work: () => Promise<() => void>,
  ttl = 90000,
) {
  const now = Date.now(),
    old = JSON.parse(localStorage.getItem(key) || "null");
  if (old?.until > now) return false;
  const id = crypto.randomUUID();
  localStorage.setItem(key, JSON.stringify({ id, until: now + ttl }));
  const lease = () => JSON.parse(localStorage.getItem(key) || "null");
  try {
    const commit = await work();
    if (lease()?.id !== id || lease().until < Date.now()) return false;
    commit();
    return true;
  } finally {
    if (lease()?.id === id) localStorage.removeItem(key);
  }
}
export async function scan(w: Watch, p?: Item, request: typeof call = call) {
  if (
    w.project !== p?.id ||
    p?.restricted ||
    p?.archived ||
    localStorage.getItem("research.localOnly") === "1"
  )
    throw Error("当前范围已限制检索");
  w=withoutLegacy(w)
  const statuses: string[] = [],
    fresh: Hit[] = [];
  const version = undefined;
  const outcomes = await Promise.allSettled(
    w.feeds.map(async (provider) => {
      if(provider==="PubMed"||provider==="临床证据"){
        const {searchPapers}=await import("../Explore")
        const r=await searchPapers(provider,w.query,0,"date",p)
        return {provider,result:{rows:r.rows.map(t=>({title:t.title,pmid:t.pmid,doi:t.doi,journal:t.journal,year:t.year,url:t.url,type:t.type,id:t.pmid||t.doi||t.url||t.title,source:provider,via:[provider]}))} as any}
      }
      const result = await request<any>(
        provider === "Europe PMC" ? "find_papers" : "radar_search",
        {
          scope: scope(p),
          query: w.query,
          ...(provider === "Europe PMC"
            ? {}
            : { provider, version: w.version || "" }),
        },
      );
      return { provider, result };
    }),
  );
  const hidden = new Set(w.hidden);
  outcomes.forEach((o, i) => {
    const name = w.feeds[i];
    if (o.status === "rejected") {
      statuses.push(
        name + " · 失败，保留历史 · " + String(o.reason).slice(0, 95),
      );
      return;
    }
    const { result } = o.value;

    if (result.unchanged) {
      statuses.push(name + " · 版本未变化");
      return;
    }
    const rows: Hit[] = result.rows || [];
    const news = rows.filter(
      (t) =>
        !w.hits.some((s) => sameHit(t, s)) && !ignored(t, hidden),
    );
    statuses.push(name + " · " + rows.length + " 条，新增 " + news.length);
    fresh.push(...rows.map((t) => ({ ...t, via: [name] })));
  });
  return {
    ...w,
    version,
    checked: outcomes.some(o=>o.status==="fulfilled")?new Date().toISOString():w.checked,
    retryAfter:outcomes.some(o=>o.status==="rejected")?Date.now()+3600000:undefined,
    state: statuses,
    ...mergeWatch(w,fresh),
  };
}
export function unreadHits(w:Watch){
  const keys=new Set(w.unreadIds)
  return w.unreadIds?w.hits.filter(t=>keys.has(identity(t))):w.hits.slice(0,w.unseen||0)
}
export function mergeWatch(w:Watch,fresh:Hit[]){
  const hidden = new Set(w.hidden)
  // A later provider may supply only the DOI learned on this refresh.
  for (const hit of fresh) if (ignored(hit, hidden)) {
    for (const key of aliases(hit)) hidden.add(key)
  }
  const keep = (t:Hit) => !ignored(t,hidden)
  const hits=mergeHits(w.hits.filter(keep),fresh.filter(keep))
  const previous=unreadHits(w)
  const unreadIds=hits.filter(t=>!w.hits.some(h=>sameHit(t,h))||previous.some(h=>sameHit(t,h))).map(identity)
  return {hits,unreadIds,unseen:unreadIds.length,hidden:[...hidden].slice(-1000)}
}
export function unreadStamp(w:Watch){
  return unreadHits(w).map(identity).sort().join("|")
}
export async function refreshWatch(ws: string, w: Watch, p?: Item) {
  const k = key6(ws, "radar");
  return fenced(k + "." + w.id, async () => {
    const updated = await scan(w, p);
    return () => {
      if (localStorage.getItem("research.localOnly") === "1") return;
      const rows = read6<Watch>(k);
      const i = rows.findIndex(
        (t) => t.id === w.id && JSON.stringify(w) === JSON.stringify(t),
      );
      if (i < 0) return;
      rows[i] = updated;
      store6(k, rows);
    };
  });
}
export function dueWatch(w: Watch) {
  return w.feeds.some(t=>sources.includes(t))&&w.daily && (w.retryAfter ? Date.now()>=w.retryAfter : (!w.checked || dateKey(new Date(w.checked)) < dateKey()));
}

export function watchQuery(ws:string|undefined,query:string,feed:string,project?:string){
 const k=key6(ws,"radar"), all=read6<Watch>(k), term=query.trim()
 if(!term||term.length>450||!sources.includes(feed)||localStorage.getItem("research.localOnly")==="1")throw Error("请检查关键词和检索范围")
 const match=all.find(w=>w.project===project&&w.query===term&&w.feeds.includes(feed))
 if(match){store6(k,all.map(w=>w===match?{...w,daily:true}:w));return}
 if(all.length>=12)throw Error("已保存 12 组追踪")
 store6(k,[{id:crypto.randomUUID(),query:term,feeds:[feed],project,daily:true,hits:[],hidden:[]},...all])
}
export function withoutLegacy(w:Watch):Watch{
 if(!w.feeds.includes("AI4S"))return w
 const feeds=w.feeds.filter(t=>t!=="AI4S")
 return {...w,feeds,version:undefined,daily:!!feeds.length&&w.daily,state:w.state?.filter((_,i)=>w.feeds[i]!=="AI4S")}
}
export function brief(items:Item[],pid?:string,today=dateKey(),now=Date.now()){
 const hidden=new Set(items.filter(t=>t.archived||t.deleted).map(t=>t.id))
 const ready=items.filter(x=>!x.archived&&!x.deleted&&!x.inactive&&(!pid||x.projectId===pid)&&!hidden.has(x.projectId||""))
  const tasks=ready.filter(x=>x.kind==="task"&&x.status!=="done")
  const cutoff = dateKey(new Date(now))===today ? now : Date.parse(today+"T23:59:59")
  const contacts=tasks.filter(x=>x.follow&&(!x.cadence10||x.status==="waiting")&&nextContact(x,cutoff)<=cutoff)
  const contactIds=new Set(contacts.map(x=>x.id))
  const due=tasks.filter(x=>(x.dueOn||x.through||x.date||"z")<=today||contactIds.has(x.id))
 const agenda=ready.filter(x=>x.kind==="event"&&x.date===today&&x.status!=="done").sort((a,b)=>(a.time||"").localeCompare(b.time||""))
 const papers=ready.filter(x=>x.kind==="reference"&&x.screening==="待定")
  return {due,contacts,agenda,papers}
}
