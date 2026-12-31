import { folderCopies } from "../src/folderDrop110";
import { methodUses } from "../src/methodHistory110";
import { previewSchedule } from "../src/schedule88";
import { parseCitations, duplicate, findExisting } from "../src/citations88";
import { describe, it, expect } from "vitest";
import { allocateNumbers, series } from "../src/workspace10";
import { makeItem, type Item } from "../src/model";
import { matchesTags } from "../src/Filters88";
import { decodePreview } from "../src/localPreview";
import {
  period,
  propose,
  scheduleChanges,
  deadlinePreview,
  drift,
  unschedule,
} from "../src/schedule88";

const project = { ...makeItem("project", "A"), id: "a", rev: 1 };
const row = (kind: string, props: Partial<Item> = {}) => ({
  ...makeItem(kind, kind, "a"),
  ...props,
});
const x = row("experiment", { id: "x" });
const fixed = row("meeting", {
  date: "2027-01-04",
  time: "09:00",
  endTime: "10:15",
});
const start = new Date(2027, 0, 4, 8, 0);
const t = row("task", {
  id: "t",
  title: "复核",
  minutes88: 60,
  dueOn: "2027-01-05",
});
const next = row("task", {
  id: "d",
  minutes88: 45,
  plan: { needs: [{ id: "t", gate: "done" }] },
  dueOn: "2027-01-04",
});
describe("01–88 编号与目录预览", () => {
  it("同一事务的实验、批次、方法和模板分别递增", () => {
    const result = allocateNumbers(
      [
        x,
        row("experiment", { experimentId: x.id }),
        row("experiment", { experimentId: x.id }),
        row("experiment"),
        row("method"),
        row("method", { template8: true }),
      ],
      [{ ...project, numberRules: { experiment: "EP", byParent: true } }],
    );
    expect(result.map((x) => x.number10)).toEqual([
      "EP001",
      "EP001-01",
      "EP001-02",
      "EP002",
      "MT001",
      "TP001",
    ]);
  });
  it("保留原编号并跳过回收站及其他项目", () => {
    const old = { ...x, rev: 1, number10: "EXP-017", deleted: true };
    expect(
      series([old, { ...x, projectId: "other", number10: "EXP-180" }], "a")
        .number10,
    ).toBe("EXP-018");
    expect(allocateNumbers([old], [project])[0]).toEqual(old);
  });
  it("更改前缀时跨类别不冲突", () => {
    expect(
      series(
        [
          { ...project, numberRules: { experiment: "A" } },
          row("method", { number10: "a001" }),
        ],
        "a",
      ).number10,
    ).toBe("A002");
  });
  it("解码本地中文和带 BOM 的文本", () => {
    expect(decodePreview(Uint8Array.from([178, 226, 202, 212]))).toBe("测试");
    expect(decodePreview(new TextEncoder().encode("资料"))).toBe("资料");
    expect(decodePreview(Uint8Array.from([255, 254, 65, 0]))).toBe("A");
    expect(() => decodePreview(Uint8Array.from([0, 0, 1]))).toThrow();
  });
  it("文献标签的交集、并集和排除同时生效", () => {
    const rule = { all: ["随访"], any: ["本地", "协作"], none: ["作废"] };
    const allow = (...tags: string[]) =>
      matchesTags(row("reference", { tags }), rule);
    expect(allow("随访", "协作")).toBe(true);
    expect(allow("随访", "本地", "作废")).toBe(false);
    expect(allow("本地")).toBe(false);
    expect(allow("随访")).toBe(false);
  });
});
describe("计划与执行", () => {
  it("预览避免会议，前置任务优先，写入沿用原 ID，移回待安排后保留期限", () => {
    const items = [next, t, fixed];
    const before = JSON.stringify(items);
    const plan = propose([next, t], items, start);
    expect(plan.occupied).toBe(75);
    expect(JSON.stringify(items)).toBe(before);
    const changes = scheduleChanges(plan.proposals);
    expect(changes.map((x) => [x.id, x.time, x.endTime])).toEqual([
      ["t", "10:15", "11:15"],
      ["d", "11:15", "12:00"],
    ]);
    expect(unschedule(changes[0])).toMatchObject({
      id: "t",
      date: undefined,
      dueOn: "2027-01-05",
      originalDue88: "2027-01-05",
      minutes88: 60,
    });
    expect(() => unschedule(fixed)).toThrow();
  });
  it("等待、估时缺失和阻塞都不写入", () => {
    const rows = [{ ...t, status: "waiting" as const }, next, row("task")];
    const p = propose(rows, rows, start);
    expect(p.proposals.map((v) => v.reason)).toEqual(
      expect.arrayContaining(["等候外部回复", "先完成 复核", "待补预计用时"]),
    );
    expect(scheduleChanges(p.proposals)).toHaveLength(0);
  });
  it("全天事件和重叠会议按并集扣除时间", () => {
    const plan = propose(
      [t],
      [
        fixed,
        { ...fixed, time: "09:30" },
        { ...fixed, time: undefined, endTime: undefined },
      ],
      start,
    );
    expect(plan.occupied).toBe(480);
    expect(plan.proposals[0].day).toBe("2027-01-05");
  });
  it("过期任务只有允许顺延才分配时间", () => {
    const old = { ...t, dueOn: "2027-01-03" };
    expect(propose([old], [old], start).proposals[0].day).toBeUndefined();
    expect(propose([old], [old], start, false).proposals[0].day).toBe(
      "2027-01-04",
    );
  });
  it("循环依赖保持未排期", () => {
    const a = { ...t, plan: { needs: [{ id: next.id, gate: "done" }] } };
    expect(
      scheduleChanges(propose([a, next], [a, next], start).proposals),
    ).toHaveLength(0);
  });
  it("季度、跨年和闰月", () => {
    expect(period("2026-12-31", "周").end).toBe("2027-01-03");
    expect(period("2026-12-31", "季").start).toBe("2026-10-01");
    expect(period("2028-02-02", "月").end).toBe("2028-02-29");
  });
  it("区分预测与实际逾期", () => {
    expect(drift("2026-12-25", "2026-12-27", "2026-12-20")).toBe("预计晚 2 天");
    expect(drift("2026-12-25", undefined, "2026-12-27")).toBe("已逾期 2 天");
    expect(drift("2026-12-25", undefined, "2026-12-10")).toBe("暂无法评估");
  });
});

describe("多来源题录", () => {
  it("RIS 多条记录、作者与标识符", () => {
    const r = parseCitations(
      "TY  - JOUR\nTI  - First\nAU  - Lee, A\nAU  - Kim, B\nDO  - 10.1234/test\nER  - \nTY  - BOOK\nTI  - Second\nER  -",
    );
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({
      authors: "Lee, A, Kim, B",
      title: "First",
      doi: "10.1234/test",
    });
    expect(r[1].title).toBe("Second");
  });
  it("BibTeX 内嵌花括号与引号", () => {
    const r = parseCitations(
      '@article{ref, title={Follow-up of {Group A}},author="One and Two",year=2023,doi={10.1234/AB}}',
    );
    expect(r[0]).toMatchObject({
      title: "Follow-up of Group A",
      authors: "One, Two",
      year: "2023",
      doi: "10.1234/ab",
    });
  });
  it("PubMed 和 DOI 链接、已收录优先", () => {
    const [q, d] = parseCitations(
      "https://pubmed.ncbi.nlm.nih.gov/1234567/\nhttps://doi.org/10.1234/ABC",
    );
    expect(q.pmid).toBe("1234567");
    expect(d.doi).toBe("10.1234/abc");
    const other = row("reference", { projectId: "z", pmid: q.pmid });
    const here = row("reference", {
      projectId: "y",
      pmid: q.pmid,
      shared10: ["a"],
    });
    expect(findExisting([other, here], q, "a")).toBe(here);
    expect(
      duplicate(
        { title: "Same", doi: "10.1234/AB" },
        { title: "Same", doi: d.doi },
      ),
    ).toBe(false);
  });
});

describe("调整已有安排", () => {
  const now = new Date(2027, 0, 4, 8);
  const old = { ...t, date: "2027-01-05", time: "10:00", endTime: "11:00" };
  it("保留首次安排并遵守每日工作量", () => {
    const extra = { ...t, id: "b", minutes88: 65 };
    const plan = previewSchedule(
      [old, extra],
      [old, extra, fixed],
      now,
      true,
      120,
    );
    expect(plan.blocked).toBe(false);
    expect(plan.changes[0]).toMatchObject({
      id: "t",
      date: "2027-01-04",
      time: "10:15",
      originalSchedule88: { date: "2027-01-05", time: "10:00" },
    });
    expect(plan.changes[1].date).toBe("2027-01-05");
  });
  it("避免未排入的旧任务被其他任务占位", () => {
    const tooLong = { ...old, minutes88: 300 };
    const extra = { ...t, id: "b" };
    const plan = previewSchedule(
      [tooLong, extra],
      [tooLong, extra],
      now,
      true,
      120,
    );
    expect(plan.blocked).toBe(true);
    expect(plan.changes).toEqual([]);
  });
  it("不把等待时间当成动手时间", () => {
    const x = row("task", { plan: { hours: 3 } });
    expect(propose([x], [x], now).proposals[0].reason).toBe("待补预计用时");
  });
});

describe("deadline adjustments", () => {
  const task = row("task", {
    date: "2026-12-26",
    dueOn: "2026-12-29",
    time: "11:00",
  });
  it("keeps both first commitment and actual schedule through successive moves", () => {
    const first = deadlinePreview([task], "2027-01-10");
    const [next] = deadlinePreview(first, "2027-01-12");
    expect(next).toMatchObject({
      id: task.id,
      originalDue88: "2026-12-29",
      dueOn: "2027-01-12",
      date: task.date,
      time: task.time,
    });
    expect(task.dueOn).toEqual("2026-12-29");
    expect(deadlinePreview([task], task.dueOn)).toEqual([]);
  });
  it("rejects invalid dates, duplicate, completed and conflicting rows atomically", () => {
    for (const date of ["2026-12-23", "2027-02-29", "", "2027-13-01"])
      expect(() => deadlinePreview([task], date)).toThrow();
    for (const t of [
      task,
      row("task", { status: "done" }),
      row("task", { locked8: true }),
      row("task", { through: "2027-02-01" }),
    ])
      expect(() => deadlinePreview([task, t], "2027-01-01")).toThrow();
  });
});

it("keeps historical method snapshots distinct, including legacy versions", () => {
  const ref = { id: "method1", rev: 1 };
  const first = row("experiment", {
    methodRefs88: [ref, ref, { ...ref, rev: 2 }],
  });
  const second = row("task", { methodId: ref.id, methodVersion: { rev: 2 } });
  const removed = row("experiment", { methodRefs88: [ref], deleted: true });
  expect(methodUses([first, second, removed], ref.id)).toEqual([
    { rev: 2, uses: [first, second] },
    { rev: 1, uses: [first] },
  ]);
});

it("reads every directory batch while keeping hidden entries out of the import", async () => {
  const file = (name: string, size = 9) => ({
    name,
    isFile: true,
    file: (ok: Function) => ok({ name, size }),
  });
  const dir = (name: string, batches: unknown[][]) =>
    ({
      name,
      isDirectory: true,
      createReader: () => ({
        readEntries: (ok: Function) => ok(batches.shift() || []),
      }),
    }) as unknown as FileSystemEntry;
  const result = await folderCopies([
    dir("Study", [
      [file("a.csv"), file(".private")],
      [dir("Week2", [[file("b.csv")]])],
    ]),
  ]);
  expect(result.map((x) => x.relative110)).toEqual([
    "Study/a.csv",
    "Study/Week2/b.csv",
  ]);
  await expect(
    folderCopies([dir("Study", [[file("large", 65 * 1024 ** 2)]])]),
  ).rejects.toThrow(/链接文件夹/);
});
