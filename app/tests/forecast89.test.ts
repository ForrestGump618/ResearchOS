import { periodReview, verifiedReadArgs } from "../src/agent/periodReview110";
import { isReadRequest } from "../src/agent/intent9";
import { describe, it, expect } from "vitest";
import { type Item } from "../src/model";
import { projectForecast } from "../src/forecast89";
import { check } from "../src/commands";
import { extended, reads } from "../src/agent/actions";

const now = new Date(2027, 0, 4, 8);
const project = { id: "p", title: "联合汇报", kind: "project", rev: 1 } as Item;
const row = (id: string, mins = 60, extra: Partial<Item> = {}) =>
  ({
    id,
    title: id,
    kind: "task",
    minutes88: mins,
    status: "todo",
    projectId: "p",
    rev: 1,
    ...extra,
  }) as Item;
const depends = (...a: string[]) => ({
  plan: { needs: a.map((id) => ({ id, gate: "done" })) },
});
const day = "2027-01-04";
const timed = (
  id: string,
  time: string,
  endTime: string,
  extra: Partial<Item> = {},
) => row(id, 0, { time, endTime, date: day, ...extra });
const predict = (a: Item[], daily = 480) =>
  projectForecast(project, a, now, { daily });
describe("personal project calendar", () => {
  it("splits long tasks at lunch and holidays, honours capacity and computes deadline drift", () => {
    const tasks = [row("合并", 540), row("核对", 120, depends("合并"))];
    const initial = JSON.stringify(tasks);
    const result = projectForecast(project, tasks, now, {
      daily: 240,
      daysOff: ["2027-01-05"],
      deadline: "2027-01-06",
    });
    expect(result.completion).toBe("2027-01-07 12:00");
    expect(result.minutes).toBe(660);
    expect(result.variance).toBe(1);
    expect(result.lines[1].start).toBe("2027-01-07 10:00");
    expect(JSON.stringify(tasks)).toBe(initial);
  });
  it("reuses empty periods while awaiting a delivery and applies both predecessors", () => {
    const tasks = [
      row("a", 0, { status: "waiting", dueOn: "2027-01-06" }),
      row("b", 90),
      row("c", 120, depends("a", "b")),
      row("d", 0, { ...depends("c"), milestone10: true }),
    ];
    const info = predict(tasks);
    expect(info.completion).toBe("2027-01-07 11:00");
    expect(info.lines.find((x) => x.id === "b")?.start).toBe(day + " 09:00");
    expect(predict([...tasks].reverse())).toEqual(info);
  });
  it("counts overlapping outside meetings only once and leaves no work on weekends", () => {
    const slots = [
      timed("f", "09:00", "10:00", { kind: "meeting", projectId: "q" }),
      timed("g", "09:30", "11:00", { kind: "event" }),
    ];
    expect(predict([...slots, row("a", 90)]).completion).toBe(day + " 13:30");
    expect(
      projectForecast(project, [row("a", 90)], new Date(2027, 0, 8, 17, 26))
        .completion,
    ).toBe("2027-01-11 10:00");
  });
  it("does not charge the same task and its calendar child twice", () => {
    const tasks = [
      timed("a", "09:00", "10:00"),
      timed("b", "09:00", "10:00", { parentId: "a", kind: "event" }),
      row("c", 90),
    ];
    expect(predict(tasks, 120).completion).toBe("2027-01-05 09:30");
  });
  it("does not claim a completion date for a graph with a cycle or missing effort", () => {
    const info = predict([
      row("a", 30, depends("b")),
      row("b", 30, depends("a")),
      row("c", 0),
      row("d", 90),
      row("e", 30, depends("b")),
    ]);
    expect(info.pending).toBe(4);
    expect(info.lines.filter((x) => x.issue?.includes("循环"))).toHaveLength(3);
    expect(info.completion).toBeUndefined();
    expect(info.latest).toBe(day + " 10:30");
  });
  it("flags calendar collisions and impossible fixed handoffs", () => {
    expect(
      predict([timed("a", "09:00", "10:00"), timed("b", "09:30", "10:30")])
        .pending,
    ).toBe(2);
    const result = predict([
      row("a", 200),
      timed("b", "10:00", "10:30", depends("a")),
    ]);
    expect(result.lines[0].issue).toContain("前置");
    expect(result.completion).toBeUndefined();
  });
  it("preserves free time before timed dependencies regardless of input order", () => {
    const a = timed("a", "14:00", "14:30");
    const b = row("b", 60, depends("a"));
    const c = row("c", 120, { ...depends("a") });
    const d = row("d", 120);
    expect(predict([a, b, c, d]).lines.find((l) => l.id === "d")?.start).toBe(
      day + " 09:00",
    );
    expect(predict([a, b, c, d]).completion).toBe(day + " 17:30");
  });
  it("skips closed, foreign and inactive work, preserves gates and resources", () => {
    const a = row("a", 75, { status: "done" }),
      b = row("b", 0, { inactive: true }),
      c = row("c", 55, { projectId: "foreign" });
    expect(predict([a, b, c, row("d", 30, depends("a"))]).minutes).toBe(30);
    const g = row("g", 60, {
      plan: { needs: [{ id: "a", gate: "complete" }] },
    });
    const r = row("r", 45, {
      plan: { resources: [{ name: "平台", booking: "down" }] },
    });
    const z = row("z", 20, depends("r"));
    const result = predict([a, b, c, g, r, z]);
    expect(result.pending).toBe(3);
    expect(result.lines.find((x) => x.id === "r")?.issue).toContain("停机");
  });
  it("handles multiple blocked states and does not book an incomplete long task", () => {
    const info = predict(
      [
        row("a", 60000),
        row("b", 30),
        row("c", 0, { status: "waiting", follow: day }),
        row("d", 0, depends("missing")),
      ],
      60,
    );
    expect(info.pending).toBe(3);
    expect(info.latest).toBe(day + " 09:30");
  });
  it("reports both the baseline and an explicit extra effort scenario", () => {
    const a = [row("a", 240, { dueOn: day })];
    expect(predict(a, 240).late).toBe(0);
    expect(
      projectForecast(project, a, now, { daily: 240 }, 1.2).completion,
    ).toBe("2027-01-05 09:48");
    expect(() => predict(a, 900)).toThrow();
  });
  it("handles a long chain iteratively", () => {
    const a = Array.from({ length: 360 }, (_, i) =>
      row(String(i), 30, i ? depends(String(i - 1)) : {}),
    );
    const info = predict(a.reverse());
    expect(info.pending).toBe(0);
    expect(info.lines).toHaveLength(360);
    expect(info.lines.at(-1)?.id).toBe("359");
  });
});
describe("Milo project forecast", () => {
  const t = row("a", 30);
  const call = (name: string, args: Record<string, any>, target = t) =>
    extended(
      { name, arguments: args },
      [project, target],
      [project, target],
      "p",
      async () => new Uint8Array(),
    );
  it("requires integer minutes, checks revision and preserves original", async () => {
    expect(() =>
      check("task_estimate", { id: "a", rev: 1, minutes: "30" }),
    ).toThrow();
    const args = { id: "a", rev: 1, minutes: 540 };
    check("task_estimate", args);
    expect((await call("task_estimate", args)).rows?.[0].minutes88).toBe(540);
    expect(t.minutes88).toBe(30);
    await expect(call("task_estimate", { ...args, rev: 2 })).rejects.toThrow();
    await expect(
      call("task_estimate", { ...args, minutes: 0 }),
    ).rejects.toThrow();
    await expect(
      call("task_estimate", args, { ...t, locked8: true }),
    ).rejects.toThrow();
  });
  it("provides one read-only review for the selected period", async () => {
    check("project_review", { date: "2027-01-01", through: "2027-01-31" });
    expect(reads.has("project_review")).toBe(true);
    const result = await call("project_review", {
      date: "2027-01-01",
      through: "2027-01-31",
    });
    expect(result.data.summary.openNow).toBe(1);
    expect(result.rows).toBeUndefined();
    expect(isReadRequest("周期复盘，先不修改任何内容")).toBe(true);
    expect(isReadRequest("只预览，不写入")).toBe(true);
  });
  it("is read-only and does not switch project", async () => {
    expect(reads.has("project_forecast")).toBe(true);
    const change = await call("project_forecast", { dailyMinutes: 240 });
    expect(change.data).toMatchObject({ minutes: 30, daily: 240, count: 1 });
    expect(change.rows).toBeUndefined();
    await expect(call("project_forecast", { project: "q" })).rejects.toThrow();
  });
});

import { previewSchedule } from "../src/schedule88";
it("prioritizes a chain with an imminent deadline over flexible tasks", () => {
  const predecessor = row("z", 120);
  const urgent = row("y", 60, { ...depends("z"), dueOn: day });
  const optional = row("a", 240);
  const info = predict([optional, urgent, predecessor], 240);
  expect(info.lines.find((t) => t.id === "y")?.finish).toBe(day + " 12:00");
  expect(info.late).toBe(0);
});
it("uses saved capacity, booked hours and days off in schedule previews", () => {
  const p = { ...project, forecast89: { daily: 120, daysOff: ["2027-01-05"] } };
  const a = row("a", 90);
  const fixed = timed("b", "10:00", "11:00");
  const info = previewSchedule([a], [a, p, fixed], now, true, 480);
  expect(info.proposals[0].day).toBe("2027-01-06");
});

import { checkedForecastText } from "../src/agent/forecastReply89";
it("renders dates from the actual forecast even when generated rows borrow a date from another task", () => {
  const projected = predict([
    row("初稿", 60),
    timed("核对", "14:00", "14:45", { date: "2027-01-07" }),
  ]);
  const f = { ...projected, count: 2, omitted: 0, tasks: projected.lines };
  const reply = checkedForecastText(
    "请提前核对。\n\n| 项目 | 时间 |\n|---|---|\n| 核对 | 2027-01-05 14:45 |",
    f,
    "排期",
  );
  expect(reply).toContain("2027-01-07 14:45");
  expect(reply).not.toContain("2027-01-05");
  expect(reply).toContain("请提前核对");
  expect(checkedForecastText("核对定于 2027-01-05", f, "")).toContain(
    "2027-01-07",
  );
  expect(checkedForecastText("合计 10 分钟", f, "")).toContain("105 分钟");
  expect(checkedForecastText("建议先整理好表格", f, "")).toBe(
    "建议先整理好表格",
  );
});

it("distinguishes milestones and actual completions from changes outside the period", () => {
  const one = {
    ...row("a", 10),
    title: "First",
    date: "2027-01-03",
    through: "2027-01-12",
    milestone10: true,
  };
  const two = {
    ...row("b", 30),
    plan: { needs: [{ id: one.id }] },
    date: "2027-01-11",
  };
  const done = {
    ...row("c", 60),
    status: "done" as const,
    completedAt: "2027-01-08",
  };
  const result = periodReview(
    [
      project,
      one,
      two,
      done,
      { ...two, projectId: "foreign" },
      { ...one, deleted: true },
    ],
    "p",
    "2027-01-07",
    "2027-01-09",
  );
  expect(result.summary).toMatchObject({
    inPeriod: 2,
    openNow: 2,
    completed: 1,
  });
  expect(result.tasks.find((t) => t.id === two.id)).toMatchObject({
    inPeriod: false,
    needs: ["First"],
  });
  expect(() => periodReview([], "p", "2027-02-29")).toThrow();
});

it("only supplies verified revisions to exact read targets", () => {
  const t = row("source", 45);
  expect(verifiedReadArgs("record_read", { id: t.id }, [t]).rev).toBe(t.rev);
  expect(
    verifiedReadArgs("task_prepare", { id: t.id, rev: String(t.rev) }, [t]).rev,
  ).toBe(t.rev);
  expect(verifiedReadArgs("record_read", { id: t.id, rev: 99 }, [t]).rev).toBe(
    99,
  );
  expect(
    verifiedReadArgs("record_read", { id: "other" }, [t]).rev,
  ).toBeUndefined();
  expect(
    verifiedReadArgs("record_append", { id: t.id }, [t]).rev,
  ).toBeUndefined();
});
