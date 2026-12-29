import { prepare, type Batch } from "./engine";
import { refOf, type Item } from "../model";
import type { Incoming } from "./intake";
import type { Call } from "./actions";

type Source = {
  path: string;
  name: string;
  hash: string;
  size: number;
  checkedAt: string;
};
type Section = {
  title: string;
  body: string;
  category?: string;
  kind?: "dataset" | "method" | "note" | "paper" | "meeting";
  source?: Source;
};
type Work = {
  title: string;
  body: string;
  from: string;
  until: string;
  slot?: { date: string; time: string; endTime: string };
  links: number[];
};
export type Portfolio = {
  format: "researchos/1";
  title: string;
  body: string;
  sections: Section[];
  tasks: Work[];
};
export function directoryMap(
  entries: { file: Pick<File, "name" | "size">; path: string }[],
): Portfolio {
  const groups = new Map<
    string,
    { count: number; bytes: number; formats: Map<string, number> }
  >();
  let bytes = 0;
  const title = entries[0]?.path.split("/")[0] || "项目目录";
  for (const { file, path } of entries) {
    const parts = path.split("/").slice(1, -1);
    const group =
      parts.slice(0, /^20\d\d$/.test(parts[1]) ? 3 : 2).join("/") || "根目录";
    const row = groups.get(group) || {
      count: 0,
      bytes: 0,
      formats: new Map<string, number>(),
    };
    const suffix = file.name.split(".").at(-1)?.toLowerCase() || "";
    const ext =
      /^[a-z0-9]{1,10}$/.test(suffix) && file.name.includes(".")
        ? suffix
        : "其他";
    row.count++;
    row.bytes += file.size;
    bytes += file.size;
    row.formats.set(ext, (row.formats.get(ext) || 0) + 1);
    groups.set(group, row);
  }
  const size = (n: number) =>
    n >= 1024 ** 3
      ? (n / 1024 ** 3).toFixed(2) + " GiB"
      : (n / 1024 ** 2).toFixed(1) + " MiB";
  const list = [...groups].sort(([a], [b]) =>
    a.localeCompare(b, "zh-CN", { numeric: true }),
  );
  const sections: Section[] = [];
  const span = Math.max(1, Math.ceil(list.length / 60));
  for (let i = 0; i < list.length; i += span) {
    const chunk = list.slice(i, i + span);
    sections.push({
      title: (span === 1
        ? chunk[0][0]
        : "目录分组 " + (sections.length + 1)
      ).slice(0, 200),
      category: "目录摘要",
      kind: "dataset",
      body: chunk
        .map(([path, v]) =>
          [
            path,
            v.count + " 份 · " + size(v.bytes),
            [...v.formats]
              .sort((a, b) => b[1] - a[1])
              .map(([ext, n]) => ext.toUpperCase() + " × " + n)
              .join(" · "),
          ].join("\n"),
        )
        .join("\n\n"),
    });
  }
  return {
    format: "researchos/1",
    title: title.slice(0, 180),
    body:
      entries.length +
      " 份原件 · " +
      size(bytes) +
      " · " +
      groups.size +
      " 个目录分组",
    sections,
    tasks: [],
  };
}
export function catalogFile(plan: Portfolio): Incoming {
  const path = "目录摘要.md";
  return {
    file: new File(
      [
        [
          "# " + plan.title,
          "仅生成目录摘要，不含单份文件的路径、内容或归档回执。",
          plan.body,
          ...plan.sections.map((s) => s.body),
        ].join("\n\n"),
      ],
      path,
      { type: "text/markdown" },
    ),
    path,
  };
}
export function decodePortfolio(text: string): Portfolio {
  const p = JSON.parse(text);
  const field = (s: unknown, n = 240) => typeof s === "string" && s.length <= n;
  const base = (s: any) =>
    s &&
    field(s.title) &&
    s.title.trim() &&
    !/[\r\n]/.test(s.title) &&
    field(s.body, 16000);
  if (
    !base(p) ||
    p.format !== "researchos/1" ||
    !Array.isArray(p.sections) ||
    !p.sections.length ||
    !Array.isArray(p.tasks) ||
    p.sections.length + p.tasks.length > 99
  )
    throw Error("请核对课题清单");
  let count = 1;
  for (const v of p.sections) {
    if (
      !base(v) ||
      !["dataset", "note", "method", "paper", "meeting"].includes(
        v.kind ?? "note",
      ) ||
      !field(v.category ?? "", 42)
    )
      throw Error("资料项无效");
    count++;
    const x = v.source;
    if (x) {
      count++;
      if (
        !field(x.path, 1024) ||
        !field(x.name, 240) ||
        !field(x.checkedAt, 50) ||
        !/^[a-f0-9]{64}$/.test(x.hash) ||
        !Number.isSafeInteger(x.size) ||
        x.size < 0
      )
        throw Error("来源指纹无效");
    }
  }
  for (const t of p.tasks) {
    if (
      !base(t) ||
      !Array.isArray(t.links) ||
      !t.links.every(
        (n: number) => Number.isInteger(n) && n >= 0 && n < p.sections.length,
      ) ||
      !field(t.from, 10) ||
      !field(t.until, 10)
    )
      throw Error("任务来源无效");
    count += t.slot ? 2 : 1;
  }
  if (count > 100) throw Error("课题记录超过 100 项，请分批建档");
  return p;
}
export async function stagePortfolio(
  plan: Portfolio,
  items: Item[],
  signal: AbortSignal,
  check: (calls: Call[]) => void,
): Promise<Batch> {
  const p = decodePortfolio(JSON.stringify(plan));
  if (
    items.some(
      (x) =>
        !x.deleted && x.kind === "project" && x.title.trim() === p.title.trim(),
    )
  )
    throw Error("已存在同名课题");
  const pending = new Map<string, Item>();
  const batch: Batch = {
    id: crypto.randomUUID(),
    steps: [],
    effects: [],
    changes: [],
    at: Date.now(),
    expected: {},
  };
  let project: Item | undefined;
  async function run(calls: Call[]) {
    check(calls);
    const b = await prepare(calls, [...pending.values()], project, signal);
    batch.steps.push(...b.steps);
    for (const x of b.changes) pending.set(x.id, x);
    return b.changes;
  }
  project = (
    await run([
      { name: "project_create", arguments: { title: p.title, body: p.body } },
    ])
  )[0];
  const refs: Item[] = [];
  const link = (x: Item) => ({ ...refOf(x), rev: 1 });
  for (const s of p.sections) {
    const [x, f] = await run([
      {
        name: "record_create",
        arguments: { kind: s.kind ?? "note", title: s.title, body: s.body },
      },
      ...(s.source
        ? [
            {
              name: "record_create",
              arguments: {
                kind: "sourcefile",
                title: s.source.name,
                body: s.title,
              },
            },
          ]
        : []),
    ]);
    x.tags = [s.category || "项目资料"];
    if (f && s.source) {
      const { path, name, hash, size, checkedAt } = s.source;
      f.sourceLocal = { path, name, hash, size, checkedAt };
      f.sourceRefs = [link(x)];
      x.origin = link(f);
    }
    refs.push(x);
  }
  for (const t of p.tasks) {
    const ops: Call[] = [
      {
        name: "record_create",
        arguments: { kind: "task", title: t.title, body: t.body },
      },
      {
        name: "gantt_schedule",
        arguments: { id: "$1", rev: 0, date: t.from, through: t.until },
      },
    ];
    if (t.slot) {
      const { date, time, endTime } = t.slot;
      if (date < t.from || date > t.until) throw Error("日程超出任务期间");
      ops.push({
        name: "task_slot",
        arguments: { id: "$1", rev: 0, title: t.title, date, time, endTime },
      });
    }
    const [task, event] = await run(ops);
    task.sourceRefs = t.links.map((n) => link(refs[n]));
    task.tags = ["资料复核"];
    if (event) event.origin = link(task);
  }
  for (const x of pending.values()) x.restricted = true;
  batch.changes = [...pending.values()];
  return batch;
}
