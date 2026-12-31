import { addDays, differenceInCalendarDays } from "date-fns";
import { type Item, dateKey, parseDay } from "./model";
import {
  planOf,
  dependency,
  resourceProblem,
  datasetBlocker,
  label,
} from "./planning/rules";
import { estimate } from "./schedule88";

const DAY = 1440,
  HORIZON = 731;
const mins = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
type Span = { start: number; end: number };
type Slot = Span & { id: string };
export type Line89 = {
  id: string;
  title: string;
  minutes: number;
  milestone: boolean;
  depends: string[];
  issue?: string;
  start?: string;
  finish?: string;
  late?: number;
  waiting?: boolean;
  fixed?: boolean;
};
export type Schedule89 = {
  daily?: number;
  deadline?: string;
  daysOff?: string[];
};
export const validEstimate89 = (v: number) =>
  Number.isInteger(v) && v > 0 && v <= 60000;
const isDate = (s?: string): s is string =>
  !!s && /^\d{4}-\d\d-\d\d$/.test(s) && dateKey(parseDay(s)) === s;
const validTime = (s?: string): s is string =>
  !!s && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
const busyKind = new Set(["task", "meeting", "event", "delivery"]);

// Work in local calendar minutes. A DST change must never add or subtract an hour of work.
export function projectForecast(
  project: Item,
  items: Item[],
  now = new Date(),
  override: Schedule89 = {},
  factor = 1,
) {
  const settings: Schedule89 = { ...project.forecast89, ...override };
  const daily = settings.daily ?? 480;
  if (!Number.isInteger(daily) || daily < 1 || daily > 480)
    throw Error("每天的可用时间应在 1 到 480 分钟之间");
  const daysOff = new Set((settings.daysOff || []).filter(isDate));
  const deadline = isDate(settings.deadline) ? settings.deadline : undefined;
  const archived = new Set(
    items
      .filter((t) => t.kind === "project" && (t.archived || t.deleted))
      .map((t) => t.id),
  );
  const active = items
    .filter((t) => !archived.has(t.projectId || ""))
    .filter((t) => !t.deleted && !t.inactive && !t.archived);
  const tasks = active.filter(
    (t) =>
      t.projectId === project.id && t.kind === "task" && t.status !== "done",
  );
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const today = dateKey(now),
    current =
      now.getHours() * 60 + now.getMinutes() + (now.getSeconds() ? 1 : 0);
  const offset = (d: string) =>
    differenceInCalendarDays(parseDay(d), now) * DAY;
  const show = (n: number) =>
    dateKey(addDays(now, Math.floor(n / DAY))) + " " + clock(n % DAY);
  const fixed = new Map<string, Slot>(),
    busy = new Map<number, Slot[]>();
  const blocked = new Map<string, string>();
  const windows: Span[] = [];
  const capacity = new Map<number, number>();
  const book = (b: Slot) => {
    if (byId.has(b.id)) fixed.set(b.id, b);
    for (
      let d = Math.max(0, Math.floor(b.start / DAY));
      d < Math.min(HORIZON, Math.ceil(b.end / DAY));
      d++
    ) {
      const list = busy.get(d) || [];
      for (const prev of list)
        if (prev.start < b.end && b.start < prev.end && prev.id !== b.id) {
          blocked.set(prev.id, "日程冲突");
          blocked.set(b.id, "日程冲突");
        }
      list.push(b);
      busy.set(d, list);
    }
  };
  for (const t of active) {
    if (t.status === "done" || t.status === "waiting" || !busyKind.has(t.kind))
      continue;
    if (
      t.kind === "event" &&
      t.parentId &&
      active.some(
        (parent) =>
          parent.id === t.parentId &&
          parent.kind === "task" &&
          parent.status !== "done" &&
          parent.date === t.date &&
          parent.time === t.time,
      )
    )
      continue;
    const booking = planOf(t).resources?.find(
      (r) => !r.optional && r.booking === "confirmed" && r.slot,
    );
    const day = booking?.slot?.slice(0, 10) || t.date;
    if (!isDate(day)) continue;
    const time = booking?.slot?.slice(11, 16) || t.time;
    const until = booking?.until?.slice(0, 10) || t.through || day;
    const endTime = booking?.until?.slice(11, 16) || t.endTime;
    const start = offset(day) + (validTime(time) ? mins(time) : 0);
    let end = validTime(endTime)
      ? offset(until) + mins(endTime)
      : start + (estimate(t) || 45);
    if (!validTime(time)) {
      if (!t.fixed && t.kind === "task" && until === day) continue;
      end = offset(until) + DAY;
    }
    if (!Number.isFinite(end) || end <= start) {
      blocked.set(t.id, "核对日程时间");
      continue;
    }
    if (end <= current) {
      if (t.fixed || booking) blocked.set(t.id, "原时段已过");
      continue;
    }
    book({ start, end, id: t.id });
    if (validTime(time) && estimate(t) > end - start)
      blocked.set(t.id, "已排时段短于估时");
  }
  // Merge busy spans before charging the day's budget so overlaps are counted once.
  // Daily project capacity includes the project's timed commitments. Other calendar
  // events remove actual time slots, but don't spend the project's effort budget.
  for (let d = 0; d < HORIZON && tasks.length; d++) {
    const day = addDays(now, d);
    if (day.getDay() === 0 || day.getDay() === 6 || daysOff.has(dateKey(day)))
      continue;
    const taken = (busy.get(d) || []).sort((a, b) => a.start - b.start);
    let remaining = daily;
    for (const [lo, hi] of [
      [540, 720],
      [780, 1080],
    ]) {
      let cursor = Math.max(d * DAY + lo, Math.ceil(current / 15) * 15);
      const stop = d * DAY + hi;
      for (const b of taken) {
        if (b.start >= stop || b.end <= cursor) continue;
        if (cursor < b.start) windows.push({ start: cursor, end: b.start });
        if (byId.has(b.id))
          remaining -= Math.max(
            0,
            Math.min(stop, b.end) - Math.max(cursor, b.start),
          );
        cursor = Math.max(cursor, b.end);
      }
      if (cursor < stop) windows.push({ start: cursor, end: stop });
    }
    capacity.set(d, Math.max(0, remaining));
  }
  const finish = new Map<string, number>(),
    lines = new Map<string, Line89>();
  const children = new Map<string, string[]>(),
    indegree = new Map<string, number>();
  for (const t of tasks) {
    const deps = new Set<string>();
    let issue = blocked.get(t.id);
    for (const req of planOf(t).needs || []) {
      const unmet = dependency(req, active);
      if (!unmet) continue;
      if (req.gate === "done" && byId.has(req.id)) deps.add(req.id);
      else issue ||= unmet;
    }
    for (const id of deps) {
      const a = children.get(id) || [];
      a.push(t.id);
      children.set(id, a);
    }
    indegree.set(t.id, deps.size);
    const waiting = t.status === "waiting";
    const line: Line89 = {
      id: t.id,
      title: t.title,
      minutes: waiting
        ? 0
        : estimate(t) || (fixed.has(t.id) && validTime(t.time) ? 45 : 0),
      milestone: !!t.milestone10,
      depends: [...deps],
      issue,
      waiting,
      fixed: fixed.has(t.id),
    };
    lines.set(t.id, line);
  }
  // Visit the earliest commitments first and schedule each unfinished prerequisite
  // before its dependent. Use an explicit stack so long chains do not overflow.
  const due = (t: Item) =>
    fixed.has(t.id)
      ? show(fixed.get(t.id)!.start)
      : (t.dueOn || "9999-12-31") + " 23:59";
  const order = (a: Item, b: Item) =>
    due(a).localeCompare(due(b)) || a.id.localeCompare(b.id);
  const seen = new Set<string>(),
    queue: Item[] = [];
  for (const root of tasks.slice().sort(order)) {
    const stack: [Item, boolean][] = [[root, false]];
    while (stack.length) {
      const [t, visited] = stack.pop()!;
      if (visited) {
        queue.push(t);
        continue;
      }
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      stack.push([t, true]);
      for (const prior of lines
        .get(t.id)!
        .depends.map((k) => byId.get(k)!)
        .sort(order)
        .reverse())
        stack.push([prior, false]);
    }
  }
  for (const t of queue) {
    const line = lines.get(t.id)!;
    if (indegree.get(t.id)) continue;
    for (const id of children.get(t.id) || [])
      indegree.set(id, indegree.get(id)! - 1);
    let ready = current;
    for (const id of line.depends) {
      const prior = finish.get(id);
      if (prior == null) line.issue ||= "前置任务待处理";
      else ready = Math.max(ready, prior);
    }
    if (line.issue) continue;
    const p = planOf(t);
    const endLimit = HORIZON * DAY;
    const reserved = fixed.get(t.id);
    const slot: Span[] = [];
    let start = ready,
      end = ready;
    if (line.waiting) {
      if (!isDate(t.dueOn) || t.dueOn < today) {
        line.issue = "待确认交付日";
        continue;
      }
      end = offset(t.dueOn) + DAY - 1;
      if (end < ready) {
        line.issue = "交付早于前置完成";
        continue;
      }
    } else if (reserved) {
      if (
        line.depends.length &&
        line.depends.some((id) => finish.get(id)! > reserved.start)
      ) {
        line.issue = "前置任务赶不上已排时段";
        continue;
      }
      start = reserved.start;
      end = reserved.end;
      if (end % DAY === 0) end--;
    } else {
      if (t.fixed || t.locked8) {
        line.issue = "待确认固定时段";
        continue;
      }
      if (isDate(t.date)) ready = Math.max(ready, offset(t.date));
      if (!line.minutes && !line.milestone) {
        line.issue = "待填预计用时";
        continue;
      }
      let left = Math.ceil(line.minutes * factor);
      const charges = new Map<number, number>();
      start = end = ready;
      for (const w of windows) {
        if (!left) break;
        if (w.end <= ready) continue;
        const day = Math.floor(w.start / DAY);
        const spent = charges.get(day) || 0;
        const from = Math.max(w.start, ready);
        const use = Math.min(
          left,
          w.end - from,
          (capacity.get(day) || 0) - spent,
        );
        if (use <= 0) continue;
        if (!slot.length) start = from;
        end = from + use;
        slot.push({ start: from, end });
        charges.set(day, spent + use);
        left -= use;
      }
      if (left) {
        line.issue = "超出两年试算范围";
        continue;
      }
    }
    if (end >= endLimit) {
      line.issue = "超出两年试算范围";
      continue;
    }
    const at = { ...t, date: show(end).slice(0, 10) };
    for (const r of p.resources || [])
      if (!r.optional) {
        const reason = resourceProblem(r, at, active, now);
        if (reason) {
          line.issue = label(r) + " · " + reason;
          break;
        }
      }
    if (p.inputs?.length)
      line.issue ||= datasetBlocker(at, active, now) || undefined;
    if (line.issue) continue;
    // Commit only a fully placed task. Preserve holes before a dependency for independent work.
    if (slot.length) {
      let j = 0;
      for (let k = 0; k < windows.length && j < slot.length; k++) {
        const w = windows[k],
          s = slot[j];
        if (w.end <= s.start) continue;
        const d = Math.floor(s.start / DAY);
        capacity.set(d, capacity.get(d)! - (s.end - s.start));
        const parts: Span[] = [];
        if (w.start < s.start) parts.push({ start: w.start, end: s.start });
        if (w.end > s.end) parts.push({ start: s.end, end: w.end });
        windows.splice(k, 1, ...parts);
        k += parts.length - 1;
        j++;
      }
    }
    line.start = show(start);
    line.finish = show(end);
    if (isDate(t.dueOn))
      line.late = Math.max(0, Math.floor(end / DAY) - offset(t.dueOn) / DAY);
    finish.set(t.id, end);
  }
  for (const [id, n] of indegree)
    if (n) lines.get(id)!.issue = "循环依赖或受其阻塞";
  const result = [...lines.values()].sort(
    (a, b) =>
      (a.finish || "").localeCompare(b.finish || "") ||
      a.id.localeCompare(b.id),
  );
  const pending = result.filter((l) => l.issue).length;
  const latest = result.at(-1)?.finish;
  const completion = pending ? undefined : latest;
  return {
    today,
    daily,
    deadline,
    daysOff: [...daysOff],
    completion,
    latest,
    pending,
    late: result.filter((l) => l.late).length,
    variance:
      completion && deadline
        ? differenceInCalendarDays(
            parseDay(completion.slice(0, 10)),
            parseDay(deadline),
          )
        : undefined,
    minutes: result.reduce((sum, l) => sum + l.minutes, 0),
    lines: result,
  };
}
