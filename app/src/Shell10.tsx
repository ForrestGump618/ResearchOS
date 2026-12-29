import {mergeSections,parentChoices} from "./workspace11";
import { Resize8 } from "./Workbench";
import { useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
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
export function Top10({ a, page, entry, pid }: Nav) {
  const at =
    page === "overview" || a.projects.some((x) => x.id === page)
      ? "overview"
      : ["tasks", "calendar", "today"].includes(page) &&
          !["模板", "方法"].includes(entry)
        ? "tasks"
        : "records";
  return (
    <nav className="top10">
      {(
        [
          ["overview", "总览", Home],
          ["tasks", "日程与任务", CalendarDays],
          ["records", "项目记录", Files],
        ] as const
      ).map(([id, title, Icon]) => (
        <button
          key={id}
          aria-label={title}
          title={title}
          aria-current={at === id ? "page" : undefined}
          onClick={() => jump(a, id, "", pid)}
        >
          <Icon />
          <span>{title}</span>
        </button>
      ))}
    </nav>
  );
}
export function Create10({ a }: { a: Actions }) {
  return (
    <Pop
      title="新建"
      cls="btn primary addBtn"
      button={
        <>
          <Plus />
          <span>新建</span>
        </>
      }
    >
      {(close) => (
        <div className="menu10 create10">
          {(
            [
              ["task", "任务", ListTodo],
              ["event", "日程", CalendarDays],
              ["idea", "随手记", Lightbulb],
              ["experiment", "实验", FlaskConical],
              ["note", "笔记", NotebookPen],
              ["reference", "文献", BookOpen],
              ["dataset", "数据集", Database],
              ["sourcefile", "文件", Files],
              ["meeting", "会议与汇报", Presentation],
              ["paper", "文稿", FilePenLine],
              ["project", "项目", FolderPlus],
              ["method", "方法文档", Library],
            ] as const
          ).map(([k, l, I]) => (
            <button
              key={k}
              onClick={() => {
                close();
                a.create(
                  k,
                  k === "event"
                    ? { date: dateKey(), time: "09:00" }
                    : k === "task"
                        ? { date: dateKey() }
                        : {},
                );
              }}
            >
              <I />
              {l}
            </button>
          ))}
          <button onClick={()=>{close();jump(a,"templates","",a.scope10)}}><ClipboardList/>模板</button>
          <button onClick={()=>{close();jump(a,"methods","",a.scope10)}}><Library/>方法库</button>
        </div>
      )}
    </Pop>
  );
}
function Projects10({ a, page, pid, entry }: Nav) {
  const [q, type] = useState(""),
    [archived, toggle] = useState(false),
    [sort, order] = useState("最近更新");
  const projects = a.projects
    .filter(
      (t) =>
        !!t.archived === archived &&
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
              className={!archived && (pid || "") === id ? "sel10" : ""}
              onClick={() => {
                select(id);
                close();
              }}
            >
              <I />
              {l}
            </button>
          ))}
          <button onClick={()=>{close();jump(a,"templates","",a.scope10)}}><ClipboardList/>模板</button>
          <button onClick={()=>{close();jump(a,"methods","",a.scope10)}}><Library/>方法库</button>
          <div className="row10">
            <button onClick={() => toggle(!archived)}>
              <Archive />
              {archived ? "查看活跃项目" : "已归档"}
            </button>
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
                    if (!archived) {
                      select(t.id);
                      close();
                    } else a.edit(t);
                  }}
                >
                  <span className="projectIcon11" style={{color:t.color||"var(--brand7)"}}>{t.icon11||<Cat/>}</span>
                  <span className="projectName15">{t.title}</span>
                </button>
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
                <button
                  title={archived ? "恢复项目" : "归档项目"}
                  onClick={() =>
                    void a
                      .save([{ ...t, archived: !t.archived }])
                      .then(() => {
                        if (pid === t.id) select("");
                      })
                      .catch(a.error)
                  }
                >
                  {archived ? <ArchiveRestore /> : <Archive />}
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
    settings: () => void;
    avatar: () => void;
    collapsed: boolean;
    toggle: () => void;
  },
) {
  const { a, pid, page, entry, settings, avatar, collapsed, toggle } = props,
    p = a.projects.find((t) => t.id === pid);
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
          : page === c.key ||
            (c.key === "papers" && page === "explore") ||
            (c.key === "files" && page === "assets");
        return (
          <div key={c.key}>
            <div
              className={"sideRow10 " + (active ? "sel10" : "")}
              style={{ paddingLeft: collapsed ? 0 : Math.min(depth, 4) * 12 }}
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
    <aside className="side10">
      <Resize8 name="nav" min={190} max={300} initial={224} />
      <div className="sideTop10">
        <Projects10 {...props} />
        <button title={collapsed ? "展开目录" : "收起目录"} onClick={toggle}>
          <PanelLeft />
        </button>
      </div>
      <div className="sideScroll10">
        <div className={"sideRow10 " + (page === "inbox" ? "sel10" : "")}>
          <button
            aria-label="收集箱"
            title="收集箱"
            onClick={() => jump(a, "inbox")}
          >
            <Inbox />
            <span>收集箱</span>
          </button>
          <button
            className="fold10"
            title="随手记"
            onClick={() => jump(a, "inbox", "quick")}
          >
            <SquarePen />
          </button>
        </div>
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
        <div className="sep10" />
        {(
          [
            ["favorites", "收藏", Star],
            ["recent", "最近使用", History],
          ] as const
        ).map(([id, title, I]) => (
          <button
            className={page === id ? "sel10" : ""}
            key={id}
            aria-label={title}
            title={title}
            onClick={() => jump(a, id)}
          >
            <I />
            <span>{title}</span>
          </button>
        ))}
      </div>
      <div className="bottom10">
        <button onClick={avatar} title="个人头像">
          {a.avatar ? <img src={a.avatar} /> : <UserRound />}
          <span>个人资料</span>
        </button>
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
      ["files", "", "全部数据"],
      ["assets", "数据与分析"],
      ["assets", "分析结果"],
      ["assets", "全部资产"],
    ],
    writing: ["全部文稿", "论文", "报告", "投稿与修订"].map((t) => [
      "writing",
      t,
    ]),
  };
  const options =
    opts[
      page === "explore" || page === "knowledge"
        ? "papers"
        : page === "files"
          ? "assets"
          : page
    ];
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
