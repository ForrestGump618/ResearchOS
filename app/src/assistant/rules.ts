import { dateKey, makeItem, type Item } from "../model";
import { planningHint } from "../planning/rules";
import { reviewPaper } from "../evidence/record";

export type Clue = {
  item: Item;
  fact: string;
  question: string;
  priority: number;
};
export function localChecks(
  items: Item[],
  project?: Item,
  now = new Date(),
): Clue[] {
  const live = items.filter((x) => !x.deleted);
  const scoped = live.filter(
    (x) => x.projectId === project?.id || (!project && !x.projectId),
  );
  const found: Clue[] = [];
  const today = dateKey(now);
  for (const item of scoped) {
    if (
      item.status === "done" ||
      item.kind === "project" ||
      item.kind === "run" ||
      item.kind === "snapshot"
    )
      continue;
    function add(fact: string, question: string, priority: number) {
      if (
        item.assistantMute?.fact === fact &&
        item.assistantMute.rev === item.rev
      )
        return;
      found.push({ item, fact, question, priority });
    }
    if (item.follow && item.follow <= today) {
      add(item.follow + " 应跟进", "现在记录跟进情况吗？", 1);
      continue;
    }
    if (
      ["delivery", "experiment", "task", "meeting", "analysis"].includes(
        item.kind,
      )
    ) {
      const hint = planningHint(item, live, now);
      if (hint && !/^(已核对|已收样|收样 ·|等待交付|最晚开始)/.test(hint)) {
        add(hint, "要核对这项安排吗？", 2);
        continue;
      }
    }
    if (
      item.date &&
      item.date < today &&
      ["task", "delivery", "experiment", "analysis"].includes(item.kind)
    ) {
      add(item.date + " 已过计划日", "是否需要更新进度？", 3);
      continue;
    }
    if (item.kind === "paper") {
      const [issue] = reviewPaper(item, live);
      if (issue) add(issue, "要复核稿件依据吗？", 4);
    }
    if (
      (item.kind === "dataset" || item.kind === "analysis") &&
      item.lab?.plan?.value >= 0 &&
      item.lab.plan.id === -1
    ) {
      add(
        "尚未指定独立单位，只做了按行映射。",
        "需要按个体或其他独立单位汇总吗？",
        5,
      );
    }
  }
  return found
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        String(a.item.date || a.item.follow).localeCompare(
          String(b.item.date || b.item.follow),
        ),
    )
    .slice(0, 3);
}

export type Citation = {
  id: string;
  source: string;
  title: string;
  doi: string;
  pmid: string;
  authors: string;
  year: string;
  journal: string;
  date: string;
  type: string;
};
export type Hits = { count: number; rows: Citation[] };
const doi = (s?: string) =>
  s
    ?.trim()
    .replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, "")
    .toLowerCase();
const referenceKey = (r: Citation) => r.source + "/" + r.id;
export function lookup(r: Citation, items: Item[], project?: Item) {
  return items.find(
    (x) =>
      !x.deleted &&
      x.kind === "reference" &&
      x.projectId === project?.id &&
      ((!!doi(r.doi) && doi(x.doi) === doi(r.doi)) ||
        (!!r.pmid && x.pmid === r.pmid) ||
        x.europePmc === referenceKey(r)),
  );
}
export function toReference(r: Citation, query: string, project?: Item): Item {
  const url =
    "https://europepmc.org/article/" +
    encodeURIComponent(r.source) +
    "/" +
    encodeURIComponent(r.id);
  const link = [
    r.authors,
    [r.journal, r.date || r.year, r.type].filter(Boolean).join(" · "),
    url,
    "仅检索到题录，尚未核对正文。",
  ].filter(Boolean);
  // Source text is not Markdown. Keep it out of embedded image/link syntax.
  const body = link
    .map((x) => x.replace(/[\\\x60*_[\]<>()#!|]/g, "\\$&"))
    .join("\n\n");
  return {
    ...makeItem("reference", r.title, project?.id),
    scope: "unknown",
    publication: "unknown",
    body,
    doi: r.doi,
    pmid: r.pmid,
    europePmc: referenceKey(r),
    url,
    publicQuery: query,
    sourceDate: r.date || r.year,
    checkedAt: new Date().toISOString(),
  };
}

export const PROBE = "请仅回复 OK。";
export function previewEndpoint(value: string, protocol = "") {
  if (
    value.length > 2048 ||
    !/^https?:\/\/[^/]/i.test(value) ||
    /[\\\s#]/.test(value) ||
    value.split("/")[2].includes("@") ||
    (value.includes("?") && !(protocol === "Gemini" && value.slice(value.indexOf("?")) === "?alt=sse"))
  ) return "";
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password) return "";
    if (
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      return value;
  } catch {
    /* invalid input */
  }
  return "";
}
export function scope(project?: Item) {
  return { project: project?.id ?? null, revision: project?.rev ?? null };
}
