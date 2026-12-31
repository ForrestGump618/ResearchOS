import { dateKey, parseDay, type Item } from "../model";
import { period } from "../schedule88";

function localDay(value?: string) {
  if (!value) return "";
  if (/^\d{4}-\d\d-\d\d$/.test(value)) return value;
  const date = new Date(value);
  return Number.isFinite(+date) ? dateKey(date) : "";
}

// A review reports facts for the selected interval, independently of the current backlog.
export function periodReview(
  items: Item[],
  project?: string,
  date?: string,
  through?: string,
) {
  const week = period(dateKey(), "周");
  const start = date || week.start;
  const end = through || (date ? date : week.end);
  if (
    [start, end].some(
      (v) => !/^\d{4}-\d\d-\d\d$/.test(v) || dateKey(parseDay(v)) !== v,
    ) ||
    end < start
  )
    throw Error("请按时间顺序指定复盘的起止日期");
  const visible = items.filter(
    (t) =>
      !t.deleted &&
      !t.inactive &&
      !t.archived &&
      (!project || t.id === project || t.projectId === project),
  );
  const byId = new Map(visible.map((t) => [t.id, t]));
  const between = (day?: string) => !!day && day >= start && day <= end;
  const tasks = visible.filter((t) => t.kind === "task");
  const inPeriod = tasks.filter(
    (t) =>
      between(t.dueOn) ||
      between(localDay(t.completedAt)) ||
      (!!t.date && t.date <= end && (t.through || t.date) >= start),
  );
  const open = tasks.filter((t) => t.status !== "done");
  const updates = visible
    .filter(
      (t) =>
        [
          "paper",
          "experiment",
          "meeting",
          "run",
          "dataset",
          "reference",
          "note",
          "snapshot",
        ].includes(t.kind) && between(localDay(t.updatedAt)),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const goals = visible
    .filter((t) => t.kind === "project")
    .flatMap((p) =>
      (p.goals88 || [])
        .filter(
          (g: { key: string; due?: string }) =>
            between(g.key?.slice(1)) || between(g.due),
        )
        .map((g: { text: string; due?: string }) => ({
          project: p.title,
          goal: g.text?.slice(0, 180),
          due: g.due,
        })),
    );
  const included = new Set(inPeriod);
  const selected = [
    ...inPeriod.sort(
      (a, b) => Number(a.status === "done") - Number(b.status === "done"),
    ),
    ...open
      .filter((t) => !included.has(t))
      .sort((a, b) =>
        (a.date || a.dueOn || "z").localeCompare(b.date || b.dueOn || "z"),
      ),
  ];
  const ref = (x: Item) => ({
    id: x.id,
    rev: x.rev,
    title: x.title.slice(0, 80),
    project: project
      ? undefined
      : byId.get(x.projectId || "")?.title.slice(0, 48),
  });
  return {
    start,
    end,
    goals: goals.slice(0, 6),
    project: byId.get(project || "")?.title,
    summary: {
      inPeriod: inPeriod.length,
      completed: inPeriod.filter(
        (t) => t.status === "done" && between(localDay(t.completedAt)),
      ).length,
      openNow: open.length,
      unplanned: open.filter((t) => !t.date).length,
      updated: updates.length,
    },
    tasks: selected
      .slice(0, 16)
      .map((t) => ({
        ...ref(t),
        inPeriod: included.has(t),
        status: t.status || "todo",
        milestone: !!t.milestone10,
        date: t.date,
        time: t.time,
        endTime: t.endTime,
        through: t.through,
        completed: localDay(t.completedAt) || undefined,
        minutes: t.minutes88,
        due: t.dueOn,
        originalDue: t.originalDue88,
        needs: t.plan?.needs
          ?.slice(0, 6)
          .map(
            (link: { id: string }) =>
              byId.get(link.id)?.title.slice(0, 64) || "范围外",
          ),
        resources: t.plan?.resources
          ?.slice(0, 4)
          .map((v: { name?: string; category?: string }) =>
            (v.name || v.category)?.slice(0, 40),
          ),
      })),
    updates: updates
      .slice(0, 8)
      .map((x) => ({ ...ref(x), day: localDay(x.updatedAt), kind: x.kind })),
    omitted: {
      tasks: Math.max(0, selected.length - 16),
      updates: Math.max(0, updates.length - 8),
      goals: Math.max(0, goals.length - 6),
    },
  };
}

// Some providers omit a revision on read-only requests or return it as text.
// Only normalize a verified, currently visible identifier; never infer a write target.
export function verifiedReadArgs(
  name: string,
  args: Record<string, any>,
  visible: Item[],
) {
  if (
    !["record_read", "record_links", "task_prepare", "lab_inspect"].includes(
      name,
    )
  )
    return args;
  const row = visible.find(
    (x) => x.id === args.id && !x.archived && !x.deleted,
  );
  if (row && (args.rev == null || args.rev === String(row.rev)))
    return { ...args, rev: row.rev };
  return args;
}
