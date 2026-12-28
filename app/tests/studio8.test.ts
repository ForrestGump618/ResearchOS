import { expect, it, vi, beforeEach } from "vitest";
import { prepare } from "../src/agent/engine";
import { modeAllowed } from "../src/agent/graph";
import { makeItem } from "../src/model";
import {
  mergeDoc,
  quickTask,
  periods,
  phase,
  tick,
  liveRows,
} from "../src/studio";
import { csv8, compute8 } from "../src/data/Derived8";
import { readSheet } from "../src/data/engine";
import { chunks, protected8 } from "../src/agent/review8";
beforeEach(() =>
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} }),
);
it("limits tools independently of prompt text", () => {
  for (const name of [
    "record_create",
    "document_revise",
    "task_slot",
    "memory_save",
    "connector_run",
    "project_archive",
  ])
    expect(modeAllowed("询问", name)).toBe(false);
  expect(modeAllowed("询问", "document_read")).toBe(true);
  expect(modeAllowed("建议", "document_revise")).toBe(true);
  expect(modeAllowed("建议", "connector_run")).toBe(false);
  expect(modeAllowed("执行", "task_slot")).toBe(true);
});
it("partially adopts independent changes and reconstructs unchanged text", () => {
  const p = chunks("第一段\n\n原文 A\n\n原文 B", "第一段\n\n建议 A\n\n建议 B");
  expect(p.map((x) => x.before).join("")).toBe("第一段\n\n原文 A\n\n原文 B");
  expect(p.map((x) => x.after).join("")).toBe("第一段\n\n建议 A\n\n建议 B");
  expect(
    p.map((x) => (x.after.includes("建议 B") ? x.before : x.after)).join(""),
  ).toBe("第一段\n\n建议 A\n\n原文 B");
});
it("protects originals and detects concurrent authors", () => {
  const x = { ...makeItem("dataset", "原表"), rev: 3 };
  expect(() => protected8(x, { ...x, body: "编辑" })).toThrow();
  expect(() => protected8({ ...x, locked8: true }, x)).toThrow();
  expect(() => mergeDoc(x, { ...x, body: "手动" }, { body: "模型" })).toThrow();
  expect(mergeDoc(x, { ...x, title: "新名称" }, { body: "更改" }).title).toBe(
    "新名称",
  );
});
it("uses the same task across dates and screens", () => {
  const x = quickTask("明天下午3点半 复核 #随访", "P", "2028-02-28");
  expect(x).toMatchObject({
    date: "2028-02-29",
    time: "15:30",
    title: "复核",
    projectId: "P",
  });
  expect(periods(x.date!, "月").days).toBe(29);
  expect(periods("2028-10-01", "季").end).toBe("2029-01-01");
  expect(periods("2028-01-02", "年").ticks.length).toBe(12);
  expect(
    liveRows([x, { ...makeItem("project"), id: "P", archived: true }]),
  ).toEqual([]);
});
it("keeps experiment method snapshots and clocks", async () => {
  const m = { ...makeItem("method", "版本"), rev: 4, body: "记录说明" };
  const b = await prepare(
    [
      {
        name: "method_apply",
        arguments: { id: m.id, rev: 4, title: "新实验" },
      },
    ],
    [m],
  );
  const x = b.changes[0];
  expect(x.activity).toBeUndefined();
  expect(x.methodVersion.rev).toBe(4);
  const timing = tick({ ...x, ...tick(x, "操作", 45) }, "等待", 150);
  expect(timing.spent8["操作"]).toBe(105);
  const edited = await prepare(
    [
      {
        name: "experiment_stage",
        arguments: { id: x.id, rev: 1, title: "待复核" },
      },
    ],
    [{ ...x, rev: 1 }],
  );
  expect(phase(edited.changes[0])).toBe("待复核");
});
it("pages a document and stages a revision while retaining the original", async () => {
  const x = { ...makeItem("paper", "初稿"), body: "a".repeat(3601), rev: 3 };
  const b = await prepare(
    [
      { name: "document_read", arguments: { id: x.id, rev: 3, page: 2 } },
      {
        name: "document_revise",
        arguments: { id: x.id, rev: 3, body: "修改" },
      },
    ],
    [x],
  );
  expect(b.steps[0].result.body).toBe("a");
  expect(b.changes[0].body).toBe("修改");
  expect(x.body.length).toBe(3601);
});
it("preserves empty cells and quoted text in derived CSV", () => {
  const input = [
    ["样本", "读数"],
    ['甲,"一"', "1"],
    ["乙", ""],
  ];
  const data = readSheet(new TextEncoder().encode(csv8(input)), "derived.csv");
  expect(data.rows.map((r) => r.cells)).toEqual(input.slice(1));
  expect(compute8("1", "0", "÷")).toBe("");
  expect(compute8("1", "", "−")).toBe("");
  expect(compute8("2", "6", "−")).toBe("-4");
});
