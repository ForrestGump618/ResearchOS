import { useState, useRef } from "react";
import {
  ChevronRight,
  ChevronDown,
  Check,
  CalendarDays,
  Plus,
  ChevronLeft,
} from "lucide-react";
import { Item, dateKey } from "./model";
import { Actions } from "./types";
import { gap, plus, schedule } from "./timeline";
import { periods, Scale } from "./studio";
import { IconBtn } from "./ui";
import { canMove } from "./reschedule";

export function TimeMap({
  a,
  rows,
  p,
}: {
  a: Actions;
  rows: Item[];
  p?: Item;
}) {
  const [at, go] = useState(dateKey()),
    [scale, set] = useState<Scale>("季"),
    [collapsed, fold] = useState<string[]>([]);
  const range = periods(at, scale),
    now = gap(dateKey(), range.start);
  const tasks = rows.filter((x) => x.kind === "task" && !x.inactive);
  const taskById=new Map(tasks.map(t=>[t.id,t]))
  const childrenByTask=new Map<string,Item[]>()
  const nested=new Set<string>()
  for(const t of tasks){
    const parent=taskById.get(t.parentId||"")
    if(!parent||parent.projectId!==t.projectId) continue
    const seen=new Set([t.id])
    let cursor:Item|undefined=parent
    while(cursor&&!seen.has(cursor.id)){
      seen.add(cursor.id)
      cursor=taskById.get(cursor.parentId||"")
    }
    if(cursor)continue
    const list=childrenByTask.get(parent.id)||[]
    list.push(t)
    childrenByTask.set(parent.id,list)
    nested.add(t.id)
  }
  const pct = (n: number) => (100 * n) / range.days + "%";
  const [preview, move] = useState<{ id: string; days: number }>();
  const start = useRef<{
    x: number;
    w: number;
    mode: string;
    days: number;
  } | null>(null);
  function save(x: Item, delta: number, mode: string) {
    try {
      const from = plus(x.date!, mode === "end" ? 0 : delta);
      const end = plus(x.through || x.date!, mode === "begin" ? 0 : delta);
      const next = schedule(x, from, end, a.items);
      if (x.dueOn && mode === "move") next.dueOn = plus(x.dueOn, delta);
      void a.save([next], "已调整排期").catch(a.error);
    } catch (e) {
      a.error(e);
    }
  }
  function row(x:Item, depth=0):React.ReactNode {
    const children=childrenByTask.get(x.id)||[]
    const days = x.id === preview?.id ? preview.days : 0;
    const left = x.date
      ? gap(x.date, range.start) + (start.current?.mode === "end" ? 0 : days)
      : 0;
    const right = x.date
      ? gap(x.through || x.date, range.start) +
        (start.current?.mode === "begin" ? 0 : days)
      : 0;
    const begin = Math.max(left, 0),
      len = Math.min(right + 1, range.days) - begin;
    return (
      <div key={x.id}>
        <div className={"tmRow8" + (x.status === "done" ? " muted8" : "")}>
          <div className="tmName8" style={{ paddingLeft: 8+Math.min(depth,4)*18 }}>
            {children.length > 0 && (
              <button aria-label="展开或收起子任务" onClick={() => toggle(x.id)}>
                {collapsed.includes(x.id) ? <ChevronRight /> : <ChevronDown />}
              </button>
            )}
            {x.status === "done" && <Check size={14} />}
            <button className="crop" title={x.title} onClick={() => a.open(x)}>
              {x.title}
            </button>
          </div>
          <div className="tmLane8">
            {range.ticks.map((t) => (
              <i key={t.offset} style={{ left: pct(t.offset) }} />
            ))}
            {now >= 0 && now < range.days && (
              <i className="now8" style={{ left: pct(now + 0.5) }} />
            )}
            {!x.date ? (
              <button onClick={() => a.open(x)} className="tmBlank8">
                安排时间
              </button>
            ) : len > 0 ? (
              <button
                className={"tmBar8 " + (right === left ? "tmDot8" : "")}
                style={{
                  left: pct(begin),
                  width: pct(len),
                  backgroundColor: children.length ? "#7794a6" : "#9cb7cb",
                }}
                title={[
                  x.title,
                  plus(range.start, left),
                  plus(range.start, right),
                ].join(" · ")}
                onKeyDown={(e) => {
                  if (e.key === "Enter") a.open(x);
                  else if (
                    e.altKey &&
                    ["ArrowLeft", "ArrowRight"].includes(e.key)
                  )
                    save(x, e.key === "ArrowLeft" ? -1 : 1, "move");
                }}
                onPointerDown={(e) => {
                  if (e.button !== 0 || x.locked8) return;
                  const b = e.currentTarget;
                  b.setPointerCapture(e.pointerId);
                  const mode = (e.target as HTMLElement).dataset.edge || "move";
                  start.current = {
                    x: e.clientX,
                    w: b.parentElement!.clientWidth,
                    mode,
                    days: 0,
                  };
                }}
                onPointerMove={(e) => {
                  const st = start.current;
                  if (
                    !st ||
                    !e.currentTarget.hasPointerCapture(e.pointerId) ||
                    !canMove(x)
                  )
                    return;
                  let d = Math.round(((e.clientX - st.x) * range.days) / st.w);
                  const length = gap(x.through || x.date!, x.date!);
                  if (st.mode === "begin") d = Math.min(length, d);
                  if (st.mode === "end") d = Math.max(-length, d);
                  st.days = d;
                  move({ id: x.id, days: d });
                }}
                onPointerCancel={() => {
                  start.current = null;
                  move(undefined);
                }}
                onPointerUp={(e) => {
                  const st = start.current;
                  start.current = null;
                  move(undefined);
                  if (!st) return;
                  if (!st.days) a.open(x);
                  else save(x, st.days, st.mode);
                }}
              >
                {left === right ? (
                  <span>{x.title.slice(0, 12)}</span>
                ) : (
                  <>
                    <b data-edge="begin" />
                    <b data-edge="end" />
                  </>
                )}
              </button>
            ) : (
              <button className="tmBlank8" onClick={() => go(x.date!)}>
                {x.date} ↗
              </button>
            )}
          </div>
        </div>
        {!collapsed.includes(x.id) && children.map((t) => row(t, depth+1))}
      </div>
    );
  }
  function toggle(id: string) {
    fold((v) => (v.includes(id) ? v.filter((k) => k !== id) : [...v, id]));
  }
  const groups = p
    ? [p]
    : [...a.projects.filter((t) => !t.archived), { id: "", title: "独立任务" }];
  return (
    <div className="tm8 stack8">
      <div className="bar8">
        <button className="btn" onClick={() => go(dateKey())}>
          今天
        </button>
        <IconBtn title="上一时段" onClick={() => go(range.move(-1))}>
          <ChevronLeft />
        </IconBtn>
        <b>{range.title}</b>
        <IconBtn title="下一时段" onClick={() => go(range.move(1))}>
          <ChevronRight />
        </IconBtn>
        <span className="spacer" />
        <div className="seg8">
          {(["月", "季", "年"] as const).map((k) => (
            <button key={k} aria-pressed={scale === k} onClick={() => set(k)}>
              {k}
            </button>
          ))}
        </div>
        <IconBtn
          title="新建任务"
          onClick={() => a.create("task", { projectId: p?.id, date: at })}
        >
          <Plus />
        </IconBtn>
      </div>
      <div className="scroll8">
        <div style={{ minWidth: scale === "月" ? 890 : 750 }}>
          <div className="tmRow8 tmHead8">
            <div className="tmName8">任务</div>
            <div className="tmLane8">
              {range.ticks.map((t) => (
                <span key={t.offset} style={{ width: pct(t.length) }}>
                  {t.label}
                </span>
              ))}
            </div>
          </div>
          {groups.map((g) => {
            const list = tasks
              .filter(
                (t) =>
                  (t.projectId || "") === g.id &&
                  !nested.has(t.id),
              )
              .sort((a, b) => (a.date || "z").localeCompare(b.date || "z"));
            return list.length ? (
              <div key={g.id}>
                <button className="tmGroup8" onClick={() => toggle(g.id)}>
                  {collapsed.includes(g.id) ? (
                    <ChevronRight />
                  ) : (
                    <ChevronDown />
                  )}
                  {g.title}
                </button>
                {!collapsed.includes(g.id) && list.map((t) => row(t))}
              </div>
            ) : null;
          })}
          {!tasks.length && (
            <button
              className="blank8"
              onClick={() => a.create("task", { date: at, projectId: p?.id })}
            >
              <CalendarDays />
              安排第一项任务
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
