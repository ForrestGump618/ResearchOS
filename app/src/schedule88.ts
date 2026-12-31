import {
  differenceInCalendarDays,
  startOfWeek,
  startOfQuarter,
  startOfMonth,
  startOfYear,
  addDays,
  addMonths,
  addYears,
} from "date-fns";
import { type Item, dateKey, parseDay } from "./model";
import { dependency } from "./planning/rules";

export type Horizon = "日" | "周" | "月" | "季" | "年";
export function period(date: string, unit: Horizon) {
  const d = parseDay(date);
  const first =
    unit === "日"
      ? d
      : unit === "周"
        ? startOfWeek(d, { weekStartsOn: 1 })
        : unit === "月"
          ? startOfMonth(d)
          : unit === "季"
            ? startOfQuarter(d)
            : startOfYear(d);
  const step = (n: number) =>
    unit === "日"
      ? addDays(first, n)
      : unit === "周"
        ? addDays(first, n * 7)
        : unit === "年"
          ? addYears(first, n)
          : addMonths(first, unit === "季" ? 3 * n : n);
  return {
    start: dateKey(first),
    end: dateKey(addDays(step(1), -1)),
    prev: dateKey(step(-1)),
    next: dateKey(step(1)),
  };
}
export function drift(
  base: string | undefined,
  forecast: string | undefined,
  today: string,
  done?: string,
) {
  if (!base) return "未设期限";
  const days = (when: string) =>
    differenceInCalendarDays(parseDay(when), parseDay(base));
  if (done) return days(done) > 0 ? "晚 " + days(done) + " 天完成" : "按期完成";
  if (base < today) return "已逾期 " + days(today) + " 天";
  if (!forecast) return "暂无法评估";
  const n = days(forecast);
  return n > 0
    ? "预计晚 " + n + " 天"
    : n < 0
      ? "预计提前 " + -n + " 天"
      : "预计按期";
}
const minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export function estimate(x: Item) {
  const n =
    Number(x.minutes88) ||
    (x.endTime && x.time ? minutes(x.endTime) - minutes(x.time) : 0);
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : 0;
}
export const movable = (x: Item) =>
  x.kind === "task" &&
  !x.fixed &&
  !x.locked8 &&
  !x.inactive &&
  !x.deleted &&
  (!x.status || x.status === "todo") &&
  !x.plan?.started &&
  !x.plan?.sent &&
  !x.plan?.target &&
  !x.plan?.resources?.some(
    (r: { booking?: string }) => r.booking === "confirmed",
  ) &&
  !x.repeat &&
  !x.recurrence &&
  (!x.through || x.through === x.date);
type Window = { day: string; from: number; to: number };
export type Proposal = {
  task: Item;
  start?: string;
  end?: string;
  day?: string;
  reason?: string;
  duration: number;
};
export function propose(
  tasks: Item[],
  items: Item[],
  now: Date,
  keep = true,
  daily = 480,
) {
  const today = dateKey(now);
  const projects = new Map(
    items.filter((t) => t.kind === "project").map((t) => [t.id, t]),
  );
  const absences = new Map(
    [...projects].map(([id, t]) => [
      id,
      new Set<string>(t.forecast89?.daysOff || []),
    ]),
  );
  const projectMinutes = new Map<string, number>();
  const busy = new Map<string, Window[]>();
  function block(day: string, from: number, to: number) {
    const old = busy.get(day) || [];
    busy.set(
      day,
      [...old, { day, from, to }].sort((a, b) => a.from - b.from),
    );
  }
  for (const x of items) {
    if (
      !x.date ||
      x.deleted ||
      x.inactive ||
      x.archived ||
      projects.get(x.projectId || "")?.archived ||
      x.status === "done" ||
      x.status === "waiting" ||
      !["task", "meeting", "event", "delivery"].includes(x.kind)
    )
      continue;
    if (x.time) {
      const start = minutes(x.time);
      if (
        x.kind === "task" &&
        x.projectId &&
        projects.get(x.projectId)?.forecast89
      ) {
        const k = x.projectId + "/" + x.date;
        const activeStart =
          x.date === today
            ? Math.max(start, now.getHours() * 60 + now.getMinutes())
            : start;
        const stop = x.endTime
          ? minutes(x.endTime)
          : start + (estimate(x) || 45);
        const spent = [
          [540, 720],
          [780, 1080],
        ].reduce(
          (sum, [a, b]) =>
            sum + Math.max(0, Math.min(b, stop) - Math.max(a, activeStart)),
          0,
        );
        projectMinutes.set(k, (projectMinutes.get(k) || 0) + spent);
      }
      block(
        x.date,
        start,
        x.endTime ? minutes(x.endTime) : start + (estimate(x) || 45),
      );
    } else if (x.fixed || x.kind === "event" || x.kind === "meeting") {
      for (let d = 0; d < 93; d++) {
        const day = dateKey(addDays(now, d));
        if (day >= x.date && day <= (x.through || x.date)) block(day, 0, 1440);
      }
    }
  }
  const windows: Window[] = [];
  let occupied = 0;
  for (let d = 0; d < 93; d++) {
    const day = dateKey(addDays(now, d));
    if ([0, 6].includes(parseDay(day).getDay())) continue;
    for (const [from, to] of [
      [540, 720],
      [780, 1080],
    ]) {
      let cursor =
        d === 0
          ? Math.max(
              from,
              Math.ceil(
                (now.getHours() * 60 +
                  now.getMinutes() +
                  now.getSeconds() / 60) /
                  15,
              ) * 15,
            )
          : from;
      for (const b of busy.get(day) || []) {
        if (b.to <= cursor || b.from >= to) continue;
        if (cursor < b.from) windows.push({ day, from: cursor, to: b.from });
        if (d < 7)
          occupied += Math.max(
            0,
            Math.min(b.to, to) - Math.max(cursor, b.from),
          );
        cursor = Math.max(cursor, b.to);
      }
      if (cursor < to) windows.push({ day, from: cursor, to });
    }
  }
  const allocated = new Map<string, number>();
  const proposals: Proposal[] = [];
  const queue = tasks
    .slice()
    .sort(
      (x, y) =>
        (x.dueOn || "z").localeCompare(y.dueOn || "z") ||
        Number(!!y.milestone10) - Number(!!x.milestone10),
    );
  const pending = new Map(queue.map((t) => [t.id, t]));
  const visiting = new Set<string>();
  const complete = new Map<string, string>();
  const schedule = (task: Item) => {
    if (!pending.has(task.id) || visiting.has(task.id)) return;
    visiting.add(task.id);
    const duration = estimate(task);
    const stop = (reason: string) => {
      proposals.push({ task, duration, reason });
      pending.delete(task.id);
    };
    if (!movable(task) || task.date)
      return stop(
        task.status === "waiting" ? "等候外部回复" : "已排期或不可移动",
      );
    if (!duration) return stop("待补预计用时");
    const pid = task.projectId || "";
    const projectCap = Math.min(
      daily,
      projects.get(pid)?.forecast89?.daily ?? daily,
    );
    if (duration > projectCap) return stop("超过每日上限，建议拆分");
    let earliest = today;
    for (const need of task.plan?.needs || []) {
      const dep = pending.get(need.id);
      if (dep && need.gate === "done") schedule(dep);
      const finish = complete.get(need.id);
      if (finish && need.gate === "done") {
        if (finish > earliest) earliest = finish;
        continue;
      }
      const issue = dependency(need, items);
      if (issue)
        return stop(
          "先完成 " + (items.find((x) => x.id === need.id)?.title || issue),
        );
    }
    const slot = windows.find(
      (s) =>
        s.day + " " + clock(s.from) >= earliest &&
        !absences.get(pid)?.has(s.day) &&
        (projectMinutes.get(pid + "/" + s.day) || 0) + duration <= projectCap &&
        s.to - s.from >= duration &&
        (allocated.get(s.day) || 0) + duration <= daily,
    );
    if (!slot) return stop("未来 93 天无连续空档");
    if (keep && task.dueOn && slot.day > task.dueOn)
      return stop("截止前无空档");
    const start = clock(slot.from);
    allocated.set(slot.day, (allocated.get(slot.day) || 0) + duration);
    projectMinutes.set(
      pid + "/" + slot.day,
      (projectMinutes.get(pid + "/" + slot.day) || 0) + duration,
    );
    slot.from += duration;
    const end = clock(slot.from);
    complete.set(task.id, slot.day + " " + end);
    proposals.push({ task, day: slot.day, start, end, duration });
    pending.delete(task.id);
  };
  queue.forEach(schedule);
  return { proposals, occupied };
}
export function scheduleChanges(proposals: Proposal[]) {
  return proposals.flatMap(({ day, start, end, task }) =>
    day
      ? [
          {
            ...task,
            date: day,
            time: start,
            endTime: end,
            originalDue88: task.originalDue88 || task.dueOn,
            scheduled88: true,
          },
        ]
      : [],
  );
}
export function unschedule(x: Item) {
  if (!movable(x)) throw Error("仅待办可以移回待安排");
  return {
    ...x,
    date: undefined,
    time: undefined,
    endTime: undefined,
    through: undefined,
    minutes88: estimate(x) || undefined,
    scheduled88: false,
  };
}

// Only explicitly selected flexible tasks release their previous slots.
// If one cannot be placed, keep the entire previous calendar intact.
export function previewSchedule(
  selected: Item[],
  all: Item[],
  now: Date,
  keep: boolean,
  daily: number,
) {
  const moved = selected.filter((t) => t.date && movable(t));
  const ids = new Set(moved.map((t) => t.id));
  const candidates = selected.map((t) => (ids.has(t.id) ? unschedule(t) : t));
  const result = propose(
    candidates,
    all.filter((t) => !ids.has(t.id)),
    now,
    keep,
    daily,
  );
  const blocked = result.proposals.some((v) => !v.day && ids.has(v.task.id));
  const changed = scheduleChanges(result.proposals).flatMap((row) => {
    const old = moved.find((t) => t.id === row.id);
    if (!old) return [row];
    if (
      old.date === row.date &&
      old.time === row.time &&
      old.endTime === row.endTime
    )
      return [];
    return [
      {
        ...row,
        originalSchedule88: old.originalSchedule88 || {
          date: old.date,
          time: old.time,
          endTime: old.endTime,
        },
      },
    ];
  });
  return { ...result, blocked, changes: blocked ? [] : changed };
}

export function canChangeDeadline(x: Item) {
  return (
    x.kind === "task" &&
    !x.inactive &&
    !x.deleted &&
    !x.archived &&
    !x.locked8 &&
    !x.fixed &&
    x.status !== "done" &&
    !x.recurrence &&
    !x.repeat
  );
}

// Keep booked work where it is. A new deadline before a booked day needs a separate reschedule.
export function deadlinePreview(tasks: Item[], date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dateKey(parseDay(date)) !== date)
    throw Error("请选择有效的截止日期");
  const seen = new Set<string>();
  return tasks.flatMap((task) => {
    if (!canChangeDeadline(task) || seen.has(task.id))
      throw Error("任务已变更，请重新选择");
    seen.add(task.id);
    if (task.dueOn === date) return [];
    if ((task.through || task.date || "") > date)
      throw Error("请先调整「" + task.title + "」的日程，或选择更晚的截止日期");
    return [
      {
        ...task,
        dueOn: date,
        originalDue88: task.originalDue88 || task.dueOn || date,
      },
    ];
  });
}
