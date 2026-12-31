import { Item, frozen, refOf, dateKey, parseDay } from "../model";
import { connectRecord } from "../relations";
import { link10, bindings, attached10 } from "../workspace10";
import { setPhase } from "../studio";
import { contactDay } from "../workspace10";

export const describe11 = (t: Item) => ({
  ...refOf(t),
  projectId: t.projectId,
  experimentId: t.experimentId,
  batchId: t.batchId,
  number: t.number10,
  links: t.links10,
  related: t.sourceRefs?.map((r: Item) => r.id),
  date: t.date,
  time: t.time,
  endTime: t.endTime,
  through: t.through,
  weekdays: t.weekdays10,
  interval: t.cadence10,
  contactTime: t.contactTime,
  status: t.status,
  follow: t.follow,
  scheduledContact: t.status==="waiting" ? contactDay(t) : undefined,
  expected: t.dueOn,
  estimatedMinutes:t.minutes88,
  waitingFor: t.waitingFor,
  doi: t.doi,
  pmid: t.pmid,
  completedAt: t.completedAt,
  origin: t.origin,
  files: t.files?.map((v) => ({ name: v.name, hash: v.hash, size: v.size })),
  linkedFile: t.sourceLocal
    ? {
        name: t.sourceLocal.name,
        size: t.sourceLocal.size,
        hash: t.sourceLocal.hash,
      }
    : undefined,
});
export function attachRecord11(a: Item, b: Item) {
  if (a.id === b.id || a.deleted || b.deleted || a.projectId !== b.projectId)
    throw Error("请选择同项目内两条不同记录");
  // Always put the link on the resource, regardless of which way the model phrased it.
  const [resource, target] =
    a.exp10 && !b.exp10 && !frozen(b) ? [b, a] : [a, b];
  if (frozen(resource)) throw Error("请保留冻结版本，从其他记录引用它");
  if (resource.exp10 && target.exp10)
    throw Error("实验与批次用父级字段关联，请勿重复连接");
  let row = link10(connectRecord(resource, target), target);
  if (target.exp10) {
    const parent = target.experimentId || target.id;
    if (
      resource.kind === "task" &&
      ((resource.experimentId && resource.experimentId !== parent) ||
        (target.experimentId &&
          resource.batchId &&
          target.id !== resource.batchId))
    )
      throw Error("任务已有其他实验归属");
    if (!resource.experimentId || resource.experimentId === parent) {
      row.experimentId = parent;
      if (!row.batchId && target.experimentId) row.batchId = target.id;
    }
  }
  return row;
}
export function inspectExperiment(x: Item, items: Item[]) {
  if (!x.exp10) throw Error("请选择实验或批次");
  const linked = attached10(items, x).filter(
    (t) => t.projectId === x.projectId,
  );
  return {
    record: describe11(x),
    design: x.design10?.slice(0, 1400),
    notes: x.body.slice(0, 1800),
    results: x.results10?.slice(0, 1400),
    total: linked.length,
    related: linked.slice(0, 24).map(describe11),
  };
}
export function editExperiment(x: Item, section: string, text: string) {
  if (!x.exp10 || frozen(x) || !text.trim())
    throw Error("请选择允许编辑的实验或批次并填写内容");
  const key = (
    { 设计: "design10", 实验设计:"design10", 记录: "body", 实验记录:"body", 结果: "results10", 结果与讨论:"results10" } as Record<
      string,
      string
    >
  )[section];
  if (!["design10", "body", "results10"].includes(key))
    throw Error("请选择设计、记录或结果");
  if ((x[key] || "").split("\n\n").includes(text.trim())) return x;
  return { ...x, [key]: [x[key], text.trim()].filter(Boolean).join("\n\n") };
}
// Only fill an omitted name from an explicit attribution in the user's message.
export function contactFromRequest(text:string){
  const m=text.match(/(?:在等|等着|等候|等待|等到|等)([\p{Script=Han}A-Za-z·]{2,8}?)(?:的)?(?:回复|回应|答复|回信)/u)
  return m&&!/^(对方|同事|他们|你们|大家|某人|相关人员|其他人)$/.test(m[1])?m[1]:undefined
}
export function changeContact(x: Item, v: Record<string, any>) {
  if (
    x.kind !== "task" ||
    x.inactive ||
    frozen(x) ||
    x.status === "done" ||
    !v.body?.trim()
  )
    throw Error("请选择待跟进任务并填写沟通内容");
  const received = v.decision === "已收到";
  if (!["等待", "已联系", "收到回复", "已收到"].includes(v.decision))
    throw Error("请选择沟通类型");
  if (!received && (!v.date || v.date < dateKey()))
    throw Error("请给出今天或将来的提醒日期");
  if (
    v.expected &&
    (!/^\d{4}-\d\d-\d\d$/.test(v.expected) ||
      dateKey(parseDay(v.expected)) !== v.expected)
  )
    throw Error("请检查承诺日期");
  if (v.weekdays !== undefined && !["是", "否"].includes(v.weekdays))
    throw Error("跳过周末请写是或否");
  if (v.every && !/^(1|2|3|5|7|14|30)$/.test(v.every))
    throw Error("请选择间隔天数");
  const now = new Date().toISOString();
  return {
    ...x,
    ...setPhase(received ? "已完成" : "等待结果"),
    waitingFor: v.title || x.waitingFor,
    waitingSince: x.waitingSince || dateKey(),
    follow: received ? undefined : v.date,
    contactTime: v.time || x.contactTime || "09:00",
    dueOn: v.expected || x.dueOn,
    received10: received ? now : undefined,
    cadence10: v.every ? Number(v.every) : x.cadence10,
    weekdays10:
      v.weekdays === "是" ? true : v.weekdays === "否" ? false : x.weekdays10,
    contacts10: [
      ...(x.contacts10 || []),
      { at: now, text: v.body, kind: v.decision, via: "助手" },
    ],
  };
}
export const canonicalTitle = (s?: string) =>
  (s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s.,:;，。、；：!?！？]+/g, " ")
    .trim();
export function publicationMatch<
  T extends { hit: { title: string; doi?: string; pmid?: string } },
>(pub: Map<string, T>, v: Record<string, any>) {
  if (!pub.size) return;
  const title = canonicalTitle(v.title);
  const ids = [v.pmid, v.doi?.trim().toLowerCase()].filter(Boolean);
  const matches = [
    ...new Map(
      [...pub.values()]
        .filter((t) => title && canonicalTitle(t.hit.title) === title)
        .map((t) => [t.hit.pmid || t.hit.doi?.toLowerCase(), t]),
    ).values(),
  ];
  const named = ids.map((id) => pub.get(id)).filter(Boolean);
  const match = named[0] || (matches.length === 1 ? matches[0] : undefined);
  if (matches.length > 1 && !match)
    throw Error("同名文献不止一条，请用检索返回的 PMID 或 DOI");
  if (
    match &&
    (named.some((v) => v !== match) ||
      (v.pmid && String(match.hit.pmid) !== String(v.pmid)) ||
      (v.doi && match.hit.doi?.toLowerCase() !== v.doi.toLowerCase()) ||
      (matches.length && !matches.includes(match)))
  )
    throw Error("文献标识与检索题录不一致");
  return match;
}

// A task scoped to "this batch" must resolve to one batch in the requested project.
// Do not infer scope from row order, the last opened file, or model prose.
export function taskParent11(task: Item, all: Item[], prompt: string) {
  if (
    task.kind !== "task" ||
    task.rev ||
    !/(?:这(?:个)?批(?:次)?|该批次|此批次|批次(?:下|里|中|内))[^。；\n]{0,25}(?:任务|待办)/.test(
      prompt,
    )
  )
    return;
  if (
    /(?:不|勿|不要|无需|别).{0,8}(?:关联|归属|批次|任务)|独立任务|不同批次|分别/.test(
      prompt,
    )
  )
    return;
  const batches = all.filter(
    (t) =>
      t.projectId === task.projectId &&
      t.exp10 &&
      t.experimentId &&
      !t.deleted &&
      !t.archived &&
      (!task.experimentId || task.experimentId === t.experimentId),
  );
  const named = batches.filter((b) => b.title && prompt.includes(b.title));
  const fresh = batches.filter((b) => !b.rev);
  const options = named.length ? named : fresh.length ? fresh : batches;
  if (options.length !== 1) {
    if (task.batchId && options.some((b) => b.id === task.batchId)) return;
    throw Error("请确定任务所属的批次，传入父实验 experimentId 和批次 batchId");
  }
  const batch = options[0];
  if (task.batchId && task.batchId !== batch.id)
    throw Error("任务与指定批次不一致，请核对批次");
  return batch;
}

// Only use a live batch visible to the current project. A result keeps the
// dataset as its origin even when the user explicitly chooses another batch.
export function resultScope11(table: Item, batchId: string | undefined, items: Item[]) {
  if (batchId !== undefined) {
    const b = items.find(t => t.id === batchId && t.kind === "experiment" && t.exp10 &&
      t.projectId === table.projectId && t.experimentId && !t.deleted && !t.archived);
    if (!b || !items.some(t => t.id === b.experimentId && t.exp10 && !t.experimentId &&
      t.kind === "experiment" && t.projectId === table.projectId && !t.deleted && !t.archived))
      throw Error("请用当前项目内的批次 ID。id 和 rev 仍填写原数据集");
    return { experimentId: b.experimentId, batchId: b.id, links10: [b.id] };
  }
  const target = table.batchId || table.experimentId;
  return { experimentId: table.experimentId, batchId: table.batchId, links10: target ? [target] : [] };
}

// Re-issue only the receipt, never a second write. A different query, batch or
// source must still pass all normal tool checks.
export function pendingResult11(staged: Item[], args: Record<string,any>) {
  return staged.find(t => t.querySnapshot && !t.rev && t.title === args.title &&
    t.origin?.id === args.id && t.origin?.rev === args.rev &&
    t.querySnapshot.sql === args.sql && (!args.hash || t.querySnapshot.hash === args.hash) &&
    (!args.batchId || t.batchId === args.batchId) &&
    t.body.startsWith(args.body + "\n来源 "));
}
