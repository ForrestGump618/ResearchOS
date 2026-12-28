import { Item, dateKey, parseDay, shift, makeItem, refOf } from "./model";
import { gap, plus, dayOK } from "./timeline";
import { addTags } from "./relations";

export type Scale = "月" | "季" | "年";
export function periods(at: string, scale: Scale) {
  const base = parseDay(at),
    m = base.getMonth(),
    y = base.getFullYear(),
    size = scale === "年" ? 12 : scale === "季" ? 3 : 1;
  const first = Math.floor(m / size) * size;
  const start = dateKey(new Date(y, first, 1)),
    end = dateKey(new Date(y, first + size, 1));
  const days = gap(end, start);
  const ticks = [] as { offset: number; length: number; label: string }[];
  for (let i = 0; i < days; ) {
    const day = parseDay(plus(start, i));
    const length =
      scale === "月"
        ? 1
        : scale === "季"
          ? Math.min(days - i, 8 - (day.getDay() || 7))
          : new Date(y, day.getMonth() + 1, 0).getDate();
    ticks.push({
      offset: i,
      length,
      label:
        scale === "月"
          ? String(i + 1)
          : scale === "年"
            ? day.getMonth() + 1 + "月"
            : day.getMonth() + 1 + "/" + day.getDate(),
    });
    i += length;
  }
  return {
    start,
    end,
    days,
    ticks,
    title:
      y +
      " 年" +
      (size === 12
        ? ""
        : size === 1
          ? " " + (m + 1) + " 月"
          : " 第" + (1 + first / 3) + "季度"),
    move: (d: number) => dateKey(new Date(y, first + d * size, 1)),
  };
}
export const isExperiment = (x: Item) =>
  x.kind === "experiment" || (x.kind === "task" && x.activity === "实验");
export const phases = ["待办", "进行中", "等待结果", "待复核", "已完成"];
export function phase(x: Item) {
  return x.status === "done"
    ? phases[4]
    : x.stage8 && x.stage8!=="待开始" && x.stage8 !== phases[4]
      ? x.stage8
      : x.status === "waiting"
        ? phases[2]
        : x.status === "doing"
          ? phases[1]
          : phases[0];
}
export const setPhase = (s: string): Partial<Item> => ({
  stage8: s,
  status:
    s === phases[4]
      ? "done"
      : s === phases[0]
        ? "todo"
        : s === phases[2] || s === phases[3]
          ? "waiting"
          : "doing",
});
export const category = (x: Item) =>
  x.kind==="task"||isExperiment(x)
    ? "任务"
    : x.kind === "paper"
      ? x.writingType || "论文"
      : undefined;
export const initialSections = [
  "研究目的",
  "参考文献",
  "任务说明",
  "方法与材料",
  "工作计划",
  "执行记录",
  "原始数据",
  "分析结果",
  "结论与后续安排",
];
export function useMethod(t: Item, m: Item, copy = false) {
  if (m.kind !== "method") throw Error("请选择方法");
  return {
    ...t,
    methodId: m.id,
    methodVersion: refOf(m),
    methodBody: m.body,
    body: copy ? [t.body, m.body].filter(Boolean).join("\n\n") : t.body,
  };
}
export function quickTask(
  raw: string,
  project?: string,
  today = dateKey(),
  defaultDay?: string,
) {
  let title = raw.trim(),
    date = defaultDay,
    time: string | undefined;
  const tag = title.match(/#[^\s#]+/g) || [];
  title = title.replace(/#[^\s#]+/g, "").trim();
  const match = title.match(
    /\d{4}-\d\d-\d\d|今天|明天|后天|(?:下|本)?周[一二三四五六日天]/,
  );
  if (match) {
    const d = match[0];
    if (dayOK(String(d))) date = d;
    else if (d.includes("周")) {
      const i = "一二三四五六日".indexOf(d.slice(-1).replace("天", "日"));
      let n = i - ((parseDay(today).getDay() + 6) % 7);
      if (d.startsWith("下") || (!d.startsWith("本") && n < 0)) n += 7;
      date = plus(today, n);
    } else if (["今天", "明天", "后天"].includes(d))
      date = plus(today, ["今天", "明天", "后天"].indexOf(d));
    else throw Error("请核对日期");
    title = title.replace(d, "").trim();
  }
  const tm = title.match(
    /(早上|上午|中午|下午|晚上)?\s*(\d{1,2})(?:[:：](\d{2})|点(半|\d{1,2}分?)?)/,
  );
  if (tm) {
    let h = +tm[2];
    if (/下午|晚上|中午/.test(tm[1]) && h < 12) h += 12;
    const minute = tm[4] === "半" ? 30 : parseInt(tm[3] || tm[4] || "0");
    if (h > 23 || minute > 59) throw Error("请核对时间");
    time = ("0" + h).slice(-2) + ":" + ("0" + minute).slice(-2);
    date = date || today;
    title = title.replace(tm[0], "").trim();
  }
  if (!title) throw Error("请写下任务名称");
  return {
    ...makeItem("task", title, project),
    date,
    time,
    tags: addTags([], tag.join(" ")),
  };
}
export function inToday(x: Item, view: string, today = dateKey()) {
  const when = x.dueOn || x.date;
  if (!["task", "event", "meeting", "delivery"].includes(x.kind) || x.inactive)
    return false;
  if (view === "已完成") return x.status === "done";
  if (x.status === "done") return false;
  if (view === "等待与跟进")
    return x.status === "waiting" || !!x.follow || !!x.waitingFor;
  if (view === "提醒") return !!x.lead || !!x.alarm || !!x.follow;
  if (view === "近七天")
    return !!when && when >= today && when < plus(today, 7);
  if (view === "待办") return x.kind === "task";
  return (
    (!!when && when <= today) ||
    x.date === today ||
    (x.date && x.date < today && x.through >= today) ||
    (!!x.follow && x.follow <= today)
  );
}
export function liveRows(items: Item[]) {
  const hidden = new Set(
    items
      .filter((x) => x.kind === "project" && (x.archived || x.deleted))
      .map((x) => x.id),
  );
  return items.filter(
    (x) => !x.archived && !x.deleted && !hidden.has(x.projectId || ""),
  );
}
export function optionsFor(x: Item) {
  return (
    x.kind === "project" ||
    x.kind === "task" ||
    x.kind === "event" ||
    [
      "idea",
      "note",
      "meeting",
      "method",
      "sample",
      "reference",
      "paper",
      "question",
      "sourcefile",
    ].includes(x.kind)
  );
}
export function safeLabel(t: string) {
  return t
    .replace(/[\n\r\t]+/g, " ")
    .trim()
    .slice(0, 120);
}
export function duration(x: Item, mode: string, now: number) {
  return Math.max(
    0,
    Number(x.spent8?.[mode] || 0) +
      (x.clock8?.mode === mode ? Math.max(0, now - x.clock8.at) : 0),
  );
}
export function tick(x: Item, mode: string, now = Date.now()) {
  const old = x.clock8?.mode;
  const spent8 = old ? { ...x.spent8, [old]: duration(x, old, now) } : x.spent8;
  return {
    spent8,
    clock8: mode && old !== mode ? { mode, at: now } : undefined,
  };
}
export function mergeDoc(old: Item, current: Item, patch: Partial<Item>) {
  if (
    current.deleted ||
    current.locked8 ||
    current.frozen ||
    ["snapshot", "run"].includes(current.kind)
  )
    throw Error("记录已锁定");
  for (const k of Object.keys(patch)) {
    if (
      JSON.stringify(old[k]) !== JSON.stringify(current[k]) &&
      JSON.stringify(patch[k]) !== JSON.stringify(current[k])
    )
      throw Error("同一字段已在其他位置更新，草稿已保留");
  }
  return { ...current, ...patch };
}
