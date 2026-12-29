import { type Item, makeItem, dateKey, frozen } from "./model";
import { type Section, bindings } from "./workspace10";

export function parentChoices(list: Section[], key: string) {
  const map = new Map(list.map((x) => [x.key, x.parent]));
  return list.filter((x) => {
    let current: string | undefined = x.key;
    const seen = new Set([key]);
    while (current) {
      if (seen.has(current)) return false;
      seen.add(current);
      current = map.get(current);
    }
    return true;
  });
}
// Existing keys are also used by notes. Preserve them and merge only missing branches.
export function mergeSections(list: Section[], template: Section[]) {
  const next = list.slice(),
    keys = new Map<string, string>(),
    seen = new Set<string>();
  function add(row: Section) {
    if (seen.has(row.key)) return;
    seen.add(row.key);
    const parentRow = template.find((x) => x.key === row.parent);
    if (parentRow) add(parentRow);
    const parent = row.parent ? keys.get(row.parent) : undefined;
    const previous =
      next.find((v) => v.key === row.key) ||
      next.find(
        (v) => v.parent === parent && v.title.trim() === row.title.trim(),
      );
    keys.set(row.key, previous?.key || row.key);
    if (!previous) next.push({ ...row, parent });
  }
  template.forEach(add);
  return next;
}
export const folderPath = (s: string = "") =>
  s
    .split(/[\\／/]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .join("/");
export function foldersOf(rows: Item[]) {
  const result = new Set<string>();
  for (const x of rows) {
    const parts = folderPath(x.folder11).split("/");
    for (let i = 1; i <= parts.length; i++)
      if (parts[0]) result.add(parts.slice(0, i).join("/"));
  }
  return [...result].sort((a, b) => a.localeCompare(b, "zh-CN"));
}
export function unlink11(row: Item, target: Item) {
  if (frozen(row)) throw Error("请保留冻结版本");
  const next: Item = {
    ...row,
    links10: (row.links10 || []).filter((id: string) => id !== target.id),
    sourceRefs: (row.sourceRefs || []).filter((t: Item) => t.id !== target.id),
  };
  if (row.batchId === target.id) {
    next.batchId = undefined;
    if (
      row.experimentId === target.experimentId &&
      !next.links10.includes(row.experimentId)
    )
      next.experimentId = undefined;
  }
  if (row.experimentId === target.id && !row.batchId)
    next.experimentId = undefined;
  return next;
}
export function invite11(raw: string) {
  const candidate = raw.match(/https:\/\/[^\s，。；、）<>"'】]+/i)?.[0] || "";
  const code =
    raw
      .replace(candidate, "")
      .match(/(?:^|[^\d])(\d{3}[- ]?\d{3}[- ]?\d{3})(?!\d)/)?.[1]
      .replace(/\D/g, "") || "";
  let url = "";
  if (candidate) {
    const u = new URL(candidate);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      !["meeting.tencent.com", "meeting.qq.com", "voovmeeting.com"].includes(
        u.hostname,
      ) ||
      !/^\/(?:dm|s|join|p|user-center|meeting)\//.test(u.pathname)
    )
      throw Error("请粘贴腾讯会议的入会链接");
    url = u.href;
  }
  if (!url && !code) throw Error("请填写九位会议号或入会链接");
  return { code, url };
}
export function when11(x: Item) {
  const when = (time: string) => {
    if (
      !/^\d{4}-\d\d-\d\d$/.test(x.date || "") ||
      !/^\d\d:\d\d$/.test(time || "")
    )
      throw Error("请先填写日期和起止时间");
    const d = new Date(x.date + "T" + time + ":00");
    if (
      !isFinite(+d) ||
      dateKey(d) !== x.date ||
      d.toTimeString().slice(0, 5) !== time
    )
      throw Error("请检查本地时间");
    const offset = -d.getTimezoneOffset(),
      pad = (v: number) => String(v).padStart(2, "0");
    return (
      x.date +
      "T" +
      time +
      ":00" +
      (offset < 0 ? "-" : "+") +
      pad(Math.floor(Math.abs(offset) / 60)) +
      ":" +
      pad(Math.abs(offset) % 60)
    );
  };
  const start = when(x.time!),
    end = when(x.endTime!);
  if (Date.parse(end) <= Date.parse(start))
    throw Error("结束时间需晚于开始时间");
  return { start, end, subject: x.title.trim() };
}
export function meetingRows(
  x: Item,
  rows: Item[],
  info: any,
  action: string,
  sync: boolean,
) {
  const updates: Item[] = [];
  const t: Item = { ...x };
  const old = x.tencent11 || {};
  if (action === "cancel") t.tencent11 = { ...old, cancelled: true };
  else if (action === "paste") t.tencent11 = invite11(info);
  else {
    const id = String(info.meeting_id || "");
    if (!/^\d{1,32}$/.test(id) || (old.id && id !== old.id))
      throw Error("请核对腾讯会议回执");
    const code = String(info.meeting_code || old.code || "");
    if (old.code && code !== old.code) throw Error("收到的会议号与原记录不同");
    const url = info.join_url || info.meeting_link || old.url || "";
    const link = url ? invite11(url).url : "";
    if (info.meeting_type && info.meeting_type !== "0")
      throw Error("周期会议请单独关联对应场次");
    if (action === "get") {
      const local = (v: string) =>
        new Date(/^\d+$/.test(v) ? Number(v) * (v.length > 10 ? 1 : 1000) : v);
      const start = local(info.start_time),
        end = local(info.end_time);
      if (
        !isFinite(+start) ||
        !isFinite(+end) ||
        +end <= +start ||
        dateKey(start) !== dateKey(end)
      )
        throw Error("请核对会议日期");
      Object.assign(t, {
        date: dateKey(start),
        time: start.toTimeString().slice(0, 5),
        endTime: end.toTimeString().slice(0, 5),
        title: info.subject || x.title,
      });
    }
    t.tencent11 = {
      id,
      code,
      url: link,
      at: new Date().toISOString(),
      title: t.title,
      date: t.date,
      time: t.time,
      endTime: t.endTime,
    };
  }
  const prior = rows.find((r) => r.meetingSlot11 === x.id && !r.deleted);
  if (prior && frozen(prior)) throw Error("日历记录已锁定");
  if (action === "cancel") {
    if (prior) updates.push({ ...prior, archived: true });
  } else if ((prior || sync) && t.date && t.time) {
    const slot = prior || {
      ...makeItem("task", t.title, t.projectId),
      ...bindings(t),
      meetingSlot11: t.id,
    };
    updates.push({
      ...slot,
      archived: false,
      title: t.title,
      date: t.date,
      time: t.time,
      endTime: t.endTime,
    });
  }
  return [t, ...updates];
}
