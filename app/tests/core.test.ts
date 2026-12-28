import { it, expect } from "vitest";
import {
  makeItem,
  occupied,
  actionFor,
  weekStart,
  dateKey,
  parseDay,
} from "../src/model";
import { movePlan, stepPlan, canMove } from "../src/reschedule";
const event = {
  ...makeItem("event", "预约"),
  date: "2026-02-27",
  time: "11:00",
  endTime: "12:30",
};
it("ordinary planned time is the union and excludes passive waits", () => {
  expect(
    occupied([
      event,
      { ...event, time: "12:00", endTime: "13:00" },
      { ...event, time: "08:00", status: "waiting" },
    ]),
  ).toEqual({ total: 120, overlap: true });
});
it("a repeated conversion follows the same action id", () => {
  const m = makeItem("meeting", "记录");
  const next = actionFor(m, "操作", []);
  expect(actionFor(m, " 操作 ", [next]).id).toBe(next.id);
  expect(actionFor(makeItem("meeting", "记录"), "操作", [next]).id).not.toBe(
    next.id,
  );
});
it("a local Sunday stays in the week starting on the prior Monday", () => {
  expect(dateKey(weekStart(parseDay("2026-03-01")))).toBe("2026-02-23");
});
it("drag preserves duration, independent review date and cycle length", () => {
  const next = movePlan(
    { ...event, through: "2026-03-01", follow: "2026-03-04" },
    "2026-03-02",
    "09:00",
    [],
  );
  expect(next).toMatchObject({
    time: "09:00",
    endTime: "10:30",
    date: "2026-03-02",
    through: "2026-03-04",
    follow: "2026-03-04",
  });
  expect(stepPlan(next, "ArrowUp", []).endTime).toBe("10:15");
  expect(() => movePlan(event, event.date, "23:20", [])).toThrow();
});
it("protects fixed dates, started activities and actual receipts", () => {
  for (const change of [
    { fixed: true },
    { status: "done" as const },
    { plan: { started: "2026-01-02" } },
    { kind: "delivery" },
  ]) {
    expect(canMove({ ...event, ...change })).toBe(false);
    expect(() => stepPlan({ ...event, ...change }, "ArrowRight", [])).toThrow();
  }
});
