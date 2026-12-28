import { useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  LockKeyhole,
  Milestone,
  Check,
  Orbit,
} from "lucide-react";
import {
  Item,
  dateKey,
  parseDay,
  weekStart,
  plannable,
  statuses,
} from "./model";
import { Actions } from "./types";
import { canMove } from "./reschedule";
import { gap, plus, schedule, segments, span } from "./timeline";
import { IconBtn } from "./ui";
import { DateInput } from "./DateInput";
import { planningHint } from "./planning";

type Move = {
  x: Item;
  start: string;
  end: string;
  mode: string;
  origin: number;
  unit: number;
  delta: number;
};
export function Gantt({ a, rows, p }: { a: Actions; rows: Item[]; p?: Item }) {
  const today = dateKey(),
    list = rows.filter(x=>plannable(x)&&["task","experiment"].includes(x.kind)),
    pending = list.filter((x) => !span(x));
  const [days, scale] = useState(28),
    [focus, set] = useState(today),
    [open, show] = useState(false),
    [unfinished, filter] = useState(false);
  const [draft, paint] = useState<Move>(),
    [saving, busy] = useState(false);
  const drag = useRef<Move | undefined>(undefined);
  const active = unfinished ? list.filter((t) => t.status !== "done") : list;
  const start = dateKey(weekStart(parseDay(focus))),
    end = plus(start, days - 1);
  const ticks = Array.from({ length: days }, (_, i) => plus(start, i));
  const parts = segments(active, start, days);
  const names = new Map(a.projects.map((t) => [t.id, t.title]));
  const groups = new Map<string, typeof parts>();
  for (const s of parts) {
    const id = s.x.projectId || "";
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(s);
  }
  const first = active
    .map((x) => span(x)?.start)
    .filter(Boolean)
    .sort()[0];
  const at = (n: number) => (n / days) * 100 + "%";
  async function commit(m: Move) {
    if (!m.delta || saving) return;
    busy(true);
    try {
      const x = schedule(
        m.x,
        m.mode === "end" ? m.start : plus(m.start, m.delta),
        plus(m.end, m.delta),
        a.items,
      );
      await a.save([x], "排期已更新");
    } catch (e) {
      a.error(e);
    } finally {
      busy(false);
    }
  }
  const clear = () => {
    drag.current = undefined;
    paint(undefined);
  };
  const blocked = active.filter(
    (x) => x.status !== "done" && span(x) && span(x)!.end < today,
  ).length;
  return (
    <section className="glass gantt column grow">
      <div className="ganttHead row">
        <IconBtn title="上一时段" onClick={() => set(plus(start, -days))}>
          <ChevronLeft />
        </IconBtn>
        <strong>
          {start.replaceAll("-", ".")} – {end.replaceAll("-", ".")}
        </strong>
        <IconBtn title="下一时段" onClick={() => set(plus(start, days))}>
          <ChevronRight />
        </IconBtn>
        <button className="btn" onClick={() => set(today)}>
          今天
        </button>
        <div className="switch">
          {[14, 28, 84].map((n, i) => (
            <button
              key={n}
              aria-pressed={n === days}
              className={n === days ? "active" : ""}
              onClick={() => scale(n)}
            >
              {["两周", "四周", "十二周"][i]}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => a.agent?.("查看排期", p)}>
          <Orbit size={15} />
          检查排期
        </button>
        <button
          className="btn primary"
          onClick={() => a.create("task", { projectId: p?.id, date: focus })}
        >
          <Plus size={15} />
          新建任务
        </button>
      </div>
      <div className="row ganttInfo">
        <span>{parts.length} 项在当前时段</span>
        <button onClick={() => show(!open)} aria-expanded={open}>
          未排期 {pending.length} <ChevronRight size={13} />
        </button>
        {blocked > 0 && (
          <button
            onClick={() =>
              set(
                active
                  .map((t) => t.status !== "done" && span(t)?.end)
                  .filter(Boolean)
                  .sort()[0] as string,
              )
            }
          >
            逾期 {blocked}
          </button>
        )}
        <span className="spacer" />
        <label className="row">
          <input
            type="checkbox"
            checked={unfinished}
            onChange={(e) => filter(e.target.checked)}
          />
          隐藏已完成
        </label>
        <DateInput
          type="date"
          value={focus}
          onChange={(e) => {
            if (e.target.value) set(e.target.value);
          }}
        />
      </div>
      {open && (
        <div className="unscheduled">
          {pending.length
            ? pending.map((x) => (
                <button key={x.id} onClick={() => a.edit(x)}>
                  <CalendarDays size={14} />
                  {x.title}
                </button>
              ))
            : "没有待排期的记录"}
        </div>
      )}
      <div className="ganttScroll grow scroll">
        <div
          className="ganttGrid"
          style={{ minWidth: days === 84 ? 880 : days === 28 ? 804 : 660 }}
        >
          <div
            className={"ganttLine ganttAxis" + (days <= 28 ? " withDates" : "")}
          >
            <span>任务与里程碑</span>
            <div className="axisWeeks">
              {ticks
                .filter((_, i) => i % 7 === 0)
                .map((t) => (
                  <div key={t}>
                    <span>
                      {+t.slice(5, 7)} 月 {+t.slice(8)} 日
                    </span>
                    {days <= 28 && (
                      <div className="weekDays">
                        {Array.from({ length: 7 }, (_, i) => {
                          const d = plus(t, i);
                          return (
                            <span key={i} className={d === today ? "now" : ""}>
                              {+d.slice(8)}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </div>
          {!parts.length && (
            <div className="dayEmpty">
              <CalendarDays />
              <span>这个时段暂无排期</span>
              {first && (
                <button className="btn" onClick={() => set(first)}>
                  前往最早排期
                </button>
              )}
            </div>
          )}
          {[...groups].map(([id, entries]) => (
            <div key={id}>
              {!p && (
                <div className="ganttGroup">
                  {names.get(id) || "独立记录"} · {entries.length}
                </div>
              )}
              {entries.map((s) => {
                const x = s.x,
                  movable = canMove(x) && !saving,
                  status = x.status || "todo",
                  moving = draft?.x.id === x.id ? draft : undefined,
                  extended = moving?.mode === "end";
                const l =
                    gap(s.start, start) + (extended ? 0 : moving?.delta || 0),
                  r = gap(s.end, start) + 1 + (moving?.delta || 0),
                  hint = planningHint(x, a.items);
                const tip = [
                  x.title,
                  statuses[status],
                  s.start + " — " + s.end,
                  hint,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div className="ganttLine" key={x.id}>
                    <button
                      className="ganttName"
                      title={tip}
                      onClick={() => a.open(x)}
                    >
                      {status === "done" ? (
                        <Check size={14} />
                      ) : movable ? (
                        <Milestone size={14} />
                      ) : (
                        <LockKeyhole size={13} />
                      )}{" "}
                      <span>{x.title}</span>
                    </button>
                    <div
                      className="ganttTrack"
                      style={{ backgroundSize: at(7) + " 100%" }}
                    >
                      {days <= 28 &&
                        ticks.map((day, i) =>
                          i % 7 === 5 ? (
                            <i
                              key={day}
                              style={{ left: at(i), width: at(2) }}
                            />
                          ) : null,
                        )}
                      {today >= start && today <= end && (
                        <div
                          className="todayLine"
                          style={{ left: at(gap(today, start) + 0.5) }}
                        />
                      )}
                      <button
                        className={
                          "durationBar " + status + (moving ? " moving" : "")
                        }
                        style={{
                          left: at(Math.max(0, l)),
                          width: at(
                            Math.max(0, Math.min(days, r) - Math.max(l, 0)),
                          ),
                        }}
                        title={tip}
                        aria-label={tip}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            clear();
                            return;
                          }
                          if (
                            !movable ||
                            !["ArrowLeft", "ArrowRight"].includes(e.key)
                          )
                            return;
                          e.preventDefault();
                          const delta = e.key === "ArrowLeft" ? -1 : 1;
                          void commit({
                            ...s,
                            mode: e.shiftKey ? "end" : "move",
                            delta,
                            unit: 1,
                            origin: 0,
                          });
                        }}
                        onClick={(e) => {
                          if (!saving && (!e.detail || !canMove(x))) a.edit(x);
                        }}
                        onPointerDown={(e) => {
                          if (!movable || e.button !== 0) return;
                          e.preventDefault();
                          e.currentTarget.focus();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          drag.current = {
                            ...s,
                            origin: e.clientX,
                            delta: 0,
                            mode: (e.target as Element).closest(".ganttResize")
                              ? "end"
                              : "move",
                            unit:
                              e.currentTarget.parentElement!.clientWidth / days,
                          };
                        }}
                        onPointerMove={(e) => {
                          const m = drag.current;
                          if (!m || m.x.id !== x.id) return;
                          const d = Math.round((e.clientX - m.origin) / m.unit);
                          m.delta =
                            m.mode === "end"
                              ? Math.max(gap(m.start, m.end), d)
                              : d;
                          paint({ ...m });
                        }}
                        onPointerCancel={clear}
                        onLostPointerCapture={clear}
                        onPointerUp={(e) => {
                          const m = drag.current;
                          clear();
                          if (m) {
                            const delta = Math.round(
                              (e.clientX - m.origin) / m.unit,
                            );
                            m.delta =
                              m.mode === "end"
                                ? Math.max(gap(m.start, m.end), delta)
                                : delta;
                            if (!m.delta) a.edit(x);
                            else void commit(m);
                          }
                        }}
                      >
                        <span>{r - l >= days / 8 ? statuses[status] : ""}</span>
                        {movable && !s.cutRight && (
                          <i className="ganttResize" title="拖动调整结束日" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <footer className="ganttFoot">
        {draft
          ? (draft.mode === "end"
              ? draft.start
              : plus(draft.start, draft.delta)) +
            " → " +
            plus(draft.end, draft.delta)
          : saving
            ? "正在保存排期…"
            : null}
      </footer>
    </section>
  );
}
