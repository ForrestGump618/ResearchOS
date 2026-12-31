import type { Line89 } from "../forecast89";
type Projection = {
  tasks: Line89[];
  count: number;
  omitted: number;
  daily: number;
  completion?: string;
  minutes: number;
  pending: number;
  moreEffortFinish?: string;
  today: string;
  deadline?: string;
};
const clean = (x: string) =>
  x
    .replace(/[\n\r|<>\\*_\x60[\]~]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 95);
const dates = (s: string) =>
  [...s.matchAll(/\b(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/g)].map(
    ([, y, m, d]) => y + "-" + m.padStart(2, "0") + "-" + d.padStart(2, "0"),
  );
const stamps = (t: Line89) =>
  [t.start, t.finish]
    .filter((v): v is string => !!v)
    .map((s) => s.slice(0, 10));
function grid(f: Projection) {
  const rows = f.tasks.map((t) =>
    [
      clean(t.title),
      t.waiting
        ? "等待"
        : t.minutes
          ? String(t.minutes)
          : t.milestone
            ? "里程碑"
            : "—",
      t.finish
        ? t.waiting
          ? t.finish.slice(0, 10)
          : t.finish
        : clean(t.issue || "待确认"),
    ].join(" | "),
  );
  const edges = f.tasks
    .filter((t) => t.depends?.length)
    .map(
      (t) => t.depends.map((s) => clean(s)).join("、") + " → " + clean(t.title),
    );
  return [
    "| 任务 | 分钟 | 预计完成 |",
    "| --- | ---: | --- |",
    ...rows.map((s) => "| " + s + " |"),
    ...(f.omitted ? ["", "\n另有 " + f.omitted + " 项，可在计划页查看。"] : []),
    ...(edges.length ? ["", edges.join("  \n")] : []),
  ].join("\n");
}
function summary(f: Projection) {
  const when = f.completion
    ? "，预计 **" + f.completion + "** 完成"
    : f.pending
      ? "，还有 " + f.pending + " 项待确认"
      : "";
  return (
    "按每天 " +
    (f.daily % 60 ? f.daily + " 分钟" : f.daily / 60 + " 小时") +
    " 试算，" +
    f.count +
    " 项任务" +
    (f.pending ? "已知用时" : "合计") +
    " **" +
    f.minutes +
    " 分钟**" +
    when +
    "。"
  );
}
// Only replace schedule tables for a single scenario. Leave interpretation, comparisons
// and unrelated tables alone. A conflicting date must never enter the saved transcript.
export function checkedForecastText(
  text: string,
  f: Projection,
  request: string,
) {
  if (!f?.tasks?.length) return text;
  const names = f.tasks.map((t) => t.title);
  const otherDates = [f.today, f.deadline, f.moreEffortFinish].map((d) =>
    d?.slice(0, 10),
  );
  let replaced = false,
    conflict = false;
  const parts = text.split("\n");
  const keep: string[] = [];
  for (let i = 0; i < parts.length; ) {
    if (
      /^\s*\|.*\|/.test(parts[i]) &&
      i + 1 < parts.length &&
      /^\s*\|[\s:|-]+\|/.test(parts[i + 1])
    ) {
      let j = i + 2;
      while (j < parts.length && /^\s*\|.*\|/.test(parts[j])) j++;
      const block = parts.slice(i, j).join("\n");
      if (
        names.some((n) => n && block.includes(n)) &&
        /排期|试算|时间|日期|起止|预计|完成|工时|分钟/.test(parts[i])
      ) {
        if (!replaced) keep.push("", grid(f), "");
        replaced = true;
        i = j;
        continue;
      }
    }
    const line = parts[i++],
      found = dates(line);
    const related = f.tasks.filter((t) => t.title && line.includes(t.title));
    if (
      related.length === 1 &&
      found.some(
        (d) => !stamps(related[0]).includes(d) && !otherDates.includes(d),
      )
    )
      conflict = true;
    if (
      /(?:项目|整体|全部).{0,18}(完工|完成|交付|结束)/.test(line) &&
      found.length === 1 &&
      !/(建议|假设|缓冲|风险|若|增加|额外|目标|原定)/.test(line) &&
      f.completion &&
      found[0] !== f.completion.slice(0, 10)
    )
      conflict = true;
    const total = line
      .replace(/[*_,]/g, "")
      .match(/(?:总计|合计|总用时|共计|总工时)[^\d\n]{0,8}(\d+)\s*分钟/);
    if (total && Number(total[1]) !== f.minutes) conflict = true;
    keep.push(line);
  }
  if (conflict) return summary(f) + "\n\n" + grid(f);
  if (
    !replaced &&
    /(?:表格|逐项|列出每|每一项).{0,20}(?:工期|日期|时间|排期|预计)/.test(
      request,
    )
  )
    keep.push("", grid(f));
  return keep
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
