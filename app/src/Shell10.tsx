import {ArrowUp,ArrowDown} from "lucide-react"
import {mergeSections,parentChoices} from "./workspace11";
import { Resize8 } from "./Workbench";
import { useEffect, useState } from "react";
import {
  Search,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Check,
  ClipboardList,
  Database,
  FilePenLine,
  Files,
  FlaskConical,
  Folder,
  Cat,
  MoreHorizontal,
  History,
  Home,
  Inbox,
  Layers,
  Library,
  Lightbulb,
  ListTodo,
  NotebookPen,
  PanelLeft,
  Pin,
  Plus,
  Presentation,
  Settings2,
  SquarePen,
  Star,
  UserRound,
  Ellipsis,
  Eye,
  EyeOff,
  Trash2,
  FolderPlus,
  Pencil,
  GripVertical,
} from "lucide-react";
import { Actions } from "./types";
import { Item, makeItem, labels, dateKey } from "./model";
import { Pop } from "./ui";
import { Select } from "./Select";
import {
  Section,
  baseSections,
  personal10,
  removeSection,
  scoped,
  sequence10,
} from "./workspace10";
type Nav = { a: Actions; page: string; entry: string; pid?: string };
const icons: Record<string, typeof Folder> = {
  papers: BookOpen,
  experiments: FlaskConical,
  files: Database,
  meetings: Presentation,
  writing: FilePenLine,
  folder: Folder,
  library: Library,
  notes: NotebookPen,
  star: Star,
};
const jump = (a: Actions, to: string, tab = "", pid = a.scope10) =>
  a.route10?.(to, tab, pid);
export const sections10 = (a: Actions): Section[] =>
  a.projects.find((t) => t.id === a.scope10)?.sections10 || baseSections;
const locations:Record<string,string>={overview:"总览",tasks:"日程与任务",calendar:"日历",today:"今日",reports:"报告",inbox:"收集箱",favorites:"收藏",recent:"最近使用",templates:"模板",methods:"方法库",assets:"数据",experiments:"实验",meetings:"会议与汇报",projects:"项目",writing:"写作",papers:"文献",explore:"发现",knowledge:"知识整理",records:"项目记录",files:"数据"}
export function Top10({a,page,entry,pid,doc}:{doc?:Item}&Nav){
  const here=a.projects.find(p=>p.id===pid), sub=a.items.find(t=>t.id===entry)
  const name=locations[page]||sections10(a).find(t=>t.key===entry)?.title||"总览"
  const active=doc||sub
  return <nav className="path88" aria-label="页面路径">
    <button title={here?.title} onClick={()=>jump(a,"overview","",pid)}>{here?.title||(pid===personal10?"个人空间":"全部项目")}</button>
    <ChevronRight/><button onClick={()=>jump(a,page,page==="folder"?entry:"",pid)}>{name}</button>
    {active&&<><ChevronRight/><strong>{active.title}</strong></>}
  </nav>
}
const quickRoutes=[["overview","总览",Home],["tasks","日程与任务",CalendarDays],["inbox","收集箱",Inbox],["recent","最近使用",History],["favorites","收藏",Star]] as const
const creation:Record<string,string>={experiments:"experiment",meetings:"meeting",files:"dataset",papers:"reference",writing:"paper"}
function Projects10({ a, page, pid, entry }: Nav) {
  const [q, type] = useState(""),
    [sort, order] = useState("最近更新");
  const projects = a.projects
    .filter(
      (t) =>
        !t.archived &&
        t.title.toLowerCase().includes(q.toLowerCase()),
    )
    .sort(
      (x, y) =>
        Number(!!y.pinned) - Number(!!x.pinned) ||
        (sort === "按名称"
          ? x.title.localeCompare(y.title)
          : y.updatedAt.localeCompare(x.updatedAt)),
    );
  const current = a.projects.find((x) => x.id === pid);
  function select(id: string) {
    const view =
      current?.id === page || page === "projects"
        ? "overview"
        : page === "folder"
          ? "records"
          : page;
    jump(
      a,
      view,
      ["experiments", "folder", "projects", "meetings"].includes(page)
        ? ""
        : entry,
      id,
    );
  }
  return (
    <Pop
      cls="project10"
      title="切换项目"
      button={
        <>
          <span className="projectIcon11" style={{color:current?.color||"var(--brand7)"}}>{current?.icon11||<Cat/>}</span>
          <strong>
            {current?.title || (pid === personal10 ? "个人空间" : "全部项目")}
          </strong>
          <ChevronDown />
        </>
      }
    >
      {(close) => (
        <div className="menu10 projects10">
          <input
            autoFocus
            placeholder="搜索项目"
            value={q}
            onChange={(e) => type(e.target.value)}
          />
          {(
            [
              ["", "全部项目", Layers],
              [personal10, "个人空间", UserRound],
            ] as const
          ).map(([id, l, I]) => (
            <button
              key={id}
              className={(pid || "") === id ? "sel10" : ""}
              onClick={() => {
                select(id);
                close();
              }}
            >
              <I />
              {l}
            </button>
          ))}
          <div className="row10">
            <button
              onClick={() => order(sort === "按名称" ? "最近更新" : "按名称")}
            >
              {sort}
            </button>
          </div>
          <div className="choices10">
            {!projects.length && q.trim() && <span className="empty15">没有匹配的项目</span>}
            {projects.map((t) => (
              <div
                className={"row10 " + (t.id === pid ? "sel10" : "")}
                key={t.id}
              >
                <button
                  title={t.title}
                  aria-current={t.id === pid ? "true" : undefined}
                  onClick={() => {
                    select(t.id);
                    close();
                  }}
                >
                  <span className="projectIcon11" style={{color:t.color||"var(--brand7)"}}>{t.icon11||<Cat/>}</span>
                  <span className="projectName15">{t.title}</span>
                </button>
                <button className="projectAdd88" title="快速添加到项目" aria-label={"快速添加到"+t.title}
                  onClick={()=>{close();jump(a,"inbox","quick",t.id)}}><Plus/></button>
                <button
                  title={t.pinned ? "取消置顶" : "置顶"}
                  onClick={() =>
                    void a
                      .save([{ ...t, pinned: !t.pinned }], "")
                      .catch(a.error)
                  }
                >
                  <Pin fill={t.pinned ? "currentColor" : "none"} />
                </button>
              </div>
            ))}
          </div>
          <div className="row10">
            <button
              onClick={() => {
                jump(a, "projects", "", "");
                close();
              }}
            >
              <Settings2 />
              管理项目
            </button>
            <button
              onClick={() => {
                a.create("project");
                close();
              }}
            >
              <Plus />
              新建项目
            </button>
          </div>
        </div>
      )}
    </Pop>
  );
}
function Manage10({
  a,
  p,
  list,
  save,
}: {
  a: Actions;
  p: Item;
  list: Section[];
  save: (v: Section[]) => void;
}) {
  const [selected, choose] = useState<Section>({ key: "", title: "" });
  const [name, setName] = useState("");
  const change = (v: Section[]) => {
    save(v);
    choose({ key: "", title: "" });
  };
  return (
    <Pop title="管理分类" cls="icon10 manage11" button={<MoreHorizontal />}>
      {(close) => (
        <div className="menu10 manage10">
          <strong>项目分类</strong>
          {list.map((c) => (
            <div className="row10" key={c.key}>
              <button onClick={() => choose(c)}>
                <Pencil />
                {c.title}
              </button>
              <button
                title="添加子目录"
                onClick={() => choose({ key: "", parent: c.key, title: "" })}
              >
                <FolderPlus />
              </button>
              <button
                title={c.hidden ? "显示" : "隐藏"}
                onClick={() =>
                  save(
                    list.map((t) =>
                      t === c ? { ...c, hidden: !c.hidden } : t,
                    ),
                  )
                }
              >
                {c.hidden ? <EyeOff /> : <Eye />}
              </button>
              {!icons[c.key] && (
                <button
                  title="移除分类，保留记录"
                  onClick={() => change(removeSection(list, c.key))}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          ))}
          <form
            className="row10"
            onSubmit={(e) => {
              e.preventDefault();
              if (!selected.title.trim()) return;
              change(
                selected.key
                  ? list.map((t) => (t.key === selected.key ? selected : t))
                  : [...list, { ...selected, key: crypto.randomUUID() }],
              );
            }}
          >
            <input
              placeholder={selected.parent ? "子目录名称" : "分类名称"}
              value={selected.title}
              onChange={(e) => choose({ ...selected, title: e.target.value })}
            />
            <Select aria-label="上级目录" value={selected.parent||""} onChange={e=>choose({...selected,parent:e.target.value||undefined})}>
              <option value="">顶层</option>
              {parentChoices(list,selected.key).map(t=><option key={t.key} value={t.key}>{t.title}</option>)}
            </Select>
            <input
              aria-label="分类颜色"
              type="color"
              value={selected.color || "#617d93"}
              onChange={(e) => choose({ ...selected, color: e.target.value })}
            />
            <Select
              aria-label="分类图标"
              value={selected.icon || selected.key || "folder"}
              onChange={(e) => choose({ ...selected, icon: e.target.value })}
            >
              {Object.keys(icons).map((v, i) => (
                <option key={v} value={v}>
                  {
                    [
                      "书",
                      "实验",
                      "数据",
                      "演示",
                      "文稿",
                      "目录",
                      "资料",
                      "笔记",
                      "星标",
                    ][i]
                  }
                </option>
              ))}
            </Select>
            <button title="保存分类" type="submit">
              <Check />
            </button>
          </form>
          <div className="row10">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="结构模板名称"
            />
            <button
              disabled={!name.trim()}
              onClick={() => {
                void a
                  .save(
                    [
                      {
                        ...makeItem("method", name.trim()),
                        template8: true,
                        sections10: list,
                        body: list.map((x) => x.title).join("\n"),
                      },
                    ],
                    "已保存结构模板",
                  )
                  .catch(a.error);
                close();
              }}
            >
              存为模板
            </button>
          </div>
          {a.items
            .filter((t) => t.template8 && t.sections10)
            .map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  save(mergeSections(list,t.sections10));
                  close();
                }}
              >
                合并 · {t.title}
              </button>
            ))}
        </div>
      )}
    </Pop>
  );
}
export function Side10(
  props: Nav & {
    search:()=>void;
    settings: () => void;
    avatar: () => void;
    collapsed: boolean;
    toggle: () => void;
  },
) {
  const [closing, setClosing] = useState(false);
  const { a, pid, page, entry, settings, avatar, collapsed, toggle } = props,
    p = a.projects.find((t) => t.id === pid);
  const prefKey="ros.shortcuts88."+a.ws
  const defaults={order:quickRoutes.map(t=>String(t[0])),hide:[] as string[],task:"清单"}
  const [pref,custom]=useState<typeof defaults>(()=>{
   try{
    const current=JSON.parse(localStorage.getItem(prefKey)||"null")
    if(Array.isArray(current?.order)&&Array.isArray(current.hide)&&current.order.length===quickRoutes.length)return current
   }catch{}
   return defaults
  })
  const arrange=(value:typeof pref)=>{custom(value);localStorage.setItem(prefKey,JSON.stringify(value))}
  const routes=pref.order.flatMap(k=>quickRoutes.filter(t=>t[0]===k))
  function moveShortcut(index:number,step:number){
   const order=[...pref.order]
   order.splice(index+step,0,order.splice(index,1)[0])
   arrange({...pref,order})
  }
  const list = sections10(a),
    [drag, setDrag] = useState(""),
    [folded, fold] = useState<string[]>([]);
  const save = (s: Section[]) => {
    if (p) void a.save([{ ...p, sections10: s }], "").catch(a.error);
  };
  function branch(parent?: string, depth = 0): React.ReactNode {
    return list
      .filter((c) => !c.hidden && c.parent === parent)
      .map((c) => {
        const Icon = icons[c.icon || c.key] || Folder,
          kids = list.some((t) => t.parent === c.key && !t.hidden),
          custom = !baseSections.some((t) => t.key === c.key);
        const active = custom
          ? page === "folder" && entry === c.key
          : page === c.key || (c.key==="experiments"&&["templates","methods"].includes(page)) ||
            (c.key === "papers" && page === "explore") ||
            (c.key === "files" && page === "assets");
        return (
          <div key={c.key}>
            <div
              className={"sideRow10 " + (active ? "sel10" : "")}
              style={{ paddingLeft: Math.min(depth, 4) * 12 }}
              draggable={!!p}
              onDragStart={(e) => {
                setDrag(c.key);
                e.dataTransfer.setData("text/plain", c.key);
              }}
              onDragEnd={() => setDrag("")}
              onDragOver={(e) => drag && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (drag && drag !== c.key) {
                  const item = list.find((t) => t.key === drag);
                  if (item && (!c.parent||parentChoices(list,item.key).some(p=>p.key===c.parent))) {
                    const arr = list.filter((t) => t !== item);
                    arr.splice(list.indexOf(c), 0, {...item,parent:c.parent});
                    save(arr);
                  }
                }
                setDrag("");
              }}
            >
              <button
                aria-current={active ? "page" : undefined}
                aria-label={c.title}
                title={c.title}
                onClick={() =>
                  jump(a, custom ? "folder" : c.key, custom ? c.key : "")
                }
              >
                <Icon style={{ color: c.color }} />
                <span>{c.title}</span>
              </button>
              <button
                className="addHere88"
                aria-label={"在"+c.title+"中添加"}
                title={"新建"+c.title}
                onClick={() => a.create(creation[c.key] || "note", {
                  projectId: pid && pid !== personal10 ? pid : undefined,
                  ...(custom ? { section10: c.key } : {}),
                }, custom ? "folder" : c.key)}
              ><Plus/></button>
              {kids && (
                <button
                  className="fold10"
                  title="展开或收起"
                  onClick={() =>
                    fold(
                      folded.includes(c.key)
                        ? folded.filter((v) => v !== c.key)
                        : [...folded, c.key],
                    )
                  }
                >
                  {folded.includes(c.key) ? <ChevronRight /> : <ChevronDown />}
                </button>
              )}
            </div>
            {kids &&
              !folded.includes(c.key) &&
              depth < list.length &&
              branch(c.key, depth + 1)}
          </div>
        );
      });
  }
  return (
    <aside className="side10" data-closing={collapsed && closing || undefined}
      onPointerLeave={() => setClosing(false)}>
      <Resize8 name="nav" min={190} max={300} initial={224} />
      <div className="sideTop10">
        <Projects10 {...props} />
        <div id="outlineSwitch88"/>
        <button
          title={collapsed ? "固定目录" : "收起目录"}
          aria-label={collapsed ? "固定目录" : "收起目录"}
          aria-expanded={!collapsed}
          onClick={(e) => {
            const keyboard = e.detail === 0;
            setClosing(!collapsed && !keyboard);
            if (!collapsed) e.currentTarget.blur();
            toggle();
            if (!collapsed && keyboard)
              requestAnimationFrame(() =>
                document.querySelector<HTMLButtonElement>('.topbar button[aria-label="展开目录"]')?.focus(),
              );
          }}
        >
          <PanelLeft />
        </button>
      </div>
      <div id="outlineHost88"/>
      <div className="sideScroll10">
        <button className="search88" aria-label="全局搜索" title="全局搜索" onClick={props.search}><Search/><span>搜索</span><kbd>{navigator.platform.includes("Mac")?"⌘":"Ctrl"} K</kbd></button>
        <nav className="shortcuts88" aria-label="工作区快捷入口">
         {routes.filter(([id])=>!pref.hide.includes(id)).map(([id,label,I])=><button key={id} aria-label={label} title={label} aria-current={id===page||(id==="tasks"&&["today","calendar"].includes(page))?"page":undefined} onClick={()=>jump(a,id,id==="tasks"?pref.task:"")}><I/></button>)}
        </nav>
        <button className="collect88" title="快速添加" onClick={()=>{jump(a,"inbox","quick");requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>(".capture88 textarea")?.focus())}}><Plus/><span>快速添加</span></button>
        <div className="sideLabel10">
          <span>项目记录</span>
          {p && <>
            <Manage10 a={a} p={p} list={list} save={save} />
            <Pop title="添加分类" cls="icon10" button={<Plus/>}>{close=><form className="menu10 addSection11" onSubmit={e=>{
               e.preventDefault()
               const title=String(new FormData(e.currentTarget).get("title")||"").trim()
               if(!title)return
               if(list.some(t=>!t.parent&&t.title===title)){a.error(Error("已有同名分类"));return}
               save([...list,{key:crypto.randomUUID(),title}]);close()
            }}>
              <input autoFocus placeholder="分类名称" name="title" maxLength={36} required/>
              <button type="submit" className="action10"><Plus/>添加分类</button>
            </form>}</Pop>
          </>}
        </div>
        {branch()}
      </div>
      <div className="bottom10">
        <button onClick={avatar} title="个人头像">
          {a.avatar ? <img src={a.avatar} /> : <UserRound />}
          <span>个人资料</span>
        </button>
        <Pop cls="icon10" title="工作区快捷设置" button={<MoreHorizontal/>}>{()=> <div className="menu10 shortPrefs88">
          <strong>常用入口</strong>
          {routes.map(([id,label,I],i)=><div className="row10" key={id}>
             <button aria-pressed={!pref.hide.includes(id)} onClick={()=>arrange({...pref,hide:pref.hide.includes(id)?pref.hide.filter(k=>k!==id):[...pref.hide,id]})}><I/>{label}{!pref.hide.includes(id)&&<Check/>}</button>
             <button aria-label={"上移 "+label} disabled={!i} onClick={()=>moveShortcut(i,-1)}><ArrowUp/></button>
             <button aria-label={"下移 "+label} disabled={i===routes.length-1} onClick={()=>moveShortcut(i,1)}><ArrowDown/></button>
          </div>)}
          <label className="row10">任务默认视图<Select aria-label="任务默认视图" value={pref.task} onChange={e=>arrange({...pref,task:e.target.value})}>{["清单","计划","看板","日历","时间线"].map(t=><option key={t}>{t}</option>)}</Select></label>
          <button onClick={()=>arrange(defaults)}>恢复默认</button>
        </div>}</Pop>
        <button title="设置" onClick={settings}>
          <Settings2 />
        </button>
      </div>
    </aside>
  );
}
export function Binding10({
  x,
  a,
  change,
}: {
  x: Item;
  a: Actions;
  change: (t: Item) => void;
}) {
  const list = a.items.filter(
    (t) => t.kind === "experiment" && t.exp10 && t.projectId === x.projectId,
  );
  if (!list.length || x.kind === "experiment" || x.kind === "project")
    return null;
  const batches = list.filter(
    (t) => x.experimentId && t.experimentId === x.experimentId,
  );
  return (
    <div className="row10 binding10">
      <Select
        aria-label="关联实验"
        value={x.experimentId || ""}
        onChange={(e) =>
          change({
            ...x,
            experimentId: e.target.value || undefined,
            batchId: undefined,
            origin: x.origin?.kind === "experiment" ? undefined : x.origin,
          })
        }
      >
        <option value="">关联实验</option>
        {list
          .filter((t) => !t.experimentId)
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.number10} {t.title}
            </option>
          ))}
      </Select>
      {!!batches.length && (
        <Select
          aria-label="关联批次"
          value={x.batchId || ""}
          onChange={(e) =>
            change({ ...x, batchId: e.target.value || undefined })
          }
        >
          <option value="">不分批次</option>
          {batches.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
export function Sections10({
  a,
  page,
  entry,
}: {
  a: Actions;
  page: string;
  entry: string;
}) {
  const opts: Record<string, string[][]> = {
    papers: [
      ["papers", "全部文献", "文献库"],
      ["explore", "", "发现"],
      ["papers", "阅读笔记"],
      ["papers", "已标注"],
      ["papers", "系统综述"],
      ["knowledge", "", "知识整理"],
    ],
    assets: [
      ["files", "", "文件"],
      ["assets", "数据与分析"],
      ["assets", "分析结果"],
      ["assets", "全部资产","项目资源"],
    ],
    experiments:[["experiments","","实验记录"],["methods","","方法库"],["templates","","模板"]],
  };
  const options =
    opts[
      ["methods","templates"].includes(page)?"experiments":page === "explore" || page === "knowledge"
        ? "papers"
        : page === "files"
          ? "assets"
          : page
    ];
  if(["experiments","meetings"].includes(page)&&entry)return null;
  return options ? (
    <div className="tabs10">
      {options.map(([id, t, l], i) => (
        <button
          key={l || t}
          className={
            page === id &&
            (entry === t || (id==="papers"&&i===0&&["未读","在读","已读"].includes(entry)) ||
              (!entry && (i === 0 || (id === "assets" && i === 1))))
              ? "sel10"
              : ""
          }
          onClick={() => jump(a, id, t)}
        >
          {l || t}
        </button>
      ))}
    </div>
  ) : null;
}
