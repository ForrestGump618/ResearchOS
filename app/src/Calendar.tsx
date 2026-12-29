import {Segments} from "./Segments"
import { createPortal } from "react-dom";
import { clock } from "./commands";
import { Select } from "./Select";
import { useState, useEffect, useRef } from "react";
import {
  CalendarPlus,
  PanelRight,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  CalendarDays,
  CalendarCheck,
  Clock3,
  FolderOpen,
  FileUp,
  LockKeyhole,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";
import { addMonths, addYears, format } from "date-fns";
import {
  Item,
  statuses,
  labels,
  parseDay,
  dateKey,
  shift,
  weekStart,
  timeText,
  occupied,
} from "./model";
import { DatePop, IconBtn, Pop, Glyph } from "./ui";
import { milestones, planningHint, followUp } from "./planning";
import { canMove, movePlan, stepPlan } from "./reschedule";
import type { Actions } from "./types";

import { PanelTop, Columns3, LayoutGrid } from "lucide-react";
const modes = ["日", "周", "月", "年", "状态"];
const dow = "一二三四五六日";
type Node = { x: Item; d: string; t: string; name: string; derived: boolean };
const minute = (t: string) => +t.slice(0, 2) * 60 + (+t.slice(3) || 0);
function nodes(items: Item[]) {
  const entries: Node[] = [];
  for (const x of items) {
    if (x.date)
      entries.push({
        x,
        d: x.date,
        t: x.time || "",
        name: x.title,
        derived: false,
      });
    for (const m of milestones(x))
      entries.push({
        x,
        d: m.date,
        t: m.time,
        name: m.title + " · " + x.title,
        derived: true,
      });
  }
  return entries.sort(
    (a, b) => a.d.localeCompare(b.d) || a.t.localeCompare(b.t),
  );
}
function place(list: Node[]) {
  const result: (Node & { lane: number; count: number; duration: number })[] =
    [];
  let ends: number[] = [],
    group = 0;
  for (const n of list) {
    const start = minute(n.t),
      duration =
        n.x.endTime && !n.derived
          ? Math.max(1, minute(n.x.endTime) - start)
          : n.derived
            ? 15
            : 45;
    if (ends.every((t) => t <= start)) {
      ends = [];
      group = result.length;
    }
    let lane = ends.findIndex((t) => t <= start);
    if (lane < 0) lane = ends.length;
    ends[lane] = start + duration;
    result.push({ ...n, lane, count: ends.length, duration });
    for (let i = group; i < result.length; i++) result[i].count = ends.length;
  }
  return result;
}
export function Calendar({
  a,
  day,
  pick,
  mode,
  setMode,
  project,
  filter,
}: {
  a: Actions;
  day: string;
  pick: (s: string) => void;
  mode: number;
  setMode: (n: number) => void;
  project: string;
  filter: (p: string) => void;
}) {
  const { items, projects, open, create, save } = a;
  const [now, setNow] = useState(new Date()),
    [show, setShow] = useState(!matchMedia("(max-width:1100px)").matches),
    [type, kind] = useState(""),
    [status, phase] = useState(""),
    [allDay, full] = useState(false);
  useEffect(() => {
    const it = setInterval(() => setNow(new Date()), 30000);
    const media = matchMedia("(max-width:1100px)");
    const resize = () => setShow(!media.matches);
    media.addEventListener("change", resize);
    return () => {
      clearInterval(it);
      media.removeEventListener("change", resize);
    };
  }, []);
  const d = parseDay(day),
    today = dateKey(now),
    start = weekStart(d),
    monthStart = new Date(d.getFullYear(), d.getMonth(), 1);
  const first = mode === 2 ? weekStart(monthStart) : mode === 0 ? d : start;
  const days = Array.from(
    { length: mode === 0 ? 1 : mode === 2 ? 42 : 7 },
    (_, i) => dateKey(shift(first, i)),
  );
  const filtered = items.filter(
    (x) =>
      !x.inactive&&x.kind !== "project" && !x.exp10 &&
      (!project || x.projectId === project) &&
      (!type || x.kind === type) &&
      (!status || (x.status==="done"?"done":"todo")===status),
  );
  const all = nodes(filtered),
    on = (key: string) => all.filter((n) => n.d === key);
  const scheduled = on(day),
    stats = occupied(scheduled.filter((n) => !n.derived).map((n) => n.x));
  const follows = filtered
    .filter(
      (x) =>
        x.status !== "done" &&
        (x.follow || (x.kind === "delivery" && x.date && x.date <= today)),
    )
    .sort((x, y) =>
      (x.follow || x.date || "").localeCompare(y.follow || y.date || ""),
    );
  const color = (x: Item) =>
    projects.find((p) => p.id === x.projectId)?.color || "#778491";
  const add = (key = day, time = "") => {
    pick(key);
    a.create("task",{ date:key, time:time||undefined, projectId:project||undefined });
  };
  function move(dir: number) {
    pick(
      dateKey(
        mode === 3
          ? addYears(d, dir)
          : mode === 2
            ? addMonths(d, dir)
            : shift(d, (mode === 0 ? 1 : 7) * dir),
      ),
    );
  }
  const [moving, setMoving] = useState(false);
  const dragging = useRef<Item | undefined>(undefined);
  function applyMove(next: Item) {
    void save([next], "计划已移至 " + next.date + " " + (next.time || ""))
      .then(() => pick(next.date!))
      .catch(a.error);
  }
  function drag(x: Item, derived = false) {
    if (derived || !canMove(x)) return {};
    return {
      draggable: true,
      "aria-keyshortcuts":
        "Alt+ArrowRight Alt+ArrowLeft Alt+ArrowUp Alt+ArrowDown",
      onDragStart: (e: React.DragEvent) => {
        dragging.current = x;
        setMoving(true);
        e.dataTransfer.setData("text/plain", x.id);
        e.dataTransfer.effectAllowed = "move";
      },
      onDragEnd: () => {
        dragging.current = undefined;
        setMoving(false);
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.altKey && e.key.startsWith("Arrow")) {
          e.preventDefault();
          try {
            applyMove(stepPlan(x, e.key, items));
          } catch (e) {
            a.error(e);
          }
        }
      },
    };
  }
  function target(dayKey: string, time = "") {
    return {
      onDragOver: (e: React.DragEvent<HTMLElement>) => {
        if (dragging.current) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          e.currentTarget.classList.add("dropHere");
        }
      },
      onDragLeave: (e: React.DragEvent<HTMLElement>) =>
        e.currentTarget.classList.remove("dropHere"),
      onDrop: (e: React.DragEvent<HTMLElement>) => {
        const x = dragging.current;
        e.currentTarget.classList.remove("dropHere");
        if (!x) return;
        e.preventDefault();
        dragging.current = undefined;
        setMoving(false);
        try {
          applyMove(movePlan(x, dayKey, time, items));
        } catch (e) {
          a.error(e);
        }
      },
    };
  }
  const wrapper = useRef<HTMLDivElement>(null);
  const activeHours = all.filter((n) => n.t && days.includes(n.d));
  const min = allDay
    ? 0
    : Math.min(8, ...activeHours.map((n) => Math.floor(minute(n.t) / 60)));
  const max = allDay
    ? 24
    : Math.min(
        24,
        Math.max(
          19,
          ...activeHours.map((n) => Math.ceil((minute(n.t) + 56) / 60)),
          ...activeHours
            .filter((n) => !n.derived && n.x.endTime)
            .map((n) => Math.ceil(minute(n.x.endTime!) / 60)),
        ),
      );
  const hours = Array.from({ length: max - min }, (_, i) => i + min);
  const long = filtered.filter(
    (x) =>
      x.date &&
      x.through &&
      x.through > x.date &&
      x.date <= days.at(-1)! &&
      x.through >= days[0],
  );
  const renderNode = (n: Node, k: number, mini = false) => (
    <button
      key={k}
      {...drag(n.x, n.derived)}
      className={"tile " + (n.x.status || "") + (mini ? " mini" : "")}
      style={{ "--tag": color(n.x) } as React.CSSProperties}
      title={n.name + " " + n.t}
      onClick={() => {
        pick(n.d);
        open(n.x);
      }}
    >
      {n.t} {n.name}
    </button>
  );
  const nowMinute = now.getHours() * 60 + now.getMinutes();
  function agenda(n: Node, i: number) {
    const x = n.x,
      done = x.status === "done",
      special = n.derived || x.kind === "delivery" || !!x.plan?.started;
    const active =
      day === today &&
      !done &&
      n.t &&
      minute(n.t) <= nowMinute &&
      nowMinute <
        (x.endTime && !n.derived ? minute(x.endTime) : minute(n.t) + 30);
    const detail = planningHint(x, items);
    const owner=x.kind==="event"&&x.parentId?items.find(t=>t.id===x.parentId):undefined;
    return (
      <div
        className={
          "agendaItem row " +
          (active ? "current " : "") +
          (done ? "closed" : "")
        }
        key={i}
      >
        <button className="go grow" onClick={() => open(x)}>
          <span className="agendaTime">
            {n.t || "全天"}
            {x.fixed && <LockKeyhole size={12} />}
          </span>
          <span className="grow">
            <b>{n.name}</b>
          </span>
        </button>
        {owner&&<button className="owner6" aria-label={"所属任务 "+owner.title} onClick={()=>open(owner)}>{owner.title}</button>}
        {special ? (
          <IconBtn title="查看详情" onClick={() => open(x)}>
            <ArrowRight />
          </IconBtn>
        ) : (
          <IconBtn
            title={done ? "重新打开" : "完成"}
            onClick={() =>
              void save(
                [{ ...x, status: done ? "todo" : "done" }],
                done ? "已重新打开" : "已完成",
              ).catch(a.error)
            }
          >
            {done ? <CheckCircle2 /> : <span className="checkRing" />}
          </IconBtn>
        )}
      </div>
    );
  }
  const header = (key: string, i: number) => (
    <button
      className={
        "weekHead " +
        (key === day ? "sel " : "") +
        (key === today ? "today" : "")
      }
      key={key}
      aria-pressed={key === day}
      onClick={() => pick(key)}
    >
      <span>周{dow[(parseDay(key).getDay() + 6) % 7]}</span>
      <strong>{parseDay(key).getDate()}</strong>
    </button>
  );
  return (
    <section className="calendar column stretch">
      <div className="row toolbar calendarTools">
            {
              <>
                <h2>{format(d, mode === 3 ? "yyyy 年" : "yyyy 年 M 月")}</h2>
                <div className="switch arrows">
                  <IconBtn title="上一页" onClick={() => move(-1)}>
                    <ChevronLeft />
                  </IconBtn>
                  <IconBtn title="下一页" onClick={() => move(1)}>
                    <ChevronRight />
                  </IconBtn>
                </div>
                <button className="btn" onClick={() => pick(dateKey())}>
                  今天
                </button>
              </>
            }
            <div className="spacer" />
            <Pop
              title="筛选"
              button={
                <>
                  <ListFilter />
                  <span className="projFilter">
                    {projects.find((p) => p.id === project)?.title ||
                      "全部项目"}
                  </span>
                  {(type || status) && <span className="dot" />}
                </>
              }
            >
              {(close) => (
                <div className="column filterMenu">
                  <label>
                    项目
                    <Select
                      value={project}
                      onChange={(e) => filter(e.target.value)}
                    >
                      <option value="">全部项目</option>
                      {projects.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label>
                    类型
                    <Select value={type} onChange={(e) => kind(e.target.value)}>
                      <option value="">全部类型</option>
                      {[
                        ...new Set(
                          items
                            .filter((x) => x.kind !== "project")
                            .map((x) => x.kind),
                        ),
                      ].map((k) => (
                        <option key={k} value={k}>
                          {labels[k]}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label>
                    状态
                    <Select
                      value={status}
                      onChange={(e) => phase(e.target.value)}
                    >
                      <option value="">全部状态</option>
                      {Object.entries(statuses).filter(([k])=>["todo","done"].includes(k)).map(([k, v]) => (
                        <option value={k} key={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={allDay}
                      onChange={(e) => full(e.target.checked)}
                    />
                    显示全天 24 小时
                  </label>
                  <div className="row">
                    <button
                      onClick={() => {
                        filter("");
                        kind("");
                        phase("");
                      }}
                    >
                      重置
                    </button>
                    <span className="spacer" />
                    <button className="btn primary" onClick={close}>
                      完成
                    </button>
                  </div>
                </div>
              )}
            </Pop>
            <Segments label="日程视图">
              {modes.slice(0, 4).map((v, i) => (
                <button
                  key={v}
                  aria-label={v}
                  title={v + "视图"}
                  className={mode === i ? "active" : ""}
                  onClick={() => setMode(i)}
                >
                  {(() => {
                    const Icon = [PanelTop, Columns3, CalendarDays, LayoutGrid][
                      i
                    ];
                    return <Icon size={16} />;
                  })()}
                </button>
              ))}
            </Segments>
            <Pop
              title="更多视图"
              button={<span>{mode === 4 ? "状态" : "···"}</span>}
            >
              {(end) => (
                <div className="column">
                  <button
                    className="btn"
                    onClick={() => {
                      setMode(4);
                      end();
                    }}
                  >
                    状态看板
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      full(!allDay);
                      end();
                    }}
                  >
                    {allDay ? "收起空闲时段" : "显示全天 24 小时"}
                  </button>
                </div>
              )}
            </Pop>
            <IconBtn
              title={show ? "收起日程" : "展开日程"}
              className="round"
              onClick={() => {if(mode===5){setMode(1);setShow(true)}else setShow(!show)}}
            >
              <PanelRight />
            </IconBtn>
          </div>
      {mode<3&&filtered.some(t=>t.kind==="task"&&!t.date&&t.status!=="done"&&!t.fixed)&&<div className="unplanned10"><span>待安排</span>{filtered.filter(t=>t.kind==="task"&&!t.date&&t.status!=="done"&&!t.fixed).map(t=><button key={t.id} title={t.title} onClick={()=>open(t)} {...drag({...t,date:day})}>{t.title}</button>)}</div>}
      <div className="calendarLayout grow">
        <div className="glass calendarPane column">
          {mode===5?<div className="scroll grow agenda7">
          <div className="bar7"><h2 className="grow">本周安排</h2><button className="btn" onClick={()=>a.create("task",{date:day})}>新建任务</button><button className="btn primary" onClick={()=>a.create("event",{date:day})}>安排日程</button></div>
          {days.map(dt=>{
            const list=filtered.filter(x=>["task","event","meeting"].includes(x.kind)&&(x.date||x.dueOn)===dt).sort((a,b)=>Number(a.status==="done")-Number(b.status==="done")||(a.time||"").localeCompare(b.time||""))
            const date=parseDay(dt),weekend=[0,6].includes(date.getDay()),current=dt===today
            const add=()=>a.create("event",{date:dt})
            return <section key={dt} className={"dayLine7"+(current?" isToday7":"")+(weekend?" weekend7":"")+(day===dt?" selectedDay7":"")}>
              <button className="dayIndex7" aria-label={dt} onClick={()=>pick(dt)}><strong>{date.getDate()}</strong><span>{current?"今天":"周"+"日一二三四五六"[date.getDay()]}<small>{current?"周"+"日一二三四五六"[date.getDay()]:date.getMonth()+1+" 月"}</small></span></button>
              <div className="daySlots7" onClick={e=>{if(e.target===e.currentTarget)add()}}>
              {list.map(x=><div className="bar7 list7" key={x.id}><button aria-label={x.status==="done"?"重新打开":"完成"} className="round7" onClick={()=>a.save([{...x,status:x.status==="done"?"todo":"done"}]).catch(a.error)}>{x.status==="done"?"✓":""}</button><time>{[x.time,x.endTime].filter(Boolean).join(" – ")||"全天"}</time><button className="grow" style={{textDecoration:x.status==="done"?"line-through":undefined}} onClick={()=>a.open(x)}>{x.title}</button><small>{items.find(t=>t.id===x.parentId)?.title||a.projects.find(t=>t.id===x.projectId)?.title}</small></div>)}
              </div><button className="icon" title="安排日程" aria-label={dt+" 安排日程"} onClick={add}>＋</button></section>})}
          </div>:mode < 2 ? (
            <div
              className="column stretch timeGrid"
              style={
                {
                  "--cols": days.length,
                  "--hours": hours.length,
                } as React.CSSProperties
              }
            >
              <div className="timeRow dateHeader">
                <button
                  className="clockLabel"
                  onClick={() => full(!allDay)}
                  title="切换全天显示"
                >
                  <Clock3 />
                </button>
                {days.map(header)}
              </div>
              <div
                className="allRow"
                style={{
                  display:
                    moving ||
                    long.length ||
                    days.some((k) => on(k).some((t) => !t.t))
                      ? ""
                      : "none",
                }}
              >
                <div className="timeRow">
                  <span>全天</span>
                  {days.map((key) => (
                    <div key={key} className={key === day ? "highlight" : ""}>
                      {on(key)
                        .filter((n) => !n.t)
                        .map((n, i) => renderNode(n, i, true))}
                      <button
                        {...target(key)}
                        className="plusSlot"
                        aria-label={key + " 全天新建"}
                        onClick={() => add(key)}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                {long.map((x) => (
                  <div className="timeRow" key={x.id}>
                    <button
                      className="spanEvent"
                      style={{
                        gridColumn:
                          Math.max(0, days.indexOf(x.date!)) +
                          2 +
                          " / " +
                          (days.includes(x.through)
                            ? days.indexOf(x.through) + 3
                            : days.length + 2),
                        borderLeftColor: color(x),
                      }}
                      onClick={() => open(x)}
                    >
                      {x.date! < days[0] ? "‹ " : ""}
                      {x.title}　{x.through > days.at(-1)! ? "›" : ""}
                    </button>
                  </div>
                ))}
              </div>
              <div className="gridScroll grow" ref={wrapper}>
                <div className="timeRow clockGrid">
                  <div className="tickCol">
                    {hours.map((h) => (
                      <span key={h}>{String(h).padStart(2, "0")}:00</span>
                    ))}
                  </div>
                  {days.map((key) => (
                    <div
                      key={key}
                      className={
                        "dayCol " +
                        (key === day ? "highlight " : "") +
                        (parseDay(key).getDay() % 6 === 0 ? "weekend" : "")
                      }
                    >
                      {hours.map((h) => {
                        const t = String(h).padStart(2, "0") + ":00";
                        return (
                          <button
                            key={h}
                            {...target(key, t)}
                            tabIndex={-1}
                            aria-label={key + " " + t + " 新建日程"}
                            title={key + " " + t + " 新建日程"}
                            className="slot"
                            onClick={(e) => {
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              add(
                                key,
                                e.detail
                                  ? clock(
                                      h * 60 +
                                        Math.min(
                                          45,
                                          Math.max(
                                            0,
                                            Math.floor(
                                              ((e.clientY - rect.top) /
                                                rect.height) *
                                                4,
                                            ) * 15,
                                          ),
                                        ),
                                    )
                                  : t,
                              );
                            }}
                          >
                            <Plus size={14} />
                          </button>
                        );
                      })}
                      {place(on(key).filter((n) => !!n.t)).map(
                        (
                          { x, d, t, name, lane, count, duration, derived },
                          i,
                        ) => {
                          const top =
                            ((minute(t) - min * 60) / 60 / hours.length) * 100;
                          return (
                            <button
                              {...drag(x, derived)}
                              key={i}
                              title={
                                name +
                                "　" +
                                (derived ? t : timeText(x)) +
                                "　" +
                                planningHint(x, items)
                              }
                              className={
                                "tile clockTile " +
                                x.status +
                                (duration < 20
                                  ? " micro"
                                  : duration < 52
                                    ? " short"
                                    : duration >= 85
                                      ? " tall"
                                      : "")
                              }
                              style={
                                {
                                  "--tag": color(x),
                                  top: top + "%",
                                  left:
                                    "calc(" + (lane / count) * 100 + "% + 3px)",
                                  width: "calc(" + 100 / count + "% - 6px)",
                                  height:
                                    "max(3px, calc(" +
                                    (duration / 60 / hours.length) * 100 +
                                    "% - 2px))",
                                } as React.CSSProperties
                              }
                              onClick={() => {
                                pick(d);
                                open(x);
                              }}
                            >
                              <b>
                                {x.status === "done" ? "✓ " : ""}
                                {name}
                              </b>
                              {!derived && canMove(x) && (
                                <span
                                  className="stretchEnd"
                                  draggable={false}
                                  onClick={(e) => e.stopPropagation()}
                                  onPointerDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const tile = e.currentTarget.parentElement!,
                                      box =
                                        tile.parentElement!.getBoundingClientRect();
                                    const before = tile.style.height;
                                    const at = (ev: PointerEvent) =>
                                      Math.min(
                                        1439,
                                        Math.max(
                                          minute(t) + 1,
                                          Math.round(
                                            (((ev.clientY - box.top) /
                                              box.height) *
                                              hours.length *
                                              60 +
                                              min * 60) /
                                              15,
                                          ) * 15,
                                        ),
                                      );
                                    const move = (ev: PointerEvent) => {
                                      tile.style.height =
                                        ((at(ev) - minute(t)) /
                                          60 /
                                          hours.length) *
                                          100 +
                                        "%";
                                    };
                                    const clear = () => {
                                      tile.style.height = before;
                                      window.removeEventListener(
                                        "pointermove",
                                        move,
                                      );
                                      window.removeEventListener(
                                        "pointerup",
                                        up,
                                      );
                                      window.removeEventListener(
                                        "pointercancel",
                                        clear,
                                      );
                                    };
                                    const up = (ev: PointerEvent) => {
                                      clear();
                                      if (
                                        Math.abs(ev.clientY - e.clientY) > 3 &&
                                        at(ev) < 1440
                                      )
                                        applyMove({
                                          ...x,
                                          endTime: clock(at(ev)),
                                        });
                                    };
                                    window.addEventListener(
                                      "pointermove",
                                      move,
                                    );
                                    window.addEventListener("pointerup", up);
                                    window.addEventListener(
                                      "pointercancel",
                                      clear,
                                    );
                                  }}
                                />
                              )}
                              <small>
                                {x.fixed && <LockKeyhole size={11} />}{" "}
                                {derived ? t : timeText(x)}
                              </small>
                            </button>
                          );
                        },
                      )}
                      {key === today &&
                        nowMinute >= min * 60 &&
                        nowMinute < max * 60 && (
                          <span
                            className="nowLine"
                            style={{
                              top:
                                ((nowMinute - min * 60) / 60 / hours.length) *
                                  100 +
                                "%",
                            }}
                          />
                        )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : mode === 2 ? (
            <div className="monthGrid">
              {[...dow].map((w) => (
                <b key={w}>周{w}</b>
              ))}
              {days.map((key) => (
                <div
                  {...target(key)}
                  key={key}
                  className={
                    (key === day ? "sel " : "") +
                    (parseDay(key).getMonth() !== d.getMonth() ? "dull" : "")
                  }
                  onClick={() => pick(key)}
                >
                  <button
                    className={key === today ? "today" : ""}
                    onDoubleClick={() => setMode(0)}
                  >
                    {parseDay(key).getDate()}
                  </button>
                  {on(key)
                    .slice(0, 2)
                    .map((n, i) => renderNode(n, i, true))}
                  {on(key).length > 2 && (
                    <small>另有 {on(key).length - 2} 项</small>
                  )}
                </div>
              ))}
            </div>
          ) : mode === 3 ? (
            <div className="yearGrid">
              {Array.from({ length: 12 }, (_, i) => {
                const key = dateKey(new Date(d.getFullYear(), i, 1)),
                  group = all.filter(
                    (n) => n.d.slice(0, 7) === key.slice(0, 7),
                  );
                return (
                  <section key={i}>
                    <button
                      onClick={() => {
                        pick(key);
                        setMode(2);
                      }}
                    >
                      {i + 1} 月 <ChevronRight size={14} />
                    </button>
                    {group.slice(0, 5).map((n, j) => (
                      <button
                        className="yearLine"
                        key={j}
                        onClick={() => {
                          pick(n.d);
                          open(n.x);
                        }}
                      >
                        <span
                          className="dot"
                          style={{ background: color(n.x) }}
                        />
                        {n.d.slice(-2)}　{n.name}
                      </button>
                    ))}
                    {group.length > 5 && (
                      <small>另有 {group.length - 5} 项</small>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="scroll padded">
              {["逾期", "今天", "即将到来", "日期未定"].map((name, i) => {
                const list = filtered
                  .filter(
                    (x) =>
                      x.status !== "done" &&
                      (x.follow ||
                        x.date ||
                        ["task", "experiment", "delivery", "analysis"].includes(
                          x.kind,
                        )),
                  )
                  .filter((x) => {
                    const next = x.follow || x.date;
                    return (
                      (!next
                        ? 3
                        : next < today
                          ? 0
                          : next === today
                            ? 1
                            : 2) === i
                    );
                  })
                  .sort((x, y) =>
                    (x.follow || x.date || "").localeCompare(
                      y.follow || y.date || "",
                    ),
                  );
                return (
                  <section className="stateList" key={i}>
                    <h3>{name}</h3>
                    {list.map((x) => (
                      <button
                        className="listLine"
                        key={x.id}
                        onClick={() => open(x)}
                      >
                        <Glyph kind={x.kind} />
                        <b>{x.title}</b>
                        <span className="spacer" />
                        {planningHint(x, items) ||
                          statuses[x.status || "todo"]}{" "}
                        <small>{x.follow || x.date}</small>
                      </button>
                    ))}
                    {!list.length && <small>暂无事项</small>}
                  </section>
                );
              })}
            </div>
          )}
        </div>
        {show && mode!==5 && (
          <>
            <button
              className="drawerMask"
              aria-label="收起抽屉"
              onClick={() => setShow(false)}
            />
            <aside className="sideDay column">
              <section className="glass padded grow scroll">
                <div className="row">
                  <h2>
                    {format(d, "M 月 d 日")}　周{dow[(d.getDay() + 6) % 7]}
                  </h2>
                  <span className="spacer" />
                  <IconBtn
                    title="新建日程"
                    className="round"
                    onClick={() => add()}
                  >
                    <Plus />
                  </IconBtn>
                </div>
                {stats.overlap && <small>部分时段重叠</small>}
                {scheduled.length ? (
                  <div className="agendaList">{scheduled.map(agenda)}</div>
                ) : (
                  <div className="dayEmpty">
                    <CalendarCheck size={34} />
                    <span>这一天还没有安排</span>
                    <button className="btn" onClick={() => add()}>
                      <CalendarPlus />
                      添加日程
                    </button>
                  </div>
                )}
                {!items.length && (
                  <div className="emptyActions">
                    <button onClick={a.switchOpen}>
                      <FolderOpen />
                      打开工作区
                    </button>
                    <button onClick={() => create("dataset")}>
                      <FileUp />
                      导入数据
                    </button>
                  </div>
                )}
              </section>
              {follows.length > 0 && (
                <section className="glass padded scroll followPane">
                  <h2>需要跟进</h2>
                  {follows.map((x) => (
                    <div className="agendaItem row" key={x.id}>
                      <button className="go grow" onClick={() => open(x)}>
                        <span className="grow">
                          <b>{x.title}</b>
                          <small
                            className={
                              (x.follow || x.date)! < today ? "warn" : ""
                            }
                          >
                            {x.follow ? x.follow + " 跟进" : x.date + " 待交付"}
                          </small>
                        </span>
                      </button>
                      {x.follow ? (
                        <button
                          className="btn small"
                          onClick={() =>
                            void save([followUp(x)], "已记录跟进").catch(
                              a.error,
                            )
                          }
                        >
                          <Check />
                          已跟进
                        </button>
                      ) : (
                        <IconBtn title="登记进展" onClick={() => open(x)}>
                          <ArrowRight />
                        </IconBtn>
                      )}
                    </div>
                  ))}
                </section>
              )}
            </aside>
          </>
        )}
      </div>
    </section>
  );
}
