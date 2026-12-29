import {unlink11} from "./workspace11";
import {references} from "./tasks";
import {DateInput} from "./DateInput";
import {history} from "./bridge";
import {dateKey,frozen} from "./model";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  File,
  FolderOpen,
  Link2,
  Image,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  SquareArrowOutUpRight,
  Tag,
  X,
  Ellipsis,
  FolderSync,
} from "lucide-react";
import { Actions } from "./types";
import { Item, makeItem, labels, searchable, Attachment } from "./model";
import { call, storeFile, readFile, exportFile } from "./bridge";
import { addTags } from "./relations";
import { Pop } from "./ui";
import { Select } from "./Select";
import {
  isData,
  linked10,
  link10,
  attached10,
  owner10,
  scoped,
} from "./workspace10";
type Origin = {
  id: string;
  root: string;
  files: any[];
  skipped: number;
  missing: string[];
};
type Watch = {
  id: string;
  root: string;
  pid?: string;
  target?: string;
  error?: string;
  last?: string;
};
const key = (a: Actions) => "ros.link10." + a.ws;
const watches = (a: Actions): Watch[] =>
  JSON.parse(localStorage.getItem(key(a)) || "[]");
function write(a: Actions, rows: Watch[]) {
  localStorage.setItem(key(a), JSON.stringify(rows));
  window.dispatchEvent(new Event("ros:links"));
}
const busy = new Set<string>();
const pick = (mode: string, token?: string) =>
  call<Origin | null>("index_links", { mode, token });
export function reconcile(all: Item[], o: Origin, pid?: string, target?: Item) {
  const updated = new Map<string, Item>(),
    index = new Map<string, Item>();
  for (const t of all)
    if (t.kind === "sourcefile" && t.sourceLocal?.hash)
      index.set(t.sourceLocal.hash, t);
  for (const f of o.files) {
    const old = index.get(f.hash);
    if (old?.deleted) continue;
    let row = linked10(old ? [old] : [], f, pid, target);
    if (old) {
      const s = old.sourceLocal;
      if (o.missing.includes(s.path) || old.missing10 || !s.grant)
        row = { ...row, sourceLocal: f, missing10: false };
      else if (s.path === f.path && old.missing10)
        row = { ...row, missing10: false };
      if (!row.shared10?.length && !old.shared10) delete row.shared10;
    }
    if (!old || JSON.stringify(row) !== JSON.stringify(old)) {
      index.set(f.hash, row);
      updated.set(row.id, row);
    }
  }
  const versions = new Map(o.files.map((f) => [f.path, f.hash]));
  for (const t of index.values()) {
    const s = t.sourceLocal;
    if (t.deleted || s.grant !== o.id || t.missing10) continue;
    if (
      o.missing.includes(s.path) ||
      (versions.has(s.path) && versions.get(s.path) !== s.hash)
    )
      updated.set(t.id, { ...t, missing10: true });
  }
  return Array.from(updated.values());
}
async function sync(a: Actions, w: Watch) {
  if (busy.has(w.id)) return;
  if (w.pid && !a.projects.some((t) => t.id === w.pid && !t.archived)) return;
  busy.add(w.id);
  let error = "";
  try {
    const result = await pick("refresh", w.id);
    if (!result || !watches(a).some((t) => t.id === w.id)) return;
    const changes = reconcile(
      a.items,
      result,
      w.pid,
      a.items.find((t) => t.id === w.target),
    );
    for (let i = 0; i < changes.length; i += 100)
      await a.save(changes.slice(i, i + 100), "");
    if (result.skipped) error = "跳过 " + result.skipped + " 个文件";
  } catch (e) {
    error = String(e);
  } finally {
    busy.delete(w.id);
    write(
      a,
      watches(a).map((t) =>
        t.id === w.id
          ? { ...t, last: new Date().toLocaleTimeString(), error }
          : t,
      ),
    );
  }
}
export function Watch10({ a }: { a: Actions }) {
  const latest = useRef(a);
  latest.current = a;
  useEffect(() => {
    let stopped = false;
    const run = async () => {
      for (const w of watches(latest.current)) {
        if (stopped) return;
        await sync(latest.current, w);
      }
    };
    const first = setTimeout(run, 12000),
      timer = setInterval(run, 180000);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [a.ws]);
  return null;
}
const isImage = (name: string) => /\.(jpe?g|png|gif|bmp|webp)$/i.test(name);
const view = (f: any, mode: string) =>
  call<string>("view_link", {
    token: f.grant,
    path: f.path,
    hash: f.hash,
    mode,
  });
function Picture({ t, f }: { t: Item; f: any }) {
  const [src, set] = useState(""),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!f || !isImage(f.name) || f.size > 16 * 1024 ** 2 || !ref.current)
      return;
    let alive = true,
      url = "";
    const load = async () => {
      try {
        const data = f.path
          ? Uint8Array.from(atob(await view(f, "preview")), (s) =>
              s.charCodeAt(0),
            )
          : await readFile(f.hash);
        if (alive) {
          url = URL.createObjectURL(new Blob([new Uint8Array(data)]));
          set(url);
        }
      } catch {}
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        observer.disconnect();
        void load();
      }
    });
    observer.observe(ref.current);
    return () => {
      alive = false;
      observer.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [f?.hash, f?.path]);
  return (
    <div ref={ref} className="picture10">
      {src ? <img src={src} alt={t.title} /> : <File />}
    </div>
  );
}
export function Cover11({rows}:{rows:Item[]}){
 for(const t of rows){
   const f=[t.sourceLocal,...(t.files||[])].find(v=>v&&isImage(v.name)&&v.size<=16*1024**2)
   if(f)return <Picture t={t} f={f}/>
 }
 return null
}
function History11({a,t}:{a:Actions;t:Item}){
 const [versions,set]=useState<Item[]>()
 return <div className="versions11">
  <button onClick={()=>versions?set(undefined):void history(t.id).then(set).catch(a.error)}>版本记录 · v{t.rev}</button>
  {versions&&versions.map(v=><div className="row10" key={v.rev}><strong>v{v.rev}</strong><span>{v.updatedAt?.slice(0,10)}</span>
     {v.aiChange8?.at!==undefined&&<span>助手</span>}
     {(v.files||[]).map((f,i)=><button key={i} title="导出此版本" onClick={()=>void exportFile(f,v).catch(a.error)}><Copy/>{f.name}</button>)}
     {v.sourceLocal&&<span>{v.sourceLocal.name} · {v.sourceLocal.hash?.slice(0,10)}</span>}
  </div>)}
 </div>
}
export function Attach10({
  a,
  target,
  types,
}: {
  a: Actions;
  target: Item;
  types?: string[];
}) {
  const [search, q] = useState("");
  return (
    <Pop
      cls="action10"
      title="关联已有资料"
      button={
        <>
          <Link2 />
          关联
        </>
      }
    >
      {(close) => (
        <div className="menu10">
          <input
            autoFocus
            placeholder="搜索资料"
            value={search}
            onChange={(e) => q(e.target.value)}
          />
          {a.items
            .filter(
              (t) =>
                t.id !== target.id &&
                !t.archived &&
                (types ? types.includes(t.kind) : isData(t)) &&
                searchable(t).toLowerCase().includes(search.toLowerCase()),
            )
            .slice(0, 80)
            .map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  let row =
                    isData(t) &&
                    !["run", "snapshot"].includes(t.kind) &&
                    !t.locked8
                      ? link10(t, target)
                      : link10(target, t);
                  if (
                    t.kind === "task" &&
                    t.projectId === target.projectId &&
                    !t.experimentId &&
                    target.kind === "experiment"
                  )
                    row = {
                      ...t,
                      experimentId: target.experimentId || target.id,
                      batchId: target.experimentId ? target.id : undefined,
                    };
                  void a.save([row], "已关联").catch(a.error);
                  close();
                }}
              >
                <Link2 />
                {t.title}
              </button>
            ))}
        </div>
      )}
    </Pop>
  );
}
export function Files10({ a, target }: { a: Actions; target?: Item }) {
  const [q, type] = useState(""),
    [grid, set] = useState(false),
    [dropFiles,hold]=useState<File[]>([]),
    [since,from]=useState(""),[until,to]=useState(""),[batch,track]=useState(""),[filters,expand]=useState(false),
    [kind, choose] = useState("全部"),
    [msg, say] = useState(""),
    [loading, lock] = useState(false),
    [ids, select] = useState<string[]>([]),
    [compare, pair] = useState(false),
    [tag, label] = useState(""),
    [source, show] = useState(""),
    [folders, watch] = useState(watches(a));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const cb = () => watch(watches(a));
    window.addEventListener("ros:links", cb);
    return () => window.removeEventListener("ros:links", cb);
  }, [a.ws]);
  const pid = target?.projectId || owner10(a.scope10);
  const rows = (
    target
      ? [...(isData(target) ? [target] : []), ...attached10(a.items, target)]
      : scoped(a.items, a.scope10)
  ).filter(isData);
  const entries = rows.flatMap((t) =>
    (t.sourceLocal
      ? [t.sourceLocal]
      : t.files?.length
        ? t.files
        : [undefined]
    ).map((f: any, i: number) => ({ t, f, id: t.id + "-" + i })),
  );
  const batches=scoped(a.items,a.scope10).filter(v=>v.kind==="experiment"&&v.experimentId)
  const day=(v:Item)=>v.date||(v.updatedAt?dateKey(new Date(v.updatedAt)):"")
  const chosen=batches.find(v=>v.id===batch)
  const shown = entries.filter(
    ({ t, f }) =>
      (!chosen||references(t).has(chosen.id)||references(chosen).has(t.id))&&
      (!since||day(t)>=since)&&(!until||day(t)<=until)&&
      (kind === "全部" ||
        (kind === "图片" && isImage(f?.name || "")) ||
        (kind === "本地链接" && t.sourceLocal) ||
        (kind === "副本" && t.files?.length) ||
        (kind === "数据表" &&
          ["dataset", "analysis", "run"].includes(t.kind)) ||
        (kind === "失联" && t.missing10)) &&
      [searchable(t), f?.name, f?.path]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const selected = entries.filter((v) => ids.includes(v.id)),
    images = selected.filter((v) => isImage(v.f?.name || ""));
  async function link(mode: string, repair?: Item) {
    if (loading) return;
    lock(true);
    say("正在索引…");
    try {
      const o = await pick(mode);
      if (!o) {
        say("");
        return;
      }
      if (repair) {
        const f = o.files.find((t) => t.hash === repair.sourceLocal.hash);
        if (!f) throw Error("文件内容与原件不一致，已保留原关联");
        await a.save(
          [{ ...repair, sourceLocal: f, missing10: false }],
          "已修复关联",
        );
        say("");
        return;
      }
      const changes = reconcile(a.items, o, pid, target);
      for (let i = 0; i < changes.length; i += 100)
        await a.save(changes.slice(i, i + 100), "");
      if (mode === "folder")
        write(a, [
          ...watches(a),
          { id: o.id, root: o.root, pid, target: target?.id },
        ]);
      say(
        "已索引 " +
          o.files.length +
          " 项" +
          (o.skipped ? " · 跳过 " + o.skipped : ""),
      );
    } catch (e) {
      say(String(e));
    } finally {
      lock(false);
    }
  }
  async function copy(files: File[]) {
    if (!files.length) return;
    lock(true);
    try {
      const changes: Item[] = [];
      for (const f of files) {
        const file = await storeFile(f);
        if (changes.some((t) => t.files?.some((v) => v.hash === file.hash)))
          continue;
        let row = a.items.find(
          (t) =>
            t.kind === "sourcefile" &&
            t.files?.some((v) => v.hash === file.hash),
        ) || { ...makeItem("sourcefile", file.name, pid), files: [file] };
        if (pid && pid !== row.projectId)
          row = {
            ...row,
            shared10: [...new Set([...(row.shared10 || []), pid])],
          };
        changes.push(target ? link10(row, target) : row);
      }
      if (changes.length) await a.save(changes, "已保存副本");
    } catch (e) {
      a.error(e);
    } finally {
      lock(false);
    }
  }
  return (
    <div
      className="frame10 data10"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        e.stopPropagation();
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files);
        if (
          Array.from(e.dataTransfer.items).some(
            (t) => t.webkitGetAsEntry?.()?.isDirectory,
          )
        )
          void link("folder");
        else if(files.length)hold(files)
      }}
    >
      <div className="toolbar10">
        {!target && <h2>数据</h2>}
        <div className="row10">
          <button disabled={loading} onClick={() => void link("files")}>
            <Link2 />
            关联原件
          </button>
          <button disabled={loading} onClick={() => void link("folder")}>
            <FolderOpen />
            关联目录
          </button>
          {target && <Attach10 a={a} target={target} />}
          <Pop title="更多数据操作" cls="icon10" button={<Ellipsis />}>
            {(close) => (
              <div className="menu10">
                <button
                  onClick={() => {
                    ref.current?.click();
                    close();
                  }}
                >
                  <Copy />
                  保存副本
                </button>
                <button
                  onClick={() => {
                    a.create("dataset", target ? { links10: [target.id] } : {});
                    close();
                  }}
                >
                  新建数据集
                </button>
                <button
                  onClick={() => {
                    a.create(
                      "sourcefile",
                      target ? { links10: [target.id] } : {},
                    );
                    close();
                  }}
                >
                  在线地址
                </button>
              </div>
            )}
          </Pop>
          <input
            type="file"
            multiple
            hidden
            ref={ref}
            onChange={(e) => {
              void copy(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
        </div>
      </div>
      {!!dropFiles.length&&<div className="row10 drop11">
        <strong>{dropFiles.length===1?dropFiles[0].name:dropFiles.length+" 个文件"}</strong>
        <button onClick={()=>hold([])}>取消</button>
        <button onClick={()=>{hold([]);void link("files")}}>选择原件关联</button>
        <button className="action10" onClick={()=>{hold([]);void copy(dropFiles)}}>保存副本</button>
      </div>}
      <div className="row10 filter10">
        <input
          placeholder="搜索文件、标签或路径"
          value={q}
          onChange={(e) => type(e.target.value)}
        />
        <Select
          aria-label="文件类型"
          value={kind}
          onChange={(e) => choose(e.target.value)}
        >
          {["全部", "图片", "本地链接", "副本", "数据表", "失联"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </Select>
        <button aria-pressed={filters||!!(since||until||chosen)} onClick={()=>expand(!filters)}>筛选{[since,until,chosen].filter(Boolean).length||""}</button>
        <button aria-label="切换缩略图" onClick={() => set(!grid)}>
          {grid ? <List /> : <LayoutGrid />}
        </button>
      </div>
      {filters&&<div className="row10 filter10 expand11">
        {!!batches.length&&<Select aria-label="实验批次" value={chosen?.id||""} onChange={e=>track(e.target.value)}><option value="">全部批次</option>{batches.map(v=><option key={v.id} value={v.id}>{v.number10} {v.title}</option>)}</Select>}
        <DateInput type="date" aria-label="起始日期" value={since} onChange={e=>from(e.target.value)}/>至
        <DateInput type="date" aria-label="结束日期" value={until} onChange={e=>to(e.target.value)}/>
        <button onClick={()=>{track("");from("");to("");choose("全部");type("")}}>清空</button>
      </div>}
      {msg && (
        <div className="row10">
          {msg}
          <button onClick={() => say("")}>
            <X />
          </button>
        </div>
      )}
      {folders
        .filter((t) => !a.scope10 || t.pid === pid)
        .map((w) => (
          <div className="row10" key={w.id}>
            <FolderSync />
            {w.root}
            <span>{w.error || w.last}</span>
            <button title="刷新目录" onClick={() => void sync(a, w)}>
              <RefreshCw />
            </button>
            <button
              title="停止跟踪"
              onClick={() =>
                write(
                  a,
                  watches(a).filter((t) => t.id !== w.id),
                )
              }
            >
              <X />
            </button>
          </div>
        ))}
      {!!selected.length && (
        <div className="row10">
          <span>已选 {selected.length}</span>
          <input
            value={tag}
            onChange={(e) => label(e.target.value)}
            placeholder="批量标签"
          />
          <button
            onClick={() => {
              try {
                const changed = rows
                  .filter(
                    (t) =>
                      selected.some((s) => s.t === t) &&
                      !t.locked8 &&
                      t.kind !== "run",
                  )
                  .map((t) => ({ ...t, tags: addTags(t.tags, tag) }));
                if (changed.length)
                  void a
                    .save(changed)
                    .then(() => label(""))
                    .catch(a.error);
              } catch (e) {
                a.error(e);
              }
            }}
          >
            <Tag />
            添加
          </button>
          <button disabled={images.length < 2} onClick={() => pair(!compare)}>
            对比图片
          </button>
          <button
            onClick={() => {
              select([]);
              pair(false);
            }}
          >
            <X />
          </button>
        </div>
      )}
      <div className="scroll10">
        {compare && (
          <div className="compare10">
            {images.map(({ id, t, f }) => (
              <figure key={id}>
                <Picture t={t} f={f} />
                <figcaption>{f.name}</figcaption>
              </figure>
            ))}
          </div>
        )}
        <div className={grid ? "gallery10" : "fileList10"}>
          {shown.map(({ t, f, id }) => {
            const refs = a.items.filter(
              (v) =>
                references(t).has(v.id) || references(v).has(t.id) ||
                v.id === t.experimentId ||
                v.id === t.batchId ||
                v.id === t.projectId ||
                t.shared10?.includes(v.id),
            );
            return (
              <div key={id} className="file10">
                <button
                  className="check10"
                  aria-label={"选择 " + t.title}
                  aria-pressed={ids.includes(id)}
                  onClick={() =>
                    select(
                      ids.includes(id)
                        ? ids.filter((k) => k !== id)
                        : [...ids, id],
                    )
                  }
                >
                  {ids.includes(id) && <Check />}
                </button>
                <button className="fileName10" onClick={() => f?.grant?show(id):a.open(t)}
                 onDoubleClick={()=>{if(f?.grant)void view(f,"open").catch(a.error)}}
                 onContextMenu={e=>{if(f?.grant){e.preventDefault();void view(f,"reveal").catch(a.error)}}}>
                  {grid && f ? <Picture t={t} f={f} /> : <File />}
                  <strong>{f?.name || t.title}</strong>
                </button>
                <span>
                  {t.missing10
                    ? "失联"
                    : f?.path
                      ? "原件"
                      : f
                        ? "副本"
                        : labels[t.kind]}
                </span>
                <button
                  title="来源与关联"
                  onClick={() => show(source === id ? "" : id)}
                >
                  <Link2 />
                  {refs.length}
                </button>
                {f?.grant ? (
                  <>
                    <button
                      title="打开原件"
                      onClick={() => void view(f, "open").catch(a.error)}
                    >
                      <SquareArrowOutUpRight />
                    </button>
                    <button
                      title="所在目录"
                      onClick={() => void view(f, "reveal").catch(a.error)}
                    >
                      <FolderOpen />
                    </button>
                  </>
                ) : f && !f.path ? (
                  <button
                    title="导出副本"
                    onClick={() => void exportFile(f, t).catch(a.error)}
                  >
                    <Copy />
                  </button>
                ) : null}
                {source === id && (
                  <div className="provenance10">
                    <div>{f?.path || t.sourceUrl || t.title}</div>
                    <History11 a={a} t={t}/>
                    {!frozen(t)&&a.projects.some(v=>v.id!==t.projectId)&&<div className="row10">
                       <span>共享到</span>{a.projects.filter(v=>v.id!==t.projectId).map(v=>{
                        const list:string[]=t.shared10||[],yes=list.includes(v.id)
                        return <button key={v.id} aria-pressed={yes} onClick={()=>void a.save([{...t,shared10:yes?list.filter(id=>id!==v.id):[...list,v.id]}],yes?"已停止共享":"已共享").catch(a.error)}>{yes&&<Check/>}{v.title}</button>
                       })}
                    </div>}
                    {f && (
                      <div>
                        {f.size} B · SHA-256 {f.hash}
                      </div>
                    )}
                    <div className="row10">
                      {refs.map((v) => (
                        <button key={v.id} onClick={() => a.open(v)}>
                          {v.title}
                        </button>
                      ))}
                      {f?.path && (
                        <button onClick={() => void link("files", t)}>
                          重新定位
                        </button>
                      )}
                      {t.kind === "sourcefile" &&
                        target &&
                        t.links10?.includes(target.id) && (
                          <button
                            onClick={() =>
                              void a
                                .save(
                                  [
                                    {
                                      ...unlink11(t,target)
                                    },
                                  ],
                                  "已解除关联，原件保留",
                                )
                                .catch(a.error)
                            }
                          >
                            解除关联
                          </button>
                        )}
                      {t.kind === "sourcefile" && (
                        <Attach10
                          a={a}
                          target={t}
                          types={[
                            "project",
                            "meeting",
                            "paper",
                            "experiment",
                            "task",
                            "note",
                          ]}
                        />
                      )}
                      <button onClick={() => a.open(t)}>备注与详情</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {!shown.length && (
          <button className="empty10" onClick={() => void link("files")}>
            <Link2 />
            关联本地资料
          </button>
        )}
      </div>
    </div>
  );
}
