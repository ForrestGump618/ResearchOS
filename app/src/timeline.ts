import { Item, dateKey, parseDay, shift, plannable } from "./model";
import { canMove, movePlan } from "./reschedule";
import { prepareSave } from "./planning/rules";
import { differenceInCalendarDays } from "date-fns";

export const gap = (a: string, b: string) =>
  differenceInCalendarDays(parseDay(a), parseDay(b));
export const plus = (a: string, n: number) => dateKey(shift(parseDay(a), n));
export const dayOK = (s?: string): s is string =>
  !!s && /^\d{4}-\d\d-\d\d$/.test(s) && dateKey(parseDay(s)) === s;
export function span(x: Item) {
  if (!plannable(x) || x.deleted || !dayOK(x.date)) return;
  return {
    start: x.date,
    end: dayOK(x.through) && x.through >= x.date ? x.through : x.date,
  };
}
export function schedule(x: Item, date: string, through: string, all: Item[]) {
  if (!dayOK(date) || !dayOK(through) || through < date)
    throw Error("请核对起止日期");
  if (!canMove({ ...x, date: x.date || date }))
    throw Error("固定、已开始或已完成的计划请在原记录中核对");
  const next = x.date ? movePlan(x, date, x.time || "", all) : { ...x, date };
  const updates = prepareSave(
    { ...next, through: date === through ? undefined : through },
    all,
  );
  if (updates.length !== 1) throw Error("此变更涉及关联记录，请在原记录中核对");
  return updates[0];
}
export function segments(rows: Item[], start: string, days: number) {
  return rows
    .flatMap((x) => {
      const s = span(x);
      if (!s) return [];
      const l = gap(s.start, start),
        r = gap(s.end, start) + 1;
      if (l >= days || r <= 0) return [];
      return [
        {
          x,
          ...s,
          l: Math.max(l, 0),
          r: Math.min(days, r),
          cutLeft: l < 0,
          cutRight: r > days,
        },
      ];
    })
    .sort(
      (a, b) =>
        a.start.localeCompare(b.start) || a.x.title.localeCompare(b.x.title),
    );
}
