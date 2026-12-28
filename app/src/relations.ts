import { Item, makeItem, refOf } from "./model";
export function addTags(old: string[] = [], value: string) {
  const result = [...old];
  for (const s of value.split(/[，,、;\n#]/)) {
    const tag = s.trim();
    if (!tag) continue;
    if (tag.length > 32 || /[\u0000-\u001f]/.test(tag))
      throw Error("标签限 32 个字符");
    if (!result.some((t) => t.toLowerCase() === tag.toLowerCase()))
      result.push(tag);
  }
  if (result.length > 20) throw Error("每条记录最多 20 个标签");
  return result;
}
export function sourceUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw Error("请填写完整的网址，包含 https://");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    /[\r\n]/.test(raw) ||
    url.href.length > 3000
  )
    throw Error("只接受不含账号与密码的 HTTP 或 HTTPS 地址");
  if (
    [...url.searchParams.keys()].some((k) =>
      /(pass|secret|api.?key|token|signature|credential)/i.test(k),
    )
  )
    throw Error("请去掉链接里的密钥或临时签名");
  return url.href;
}
export function connectRecord(x: Item, t: Item) {
  if (
    x.projectId !== t.projectId ||
    x.id === t.id ||
    t.deleted ||
    t.kind === "sample"
  )
    throw Error("请选择同一项目中的其他记录");
  return {
    ...x,
    sourceRefs: [
      ...(x.sourceRefs || []).filter((v: any) => v.id !== t.id),
      refOf(t),
    ],
  } as Item;
}
export function scheduleRows(changes: Item[], all: Item[]) {
  const result = [...changes];
  for (const item of changes) {
    if (item.deleted || item.kind !== "event") continue;
    if (!item.date && !item.rev) throw Error("请给日程选择日期");
    if (!item.parentId && !item.rev) {
      const parent = makeItem("task", item.title, item.projectId);
      if (item.discussionId) parent.discussionId = item.discussionId;
      result[result.indexOf(item)] = { ...item, parentId: parent.id };
      result.push(parent);
    } else if (item.parentId) {
      const p =
        changes.find((t) => t.id === item.parentId) ||
        all.find((t) => t.id === item.parentId);
      if (
        !p ||
        p.deleted ||
        !["experiment", "task"].includes(p.kind) ||
        p.projectId !== item.projectId
      )
        throw Error("所属任务已变化，请重新选择");
    }
  }
  return result;
}
export function finalize(x: Item, items: Item[]) {
  const { tagDraft, ...item } = x;
  if (tagDraft?.trim()) item.tags = addTags(item.tags, tagDraft);
  if (item.kind === "sourcefile") {
    if (item.sourceUrl?.trim()) item.sourceUrl = sourceUrl(item.sourceUrl);
    else if (!item.sourceLocal && !item.files?.length)
      throw Error("请关联本地原件、在线地址或添加附件");
  }
  for (const id of [
    item.discussionId,
    ...(item.sourceRefs || []).map((t: any) => t.id),
  ].filter(Boolean)) {
    const t = items.find((s) => s.id === id);
    if (t && t.projectId !== item.projectId)
      throw Error("请先解除其他项目的关联");
  }
  return item as Item;
}
