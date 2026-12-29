import { fenced, key6 } from "./pulse";
import { allowed } from "./runtime";
import { Item, dateKey } from "../model";
import { localPlan, prepare } from "./engine";
import { reads, Call } from "./actions";
export type Trigger = {
  id: string;
  when: string;
  at: string;
  enabled: boolean;
  last: string;
  query: string;
  scope: string;
  left: number;
  auto?: boolean;
  outcome?: {
    at: string;
    state: "完成" | "待批准" | "需核对";
    summary: string;
    seen?: boolean;
    calls?: Call[];
    expected?: Record<string, number>;
  };
};
export function stamp(t: Trigger, items: Item[], now = new Date()) {
  if (t.when === "每天")
    return now.toTimeString().slice(0, 5) >= t.at ? dateKey(now) : t.last;
  const excluded = new Set(items.filter(x => x.kind === "project" &&
    (x.deleted || x.archived || x.inactive)).map(x => x.id));
  const list = items.filter(
    (x) => !x.deleted && !x.archived && !x.inactive &&
      !excluded.has(x.projectId ?? "") && (!t.scope || x.projectId === t.scope),
  );
  if (t.when === "任务截止")
    return list
      .filter(
        (x) =>
          x.kind === "task" &&
          !x.inactive &&
          x.status !== "done" &&
          x.dueOn &&
          x.dueOn <= dateKey(now),
      )
      .map((x) => x.id + "@" + x.dueOn)
      .sort()
      .join("|");
  const match: Record<string, string> = {
    新增讨论: "meeting",
    新增随手记: "idea",
    新增文件: "sourcefile",
    日程变化: "event",
  };
  if (match[t.when])
    return list
      .filter((x) => x.kind === match[t.when])
      .map(
        (x) =>
          x.id +
          (x.kind === "event"
            ? "@" + [x.date, x.time, x.endTime, x.parentId].join(",")
            : ""),
      )
      .sort()
      .join("|");
  const values = list.filter(
    t.when === "附件清单变化"
      ? (x) => !!x.files?.length
      : t.when === "分析完成"
        ? (x) => x.kind === "run"
        : t.when === "送测到件"
          ? (x) => x.kind === "delivery" && x.plan?.receipts?.length
          : (x) => x.kind === "task",
  );
  return values
    .map(
      (x) =>
        x.id +
        "=" +
        (t.when === "附件清单变化"
          ? x.files
              ?.map((f) => f.hash)
              .sort()
              .join(",")
          : t.when === "送测到件"
            ? x.plan.receipts.length
            : t.when === "分析完成"
              ? x.rev
              : x.status),
    )
    .sort()
    .join("|");
}
export function due(t: Trigger, items: Item[], now = new Date()) {
  if (!t.enabled || t.left <= 0 || pending(t)) return false;
  const snapshot = stamp(t, items, now);
  if (["新增讨论", "新增随手记", "新增文件", "任务截止"].includes(t.when)) {
    // Legacy snapshots are pipe-separated item IDs (ID@date for deadlines).
    // A removal alone is not a new arrival and must never spend a run.
    const previous = new Set(t.last.split("|"));
    return snapshot.split("|").some(key => key !== "" && !previous.has(key));
  }
  return snapshot !== t.last;
}
export function pending(t: Trigger) {
  return !!t.outcome && !t.outcome.seen;
}
export function next(t: Trigger, items: Item[], now = new Date()) {
  if (!t.enabled) return "已暂停";
  if (pending(t)) return "等待查看本次结果";
  if (!t.left) return "次数已用完";
  if (due(t, items, now)) return "已到期";
  return t.when === "每天"
    ? (now.toTimeString().slice(0, 5) < t.at ? "今天 " : "明天 ") + t.at
    : "下次" + t.when + "时";
}
export async function evaluate(
  t: Trigger,
  items: Item[],
  signal: AbortSignal,
  now = new Date(),
  ws?: string,
): Promise<Trigger> {
  if (!t.auto || !due(t, items, now)) return t;
  const stampAtStart = stamp(t, items, now);
  const updated = { ...t, left: t.left - 1, last: stampAtStart };
  const project = items.find(
    (i) =>
      i.kind === "project" && i.id === t.scope && !i.deleted && !i.archived,
  );
  const at = now.toLocaleString("zh-CN");
  try {
    if (t.scope && !project) throw Error("项目不可用，请核对范围");
    const calls = localPlan(t.query, items, undefined, project);
    if (ws) allowed(calls, ws);
    const b = await prepare(calls, items, project, signal);
    if (b.effects.length) throw Error("自动化不自动切换视图，请在工作台操作");
    const write = b.changes.length > 0;
    const summary = b.steps
      .map(
        (s, i) =>
          i +
          1 +
          ". " +
          (reads.has(s.call.name) ? s.info : "待批准 · " + s.info),
      )
      .join("\n")
      .slice(0, 1400);
    return {
      ...updated,
      outcome: {
        at,
        state: write ? "待批准" : "完成",
        summary,
        calls: write ? calls : undefined,
        expected: write ? b.expected : undefined,
      },
    };
  } catch (e) {
    signal.throwIfAborted();
    return {
      ...updated,
      outcome: { at, state: "需核对", summary: String(e).slice(0, 300) },
    };
  }
}
export const storage = (ws: string) => "agent.triggers3." + ws;
export function first(ws: string): Trigger[] {
  try {
    return JSON.parse(localStorage.getItem(storage(ws)) || "[]");
  } catch {
    return [];
  }
}
export function persist(ws: string, jobs: Trigger[]) {
  localStorage.setItem(storage(ws), JSON.stringify(jobs));
  window.dispatchEvent(new Event("research-schedule"));
}
export async function tick(ws: string, items: Item[], signal: AbortSignal) {
  for (const t of first(ws)) {
    if (!t.auto || !due(t, items)) continue;
    await fenced(key6(ws, "rule." + t.id), async () => {
      const next = await evaluate(t, items, signal, new Date(), ws);
      return () => {
        signal.throwIfAborted();
        // Merge only if this rule was unchanged while a file was being read.
        const latest = first(ws);
        const ix = latest.findIndex(
          (i) => i.id === t.id && JSON.stringify(t) === JSON.stringify(i),
        );
        if (ix !== -1) {
          latest[ix] = next;
          persist(ws, latest);
        }
      };
    });
  }
}
