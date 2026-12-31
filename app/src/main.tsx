import {Tabs88} from "./Tabs88"
import {PanelLeft,Minimize2,Maximize2} from "lucide-react"
import { version as appVersion } from "../package.json";
import {allocateNumbers} from "./workspace10";
import {Side10,Top10} from "./Shell10"
import {Studio10,views10,Detail10} from "./Studio10"
import {opened10,owner10,personal10} from "./workspace10"
import {Watch10} from "./Files10"
import {Delivery} from "./studio/Delivery"
import { sameEvidence } from "./agent/receipt";
import { Palette, Bot, History, FilePenLine } from "lucide-react";
import { Compass } from "lucide-react";
import { Explore } from "./Explore";

import { Companion } from "./Radar";
import { scheduleRows } from "./relations";
import { normalize, taskState } from "./tasks";
import { Preferences, Due } from "./agent/Preferences";
import "./mac-compat";
import { WindowButtons, DesktopMenus } from "./WindowChrome";
import { getDrafts, draftIdle, draftWrite } from "./drafts";
import { useState, useEffect, useRef, Component, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster, toast } from "sonner";
import {
  CalendarDays,
  BookOpen,
  Layers3,
  Plus,
  PanelsTopLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Search,
  UserRound,
  FolderPlus,
  Archive,
  FolderOpen,
  FolderInput,
  RefreshCw,
  RotateCcw,
  Trash2,
  DatabaseBackup,
  ArrowLeft,
  PencilLine,
  ChevronsUpDown,
  Sparkles,
  Folder,
  FileText,
  ChevronDown,
  X,
} from "lucide-react";
import {
  Item,
  makeItem,
  colors,
  labels,
  byUpdated,
  labKind,
  dateKey,
  plannable,
} from "./model";
import { Orbit } from "lucide-react";
import { call, Snapshot, switchSpace, connect, commit, load } from "./bridge";
import { Actions } from "./types";
import { Calendar } from "./Calendar";

import { Avatar } from "./Avatar";
import { Editor } from "./Editor";
import { Finder, IconBtn, Modal, Head, Pop, Glyph } from "./ui";
import { DataLab } from "./data";
import { Assistant } from "./assistant";
import { validatePlan } from "./planning";
import "react-day-picker/style.css";
import "./style.css";
import "./panels.css";
import "./mono.css";
import "./mist.css";
import "./liquid.css";
import "./tide.css";
import "./folio.css";
import "./leaf.css";
import "./silk.css";
import "./workspace7.css";
import "./motion.css";
import "./frame.css";
import "./table.css";
import "./agent/output.css";
import "./settings71.css";
import { Capture } from "./Capture";
import { Looks } from "./Looks";
import { begin, finish, undoRows, Journal, Alarms } from "./Journal";

class Boundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: "" };
  static getDerivedStateFromError(e: Error) {
    return { error: e.message };
  }
  render() {
    return this.state.error ? (
      <div className="loading">
        <WindowButtons />
        <h2>视图加载失败</h2>
        <p>{this.state.error}</p>
        <button className="btn" onClick={() => location.reload()}>
          重新打开
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
function report(e: unknown) {
  toast.error(message(e), { duration: 6500 });
}
import { Workbench, menus8 as menus } from "./Workbench";
import { optionsFor } from "./studio";
import "./studio8.css";
function App() {
  const [fileTask, requestFiles] = useState<Actions["fileTask"]>();
  const delivery = fileTask && ["register","history"].includes(fileTask.mode);
  const [incoming, deliver] = useState<File>();
  const [lastId, last] = useState(""),
    [seed, prime] = useState<Partial<Item>>(),
    [question, inquire] = useState("");
  const [reading, readAt] = useState<Actions["reading"]>();
  const [pdfContext, attachPdf] = useState<import("./types").PdfHandoff>();

  const [agentScope, restrictTo] = useState<string>();
  const [bound, bind] = useState("");
  const [recoveries, setRecoveries] = useState<Item[]>([]);
  const [snapshot, update] = useState<Snapshot>(),
    [bootError, bad] = useState(""),
    [pending, pause] = useState(false);
  const [entry, enterView] = useState(""),
    [explore, seedExplore] = useState<{
      provider?: string;
      query?: string;
      project?: string;
    }>({});
  const [scope8, scopeTo] = useState(""),
    [docId, selectDoc] = useState(""),
    [start8, start] = useState<Item>();
  const [dock, setDock] = useState(false),
    [mounted, mount] = useState(false),
    [large8, full] = useState(false),
    [launch, wake] = useState(0);
  const [page, go] = useState("tasks"),
    [lab, setLab] = useState(""),
    [previous, trail] = useState<string[]>([]),
    [modal, dialog] = useState(""),
    [draft, edit] = useState<Item>(),
    [wide, expand] = useState(()=>window.innerWidth<991)
  useEffect(()=>{
    const breakpoint=matchMedia("(max-width:990px)")
    const adapt=()=>expand(breakpoint.matches)
    breakpoint.addEventListener("change",adapt)
    return()=>breakpoint.removeEventListener("change",adapt)
  },[])
  const [focused88,focus88]=useState(false),was88=useRef({wide:false,dock:false});
  const [day, pick] = useState(dateKey()),
    [mode, interval] = useState(1),
    [project, filter] = useState("");
  const [settingsError, alert] = useState(""),
    [settingPane, pane] = useState("工作区");
  const state = useRef(snapshot),
    saving = useRef(false), submittedCodes=useRef(new Map<string,Item>());
  function receive(s: Snapshot) {
    s = { ...s, items: s.items.map(normalize) };
    state.current = s;
    update(s);
  }
  const refreshDrafts = () => {
    void draftIdle()
      .then(getDrafts)
      .then((s) => setRecoveries(Array.isArray(s) ? s : []))
      .catch(report);
  };
  useEffect(() => {
    if (snapshot?.root && !draft) refreshDrafts();
  }, [snapshot?.root, draft]);
  const reload = () =>
    load()
      .then((s) => {
        receive(s);
        bad("");
      })
      .catch((e) => {
        bad(message(e));
        if (state.current) report(e);
      });
  useEffect(() => {
    void reload();
    const onFocus = () => {
      if (
        state.current &&
        !saving.current &&
        !document.querySelector("[data-modal]:not([hidden] *)")
      )
        void reload();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
  function close() {
    dialog("");
    readAt(undefined);
    deliver(undefined);
    prime(undefined);
    inquire("");
    edit(undefined);
    alert("");
  }
  function settings() {
    close();
    pane("工作区");
    dialog("settings");
  }
  function navigate(to: string) {
    close();
    bind("");
    attachPdf(undefined);
    restrictTo(undefined);
    enterView("");
    go(to);
    selectDoc("");
    start(undefined);
    scopeTo("");

    setLab("");
    trail([]);
  }
  const items = (snapshot?.items || [])
    .filter((x) => !x.deleted)
    .sort(byUpdated);
  const projects = items
    .filter((x) => x.kind === "project")
    .sort((x, y) => Number(!!y.pinned) - Number(!!x.pinned));
  const p = projects.find((x) => x.id === page);
  const labItem = items.find((x) => x.id === lab);
  const doc = items.find((x) => x.id === docId);
  const scopeId10=p?.id||(scope8===personal10||projects.some(t=>t.id===scope8&&!t.archived)?scope8:"");
  const workspaceProject=owner10(scopeId10);
  useEffect(()=>{
    const openFiles=(event:Event)=>{
      const data=(event as CustomEvent).detail;
      if(!data?.mode)return;
      requestFiles({...data,key:crypto.randomUUID()});
      if(["register","history"].includes(data.mode))return;
      if(data.pid)restrictTo(data.pid);
      mount(true);
      setDock(true);
    };
    window.addEventListener("ros:studio",openFiles);
    return ()=>window.removeEventListener("ros:studio",openFiles);
  },[]);
  useEffect(()=>requestFiles(undefined),[snapshot?.workspaceId]);
  const writingRecord=start8&&["experiment","meeting"].includes(start8.kind)?start8:undefined
  const notebook=writingRecord&&(items.find(t=>t.id===writingRecord.id)||writingRecord)
  const context10 = notebook?.rev?notebook:["experiments","meetings"].includes(page)?items.find(x=>x.id===entry):undefined;
  const currentProject =
    labItem?.projectId || doc?.projectId || workspaceProject;
  function move8(to: string, tab = "", pid = "") {
    if(to==="calendar"){to="tasks";tab="日历"}
    if(to==="today"){to="tasks";tab="清单"}
    if(to==="tasks"&&tab==="方法"){to="methods";tab=""}
    if(to==="tasks"&&tab==="模板"){to="templates";tab=""}
    navigate(to);
    enterView(tab);
    scopeTo(pid);
    if (to === "calendar") filter(pid);
    if (to === "explore") seedExplore({ project: owner10(pid) });
  }
  function detach8(id = "", ai = false) {
    void call("open_window", { id, ai }).catch(report);
  }
  useEffect(() => {
    const w = window as any;
    if (!snapshot || !w.__researchView) return;
    const { id, ai } = w.__researchView;
    delete w.__researchView;
    const row = items.find((t) => t.id === id);
    if (row) open(row);
    if (ai) {
      bind(id);
      setDock(true);
      mount(true);
      full(true);
    }
  }, [snapshot?.workspaceId]);

  const target = items.find((x) => x.id === bound);
  const chosen = target
    ? target.kind === "project"
      ? target
      : projects.find((t) => t.id === target.projectId)
    : items.find((x) => x.id === currentProject) ||
      p ||
      (page === "calendar" && !labItem
        ? projects.find((x) => x.id === project)
        : undefined);
  const setDraft = (item: Item) => {
    close();
    edit(item);
  };
  const create = (kind: string, init: Partial<Item> = {}, section?: string) => {
    // A sidebar shortcut belongs to the selected category, not the document behind it.
    if (section) move8(section, init.section10 || "", scopeId10);
    if(kind==="event"&&!init.parentId){kind="task";init={date:day,time:"09:00",...init}}
    const next = makeItem(
      kind,
      "",
      kind === "project"
        ? undefined
        : currentProject || (page === "calendar" ? project : "") || undefined,
    );
    if (kind === "event" || kind === "meeting") next.date = day;
    if (kind === "project")
      next.color = colors[projects.length % colors.length];
    const row = { ...next, ...init };
    if(kind==="experiment"){row.exp10=true;row.date ||=dateKey()}
    if(kind==="meeting")row.date=init.date||dateKey()
    if(!section&&page==="folder"&&entry&&kind!=="project")row.section10=entry;
    if(!section&&context10&&currentProject===context10.projectId&&!init.origin&&["task","sourcefile","dataset","note"].includes(kind)){
      if(context10.kind==="meeting")row.discussionId=context10.id
      else {row.experimentId=context10.experimentId||context10.id;row.batchId=context10.experimentId?context10.id:undefined}
    }
    if (
      [
        "project",
        "paper",
        "sample",
        "experiment",
        "method",
        "note",
        "idea",
        "meeting",
        "task",
      ].includes(kind) &&
      !row.files?.length
    ) {
      close();
      if(["experiment","meeting"].includes(kind)){selectDoc("");setLab("");bind("");attachPdf(undefined)}
      start(row);
    } else setDraft(row);
  };
  const add = () => {
    prime(undefined);
    dialog("capture");
  };
  function focus(x: Item) {
    if (["meeting", "task", "event"].includes(x.kind)) last(x.id);
    if (x.date) {
      pick(x.date);
      if (page === "calendar" && mode > 1) interval(1);
    }
  }
  async function undoJob(id?: string) {
    if (saving.current) return;
    const old = state.current!;
    saving.current = true;
    try {
      const res = await undoRows(old.workspaceId, old.items, id);
      if (state.current?.root !== old.root) throw Error("工作区已切换");
      const next = await commit(res.changes);
      finish(old.workspaceId, res.id, "已撤销");
      receive(next);
      toast("已撤销");
      if (res.changes.some((t) => t.deleted && (t.id === lab || t.id === page)))
        navigate("calendar");
    } catch (e) {
      report(e);
    } finally {
      saving.current = false;
    }
  }
  function open(x: Item) {
    close();
    start(undefined);
    const real =
      state.current?.items.find((t) => t.id === x.id && !t.deleted) || x;
    opened10(real,snapshot?.workspaceId)
    if (["meeting", "task", "event"].includes(real.kind)) last(real.id);
    if (real.kind === "project") move8("overview","",real.id);
    else if(real.kind==="experiment"&&real.exp10)move8("experiments",real.id,real.projectId||personal10);
    else if(real.kind==="meeting"&&(page!=="meetings"||entry!==real.id))move8("meetings",real.id,real.projectId||personal10);
    else if (labKind(real)) {
      attachPdf(undefined);
      bind("");
      restrictTo(undefined);
      if (lab && lab !== real.id) trail((v) => [...v, lab]);
      selectDoc("");
      setLab(real.id);
    } else if (real.rev && optionsFor(real)) {
      setLab("");
      attachPdf(undefined);
      bind("");
      restrictTo(undefined);
      selectDoc(real.id);
      start(undefined);
    } else setDraft(real);
  }
  async function save(
    changes: Item[],
    msg = "已保存",
    stable?: string,
    expected?: Record<string, number>,
  ) {
    if (saving.current) throw Error("正在保存上一项，请稍后再试");
    const old = state.current!;
    if (old.workspaceId !== snapshot?.workspaceId) throw Error("工作区已切换");
    if (
      changes.some((row) => old.items.some((x) => x.id === row.id && x.locked8))
    )
      throw Error("已冻结，请创建修订");
    changes = scheduleRows(allocateNumbers(changes,old.items), old.items).map((t) =>
      taskState(
        t,
        old.items.find((x) => x.id === t.id),
      ),
    );
    for (const x of changes) {
      const issue = validatePlan(
        x,
        old.items.filter((t) => !t.deleted),
      );
      if (issue) throw Error(issue);
      if (
        x.kind === "delivery" &&
        x.status === "done" &&
        !x.plan?.receipts?.some((r: any) => r.full)
      )
        throw Error("请在高级排程中登记完整到件");
    }
    saving.current = true;
    try {
      const job = begin(old.workspaceId, changes, stable);
      let next: Snapshot;
      try {
        next = await commit(changes, job, expected);
      } catch (e) {
        finish(old.workspaceId, job, "需核对");
        throw e;
      }
      finish(old.workspaceId, job, "已保存");
      submittedCodes.current=new Map(changes.filter(t=>!t.rev&&t.number10).map(t=>[t.id,t]))
      receive(next);
      if (["meeting", "task", "event"].includes(changes[0].kind))
        last(changes[0].id);
      const undo = () => undoJob(job);
      if (msg)
        toast(msg, {
          duration: 4800,
          cancel: {
            label: "打开",
            onClick: () => {
              if (state.current?.workspaceId === old.workspaceId) {
                const t = state.current.items.find(
                  (i) => i.id === changes[0].id && !i.deleted,
                );
                if (t) open(t);
              }
            },
          },
          id: "change",
          action: { label: "撤销", onClick: () => void undo() },
        });
    } finally {
      saving.current = false;
    }
  }
  async function switchTo(which: string) {
    if (pending || saving.current) return;
    pause(true);
    alert("");
    try {
      await draftIdle();
      const s = await switchSpace(which);
      if (!s) return;
      toast.dismiss();
      mount(false);
      setDock(false);
      full(false);
      receive(connect(s));
      last("");
      bad("");
      navigate("calendar");
      pick(dateKey());
      interval(1);
      filter("");
      expand(false);
      toast("工作区已打开");
    } catch (e) {
      if (modal === "settings") alert(message(e));
      else if (!snapshot) bad(message(e));
      else report(e);
    } finally {
      pause(false);
    }
  }
  const a: Actions = {
    fileTask:delivery?undefined:fileTask,
    finishFiles:()=>requestFiles(undefined),
    route10:move8,scope10:scopeId10,
    date11:(t)=>{if(t.date){pick(t.date);interval(0);move8("tasks","日历",t.projectId||"");full(false)}},
    screen8:
      (page==="tasks"&&entry==="日历")||page === "calendar"
        ? "日历 " + day
        : page === "explore"
          ? "检索"
          : ({experiments:"实验",tasks:"日程与任务",files:"项目数据",meetings:"会议与汇报",overview:"总览",inbox:"收集箱"} as Record<string,string>)[page] || menus.find((x) => x[0] === page)?.[1] || "项目",
    launch8: launch,
    detach8,
    undo8: undoJob,
    switch8: (id) => restrictTo(id),
    reveal8: () => {
      mount(true);
      setDock(true);
    },
    avatar: snapshot?.avatar,
    items,
    ws: snapshot?.workspaceId,
    verify: (rows) =>
      rows.map((r) => {
        const assigned=!r.rev?submittedCodes.current.get(r.id):undefined
        if(assigned)r={...r,number10:assigned.number10,serial10:assigned.serial10,exp10:assigned.exp10}
        const x = state.current?.items.find((i) => i.id === r.id && !i.deleted);
        if (
          !x ||
          x.rev !== r.rev + 1 ||
          x.title !== r.title ||
          x.kind !== r.kind ||
          x.body !== r.body ||
          [
            "date",
            "time",
            "endTime",
            "status",
            "lead",
            "priority",
            "waitingFor",
            "parentId",
            "artifactOf",
            "follow",
            "methodId",
            "through",
            "projectId",
            "identifier",
            "archived",
            "pinned",
            "activity",
            "discussionId",
            "template8",
          ].some((key) => (x[key] ?? null) !== (r[key] ?? null)) ||
          !sameEvidence(r, x)
        )
          throw Error("读回不一致，请查看历史记录");
        return x;
      }),
    view: (v, d) => {
      if(["会议与汇报","收集箱","模板","数据","讨论"].includes(v)){move8(v==="收集箱"?"inbox":v==="模板"?"templates":v==="数据"?"files":"meetings","",agentProject?.id);return;}
      if(v==="实验"){move8("experiments","",agentProject?.id);return;}
      if(["任务","看板","任务看板"].includes(v)){move8("tasks",v.includes("看板")?"任务看板":"任务清单",agentProject?.id||p?.id);return;}
      const route8 = menus.find((t) => t[1] === v);
      if (route8 && v !== "文献") {
        move8(route8[0], "", v === "项目" ? "" : agentProject?.id);
        if (v === "日历" && d) pick(d);
        return;
      }
      if (v === "探索") {
        const pid = agentProject?.id || p?.id;
        move8("explore", "", pid);
        seedExplore({
          ...(d?.startsWith("{") ? JSON.parse(d) : {}),
          project: pid,
        });
        return;
      }
      if (["设置", "草稿", "回收站"].includes(v)) {
        settings();
        if (v !== "设置") pane(v);
        return;
      }
      if (
        ["文献", "总览", "数据集", "论文", "方法", "讨论", "看板"].includes(v)
      ) {
        const pid =
          v === "文献" && d !== undefined
            ? projects.find((x) => x.id === d)?.id
            : agentProject?.id || p?.id;
        if (v === "文献" || v === "数据集" || v === "论文" || v === "方法") {
          move8(
            v === "文献"
              ? "papers"
              : v === "数据集"
                ? "assets"
                : v === "论文"
                  ? "writing"
                  : "tasks",
            v === "方法" ? v : "",
            pid,
          );
          return;
        }
        move8(pid || "projects", !pid && v === "总览" ? "" : v);
        return;
      }
      if (v === "甘特图" || v === "时间线") {
        move8("tasks","时间线",agentProject?.id);
        return;
      }
      const ix = ["日", "周", "月", "年", "状态", "清单"].indexOf(v);
      move8(
        v === "记录" ? "notes" : v === "资产库" ? "assets" : "calendar",
        v === "资产库" ? "全部资产" : "",
        agentProject?.id,
      );
      if (ix >= 0) interval(ix);
      if (d) pick(d);
    },
    agent: (q, t, pdf) => {
      window.dispatchEvent(new Event("ros:chat88"))
      requestFiles(undefined);
      close();
      restrictTo(undefined);
      inquire(q);
      attachPdf(pdf);
      bind(t?.id || doc?.id || labItem?.id || "");
      wake((v) => v + 1);
      mount(true);
      setDock(true);
    },
    projects,
    save,
    open,
    create,
    file: (f) => {
      prime(undefined);
      deliver(f);
      dialog("capture");
    },
    capture: (x) => {
      prime(x);
      dialog("capture");
    },
    edit: (x) => setDraft(normalize(x)),
    reading,
    openPaper: (row, hash, page) => {
      open(row);
      readAt({ id: row.id, hash, page });
    },
    error: report,
    switchOpen: () => void switchTo("open"),
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        e.defaultPrevented ||
        draft ||
        modal ||
        !snapshot
      )
        return;
      if (e.ctrlKey || e.metaKey) {
        if (
          e.key.toLowerCase() === "z" &&
          !(e.target as HTMLElement)?.closest(
            "input,textarea,[contenteditable]",
          )
        ) {
          e.preventDefault();
          void undoJob();
        }
        if (e.key.toLowerCase() === "b") {
          e.preventDefault();
          expand((v) => !v);
        }
        if (page === "calendar" && !labItem && /^[1-5]$/.test(e.key)) {
          e.preventDefault();
          interval(Number(e.key) - 1);
        }
        if (e.key.toLowerCase() === "j") {
          e.preventDefault();
          if (dock) {
            setDock(false);
            full(false);
          } else a.agent?.("", labItem || doc);
        }
        if (e.key.toLowerCase() === "k") {
          e.preventDefault();
          dialog("search");
        }
        if (e.key.toLowerCase() === "n") {
          e.preventDefault();
          move8("inbox","quick",scopeId10)
          requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>(".capture88 textarea")?.focus())
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function manage(which: string) {
    pause(true);
    alert("");
    try {
      if (which === "backup") {
        const path = await call<string | null>("backup");
        if (path) alert("备份已核验并保存到 " + path);
      }
      if (which === "reindex") {
        receive(await call<Snapshot>("reindex"));
        alert("已从工作区重新读取记录并重建索引");
      }
      if (which === "folder") await call("show_folder");
    } catch (e) {
      alert(message(e));
    } finally {
      pause(false);
    }
  }
  if (!snapshot)
    return (
      <div className="loading">
        <WindowButtons />
        {bootError ? (
          <>
            <h2>工作区暂时打不开</h2>
            <p>{bootError}</p>
            <div className="row">
              <button className="btn" onClick={() => reload()}>
                重试
              </button>
              <button className="btn" onClick={a.switchOpen}>
                打开其他工作区
              </button>
              <button className="btn" onClick={() => switchTo("new")}>
                新建工作区
              </button>
              <button className="btn" onClick={() => switchTo("restore")}>
                从备份恢复
              </button>
            </div>
          </>
        ) : (
          <RefreshCw />
        )}
      </div>
    );
  const active8 = target || labItem || doc || context10 || p || projects.find(t=>t.id===workspaceProject);
  const sa10=scopeId10===personal10?{...a,items:items.filter(t=>!t.projectId&&t.kind!=="project")}:a;
  const at10=notebook ? (notebook.kind === "experiment" ? "experiments" : "meetings") : p ? "overview" : page;
  const narrow10=wide||focused88;
  const agentProject =
    agentScope !== undefined
      ? projects.find((x) => x.id === agentScope)
      : projects.find(
          (x) =>
            x.id ===
            (active8?.kind === "project"
              ? active8.id
              : active8?.projectId || workspaceProject),
        );
  const area8 =
    p || page === "notes" ? "projects" : page === "explore" ? "papers" : page;
  const title =
    labItem?.title ||
    p?.title ||
    menus.find((t) => t[0] === page)?.[1] ||
    (page === "explore" ? "检索" : "记录");
  const isMac = navigator.platform.includes("Mac");
  const back = () => {
    setLab(previous.at(-1) || "");
    trail((v) => v.slice(0, -1));
  };
  return (
    <div
      className={
        "shell os8 v10 "+(narrow10?"fold88 ":"")+(focused88?"focus88 ":"") + (dock ? "showDock8 " : "") + (large8 ? "fullAI8" : "")
      }
    >
      <Side10 key={snapshot.workspaceId} search={()=>dialog("search")} a={a} page={at10} entry={entry} pid={scopeId10} settings={settings} avatar={()=>dialog("avatar")} collapsed={narrow10} toggle={()=>expand(!wide)} />
      <Watch10 key={snapshot.workspaceId} a={a}/>
      {delivery&&fileTask&&<Delivery key={fileTask.key} a={a} task={fileTask} close={()=>requestFiles(undefined)}/>}
      <main className="column">
        <div className="row topbar">
          <div className="dragStrip" />
          {labItem && (
            <IconBtn title="返回" className="round" onClick={back}>
              <ArrowLeft />
            </IconBtn>
          )}
          {narrow10&&!focused88&&<button className="icon10" aria-label="展开目录" title="展开目录" onClick={()=>expand(false)}><PanelLeft/></button>}
          <Top10 doc={notebook||doc||labItem} a={a} page={at10} entry={entry} pid={scopeId10}/>
          {labItem && labItem.kind !== "run" && (
            <IconBtn title="编辑记录" onClick={() => setDraft(labItem)}>
              <PencilLine />
            </IconBtn>
          )}
          <div className="spacer titleDrag" />
          {recoveries.length > 0 && (
            <button
              className="btn draftsBtn"
              onClick={() => {
                settings();
                pane("草稿");
              }}
            >
              <PencilLine />
              草稿 {recoveries.length}
            </button>
          )}
          <Due
            ws={snapshot.workspaceId}
            items={items}
            manage={() => {
              settings();
              pane("智能体");
            }}
          />
          <IconBtn
            title={"智能工作台"}
            className="agentLaunch"
            aria-pressed={dock}
            onClick={() => {
              if (dock) {
                setDock(false);
                full(false);
              } else a.agent?.("", labItem || doc);
            }}
          >
            <Orbit />
          </IconBtn>
          <button title={focused88?"退出专注":"专注模式"} aria-label={focused88?"退出专注":"专注模式"} className="icon10" onClick={()=>{if(!focused88){was88.current={wide,dock};expand(true);setDock(false)}else{expand(was88.current.wide);setDock(was88.current.dock)}focus88(!focused88)}}>{focused88?<Minimize2/>:<Maximize2/>}</button>
          {!dock && <WindowButtons />}
        </div>
        {snapshot.warning && (
          <button className="notice" onClick={settings}>
            {snapshot.warning}
          </button>
        )}
        <Alarms
          key={snapshot.workspaceId}
          ws={snapshot.workspaceId}
          items={items}
          open={open}
        />
        <Tabs88 key={snapshot.workspaceId+scopeId10} a={sa10} active={doc||labItem||context10} close={()=>{if(doc){selectDoc("");bind("");attachPdf(undefined)}else move8(at10,"",scopeId10)}}/>
        <div className="stage grow">
          <Workbench
            key={snapshot.workspaceId}
            a={sa10}
            doc={doc}
            start={notebook?undefined:start8}
            cancel={() => start(undefined)}
            close={() => {
              selectDoc("");
              bind("");
              attachPdf(undefined);
            }}
            page={page}
            entry={entry}
            pid={workspaceProject}
            go={move8}
            project={p}
            collapsed={true}
            setCollapsed={expand}
            dock={dock}
          >
            {notebook?<Detail10 key={notebook.id} fresh item={notebook} a={a} rows={items} back={()=>{start(undefined);if(notebook.rev)move8(notebook.kind==="experiment"?"experiments":"meetings","",notebook.projectId||personal10)}}/>:labItem ? (
              <div className="glass stretch labSurface">
                <DataLab
                  key={labItem.id}
                  restore={() => {
                    settings();
                    pane("回收站");
                  }}
                  agent={() =>
                    a.agent?.(
                      "请检查表格字段，按独立单位核对纳排，提出分析方案。",
                      labItem,
                    )
                  }
                  item={labItem}
                  items={items}
                  save={save}
                  open={open}
                />
              </div>
            ) : page === "explore" ? (
              <Explore key={JSON.stringify(explore)} a={a} seed={explore} />
            ) : views10.includes(at10) ? (
              <Studio10 key={snapshot.workspaceId+scopeId10+at10} a={a} page={at10} entry={entry} calendar={<Calendar
                a={sa10} day={day} pick={pick} mode={mode>3?1:mode} setMode={m=>m===5?move8("tasks","清单",scopeId10):interval(m)}
                project={workspaceProject||""} filter={v=>move8("tasks","日历",v)}/>}/>
            ) : null}
          </Workbench>
        </div>
      </main>
      {(modal === "search" || modal === "capture") && (
        <Capture
          a={a}
          initialFile={incoming}
          project={chosen?.id}
          seed={seed}
          ws={snapshot.workspaceId}
          last={items.find((i) => i.id === lastId)}
          search={modal === "search"}
          undo={() => void undoJob()}
          close={close}
          ask={(t) => {
            inquire(t);
            dialog("");
            mount(true);
            setDock(true);
            wake((v) => v + 1);
          }}
          settings={settings}
          focus={focus}
        />
      )}
      {modal === "avatar" && (
        <Avatar
          avatar={snapshot.avatar}
          changed={(data) => {
            receive({ ...snapshot, avatar: data });
            close();
            toast("个人头像已更新");
          }}
          close={close}
        />
      )}
        <div hidden={!dock} className="agentContainer" onClickCapture={e=>{if((e.target as Element).closest(".aiTop8 button:not([aria-label='近况与记忆'])"))window.dispatchEvent(new Event("ros:chat88"))}}>
          <Companion key={"milo"+snapshot.workspaceId} a={a} project={agentProject}/>
          {mounted&&<Assistant
            key={snapshot.workspaceId}
            pdf={pdfContext}
            settings={() => {
              settings();
              pane("智能体");
            }}
            target={active8}
            initial={question}
            a={sa10}
            project={agentProject}
            expanded={large8}
            toggle={() => full(!large8)}
            close={() => {
              setDock(false);
              full(false);
            }}
          />}
        </div>
      {modal === "settings" && (
        <Modal
          label="设置"
          cls="settings studio71"
          onClose={() => {
            if (!pending) close();
          }}
        >
          <Head
            title="设置"
            onClose={() => {
              if (!pending) close();
            }}
          >
            <small title="Research OS">{appVersion}</small>
          </Head>
          <div className="settingsGrid71">
            <nav aria-label="设置分类" className="settingsNav71">
              {(
                [
                  ["工作区", PanelsTopLeft],
                  ["外观", Palette],
                  ["智能体", Bot],
                  ["操作历史", History],
                  ["草稿", FilePenLine],
                  ["归档项目", Archive],
                  ["回收站", Trash2],
                ] as const
              ).map(([name, Icon]) => (
                <button
                  key={name}
                  type="button"
                  aria-current={settingPane === name ? "page" : undefined}
                  onClick={() => {
                    pane(name);
                    alert("");
                  }}
                >
                  <Icon size={17} strokeWidth={1.7} />
                  <span>{name}</span>
                </button>
              ))}
            </nav>
            <section
              key={settingPane}
              className="settingsPage71"
              aria-label={settingPane + "设置"}
            >
              {settingPane !== "智能体" && (
                <h3 className="settingsTitle71">{settingPane}</h3>
              )}
              {settingPane === "智能体" ? (
                <><button className="action10" onClick={()=>{close();window.dispatchEvent(new CustomEvent("ros:show88",{detail:"记忆"}))}}>Milo 记忆与自动跟进</button>
                <Preferences
                  items={items}
                  ws={snapshot.workspaceId}
                  launch={(q, id) => {
                    close();
                    inquire(q);

                    restrictTo(id);
                    dialog("");
                    mount(true);
                    setDock(true);
                    wake((v) => v + 1);
                  }}
                /></>
              ) : settingPane === "外观" ? (
                <Looks end={close} />
              ) : settingPane === "操作历史" ? (
                <Journal
                  ws={snapshot.workspaceId}
                  items={snapshot.items}
                  undo={(id) => void undoJob(id)}
                />
              ) : settingPane === "草稿" ? (
                <div className="scroll recycle">
                  {recoveries.length ? (
                    recoveries.map((x) => (
                      <div key={x.id} className="row listLine">
                        <Glyph kind={x.kind} />
                        <button className="grow" onClick={() => setDraft(x)}>
                          {x.title || x.body.slice(0, 36) || labels[x.kind]}
                        </button>
                        <button className="btn" onClick={() => setDraft(x)}>
                          继续编辑
                        </button>
                        <IconBtn
                          title="丢弃草稿"
                          onClick={() =>
                            void draftWrite(x, true)
                              .then(() => {
                                refreshDrafts();
                                toast("已移除草稿", {
                                  action: {
                                    label: "撤销",
                                    onClick: () =>
                                      void draftWrite(x)
                                        .then(refreshDrafts)
                                        .catch(report),
                                  },
                                });
                              })
                              .catch(report)
                          }
                        >
                          <Trash2 />
                        </IconBtn>
                      </div>
                    ))
                  ) : (
                    <p className="sub">暂无待恢复的草稿</p>
                  )}
                </div>
              ) : settingPane === "工作区" ? (
                <>
                  <p className="path">
                    <Folder size={17} />
                    <span>{snapshot.root}</span>
                  </p>
                  <div className="manage">
                    <button disabled={pending} onClick={() => manage("folder")}>
                      <Folder />
                      查看目录
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => manage("reindex")}
                    >
                      <RefreshCw />
                      重新读取并索引
                    </button>
                    <button disabled={pending} onClick={() => switchTo("new")}>
                      <FolderPlus />
                      新建工作区
                    </button>
                    <button disabled={pending} onClick={a.switchOpen}>
                      <FolderOpen />
                      打开工作区
                    </button>
                    <button disabled={pending} onClick={() => manage("backup")}>
                      <DatabaseBackup />
                      创建独立备份
                    </button>
                    <button
                      disabled={pending}
                      onClick={() => switchTo("restore")}
                    >
                      <RotateCcw />
                      从备份恢复
                    </button>
                  </div>
                  <p className="sub">
                    恢复需选择空目录
                  </p>
                </>
              ) : (
                <div className="scroll recycle">
                  {snapshot.items
                    .filter((t) =>
                      settingPane === "归档项目" ? t.archived : t.deleted,
                    )
                    .map((t) => (
                      <div key={t.id} className="row listLine">
                        <Glyph kind={t.kind} />
                        <b className="grow">{t.title}</b>
                        <button
                          className="btn"
                          onClick={() =>
                            save(
                              [
                                {
                                  ...t,
                                  ...(t.archived ? { archived: false } : {}),
                                  deleted: false,
                                },
                              ],
                              "已恢复",
                            ).catch((e) => alert(message(e)))
                          }
                        >
                          <RotateCcw />
                          恢复
                        </button>
                      </div>
                    ))}
                  {!snapshot.items.some((t) =>
                    settingPane === "归档项目" ? t.archived : t.deleted,
                  ) && <p className="sub">暂无内容</p>}
                </div>
              )}
              {settingsError && <p className="notice">{settingsError}</p>}
            </section>
          </div>
        </Modal>
      )}
      {draft && (
        <Editor
          key={draft.id}
          a={a}
          initial={draft}
          close={close}
          after={(x) => {
            close();
            if (x.kind === "project" && !x.archived) {
              navigate(x.id);
              expand(false);
            } else if (x.kind === "project" && x.archived) navigate("calendar");
            else if (labKind(x) && !x.rev) open(x);
            else if (page === "calendar" && x.date && !labItem) pick(x.date);
          }}
        />
      )}
      <DesktopMenus
        onNew={add}
        search={() => dialog("search")}
        settings={settings}
      />
      <div className="toastRoot">
        <Toaster
          position="bottom-center"
          theme="light"
          visibleToasts={1}
          duration={2700}
        />
      </div>
    </div>
  );
}
document.addEventListener(
  "keydown",
  () => {
    document.documentElement.dataset.keys = "true";
  },
  true,
);
document.addEventListener(
  "pointerdown",
  () => {
    delete document.documentElement.dataset.keys;
  },
  true,
);
createRoot(document.getElementById("root")!).render(
  <Boundary>
    {(window as any).__dotsNotice?<Notice/>:<App/>}
  </Boundary>,
);
import "./agent/dock8.css";
import "./controls8.css";
import "./finish8.css";
import "./agent/receipt.css";
import "./buttons81.css";
import "./studio9.css";
import {Notice} from "./agent/DotsPanel"
import "./dots91.css"
import "./dots92.css"
import "./studio10.css"
import "./studio11.css"

import "./workspace88.css"
import "./polish89.css"
import "./finish110.css"
