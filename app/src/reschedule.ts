import { differenceInCalendarDays } from "date-fns";
import { dateKey, shift, parseDay, Item } from "./model";
import { prepareSave } from "./planning/rules";
export function canMove(x: Item) {
  return (
    !!x.date &&
    !x.fixed &&
    x.status !== "done" &&
    x.status !== "doing" &&
    !x.plan?.started &&
    !x.plan?.sent &&
    ["event", "task", "meeting", "experiment", "analysis"].includes(x.kind)
  );
}
function minute(t: string) {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
}
function clock(t: number) {
  if (t < 0 || t >= 1440) throw Error("改期会跨越午夜，请在记录中单独调整时间");
  return [Math.floor(t / 60), t % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function movePlan(x: Item, date: string, time: string, items: Item[]) {
  if (!canMove(x)) throw Error("仅可移动未开始的普通计划");
  if (!date || !Number.isFinite(parseDay(date).getTime()))
    throw Error("请选择目标日期");
  const delta = differenceInCalendarDays(parseDay(date), parseDay(x.date!));
  const duration = x.time && x.endTime ? minute(x.endTime) - minute(x.time) : 0;
  const next = {
    ...x,
    date,
    time: time || x.time,
    endTime: duration && time ? clock(minute(time) + duration) : x.endTime,
    through: x.through ? dateKey(shift(parseDay(x.through), delta)) : undefined,
  };
  return prepareSave(next, items)[0];
}
export function stepPlan(x: Item, key: string, items: Item[]) {
  const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0;
  if (step)
    return movePlan(
      x,
      dateKey(shift(parseDay(x.date!), step)),
      x.time || "",
      items,
    );
  if (!x.time) throw Error("全天计划可向左或向右改期");
  return movePlan(
    x,
    x.date!,
    clock(minute(x.time) + (key === "ArrowUp" ? -15 : 15)),
    items,
  );
}
