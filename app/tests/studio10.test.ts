import { it, expect } from "vitest";
import { makeItem, dateKey, parseDay } from "../src/model";
import {
  normalize,
  taskState,
  pendingNotices,
  nextContact,
} from "../src/tasks";
import {
  scoped,
  group10,
  sequence10,
  attached10,
  fallsIn,
  day10,
  bindings,
  removeSection,
  progress10,
  personal10,
} from "../src/workspace10";
import { prepare } from "../src/agent/engine";
import { reconcile } from "../src/Files10";
const p = makeItem("project", "A"),
  p2 = makeItem("project", "B");
const exp = {
  ...makeItem("experiment", "check", p.id),
  ...sequence10([], p.id),
};
const batch = {
  ...makeItem("experiment", "second", p.id),
  ...sequence10([exp], p.id, exp.id),
  experimentId: exp.id,
};
const task = { ...makeItem("task", "checking"), ...bindings(batch) };
it("独立实验与批次编号按项目分隔，旧实验保持可追溯", () => {
  expect(exp.number10).toEqual("EXP-001");
  expect(normalize(exp)).toBe(exp);
  expect(sequence10([exp, batch], p.id).number10).toBe("EXP-002");
  expect(sequence10([exp, batch], p2.id).number10).toBe("EXP-001");
  expect(sequence10([exp, batch], p.id, exp.id).number10).toBe("B-002");
  expect(normalize({ ...exp, exp10: undefined }).kind).toBe("task");
});
it("父实验、批次和任务指向同一 ID", () => {
  expect(attached10([exp, batch, task], exp)).toEqual([batch, task]);
  expect(attached10([exp, batch, task], batch)).toContain(task);
  expect(bindings(batch).batchId).toBe(batch.id);
  const done = taskState(progress10(task, 2), task);
  expect(done.completedAt).toBeTruthy();
  expect(group10(done)).toBe(2);
  expect(done.id).toBe(task.id);
  expect(pendingNotices(done)).toEqual([]);
});
it("移除目录仅将下级提升，不删除记录", () => {
  const list = [
    { key: "1", title: "a" },
    { key: "2", title: "b", parent: "1" },
    { key: "3", title: "c", parent: "2" },
  ];
  expect(removeSection(list, "2")[1].parent).toBe("1");
});
it("今日包含逾期，明日和自定义日期筛选独立", () => {
  expect(fallsIn({ ...task, date: day10(-2) }, "今日", "", "")).toBe(true);
  expect(
    fallsIn({ ...task, date: day10(1) }, "自定义", day10(1), day10(1)),
  ).toBe(true);
  expect(fallsIn({ ...task, date: day10(2) }, "明日", "", "")).toBe(false);
  expect(
    scoped([p, exp, makeItem("note", "x")], personal10).map((t) => t.title),
  ).toEqual(["x"]);
});
it("跟进时间使用本地日历并跳过周末，收到回复后停止", () => {
  const t = {
    ...progress10(task, 1),
    follow: "2026-12-26",
    contactTime: "11:20",
    cadence10: 2,
    weekdays10: true,
  };
  expect(nextContact(t, +parseDay("2026-12-26"))).toBe(
    Date.parse("2026-12-28T11:20"),
  );
  expect(nextContact(t, +parseDay("2027-01-04"))).toBe(
    Date.parse("2027-01-04T11:20"),
  );
  expect(pendingNotices(progress10(t, 2))).toEqual([]);
});
it("目录索引跨项目复用，移动修复与不同版本分开处理", () => {
  const f = { name: "data.csv", path: "root/data.csv", hash: "a", grant: "g" };
  const origin = { root: "root", id: "g", files: [f], skipped: 0, missing: [] };
  const original = reconcile([], origin, p.id, batch);
  expect(reconcile(original, origin, p.id, batch)).toEqual([]);
  const moved = reconcile(
    original,
    { ...origin, files: [{ ...f, path: "root/sub.csv" }], missing: [f.path] },
    p2.id,
  );
  expect(moved[0].id).toEqual(original[0].id);
  expect(moved[0].sourceLocal.path).toEqual("root/sub.csv");
  expect(scoped(moved, p2.id)).toHaveLength(1);
  expect(attached10([batch, ...moved], batch)).toHaveLength(1);
  const version = reconcile(
    original,
    { ...origin, files: [{ ...f, hash: "b" }] },
    p.id,
  );
  expect(version).toHaveLength(2);
  expect(version.find((x) => x.id === original[0].id)?.missing10).toBe(true);
});
it("助手一步建立实验、批次、关联任务并校验跨项目范围", async () => {
  const b = await prepare(
    [
      {
        name: "record_create",
        arguments: { kind: "experiment", title: "复核" },
      },
      {
        name: "record_create",
        arguments: { kind: "experiment", experimentId: "$1", title: "第一批" },
      },
      {
        name: "record_create",
        arguments: {
          kind: "task",
          experimentId: "$1",
          batchId: "$2",
          title: "检查归档",
          date: dateKey(),
        },
      },
    ],
    [p],
    p,
  );
  expect(b.changes.map((t) => t.kind)).toEqual([
    "experiment",
    "experiment",
    "task",
  ]);
  expect(b.changes[2].batchId).toBe(b.changes[1].id);
  await expect(
    prepare(
      [
        {
          name: "record_create",
          arguments: { kind: "task", title: "test", experimentId: exp.id },
        },
      ],
      [p, p2, exp],
      p2,
    ),
  ).rejects.toThrow();
});
