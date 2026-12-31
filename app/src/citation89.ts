import type { Item } from "./model";
import { doiOf, duplicate, type Citation } from "./citations88";

type Provenance = "PubMed" | "Crossref" | "Europe PMC";
export type Matched = Citation & {
  pdf88?: File;
  via89?: Provenance;
  notice89?: string;
  manual89?: boolean;
};
type Source = {
  pubmed: (q: string) => Promise<Citation[]>;
  europe?: (identifier: string) => Promise<Citation[]>;
  crossref: (id: string) => Promise<Citation | undefined>;
};
const clean = (v?: string) =>
  (v || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, "");
export function sameIdentifier(a: Citation, b: Citation) {
  const x = doiOf(a.doi || ""),
    y = doiOf(b.doi || "");
  if ((x && y && x !== y) || (a.pmid && b.pmid && a.pmid !== b.pmid))
    return false;
  return !!((x && y && x === y) || (a.pmid && a.pmid === b.pmid));
}
export function mergeFields(
  item: Partial<Citation>,
  source: Citation,
): Partial<Citation> {
  const result: Partial<Citation> = {};
  for (const key of [
    "pmid",
    "doi",
    "journal",
    "authors",
    "abstract",
    "year",
    "url",
  ] as const) {
    const v = source[key]?.trim();
    if (v && !item[key]?.trim()) result[key] = v;
  }
  const title = item.title?.trim() || "";
  if (
    source.title &&
    (!title ||
      title === item.doi ||
      title === item.url ||
      /^PMID\s*:?\s*\d+$/i.test(title) ||
      title === item.pmid ||
      /^https?:\/\/(?:dx\.)?doi\.org\/|^10\.\d{4,9}\/\S+$/i.test(title)) &&
    title !== source.title
  )
    result.title = source.title.slice(0, 220);
  return result;
}
export function citationPatch(old: Item, hit: Matched) {
  if (
    !hit.via89 ||
    !sameIdentifier({ title: old.title, pmid: old.pmid, doi: old.doi }, hit)
  )
    return {};
  const patch = mergeFields(old, hit);
  return Object.keys(patch).length
    ? { ...patch, metadata89: hit.via89, checkedAt: new Date().toISOString() }
    : {};
}
export function combineCitations(rows: Matched[]) {
  const out: Matched[] = [];
  for (const row of rows) {
    const old = out.find((v) => duplicate(v, row));
    if (!old) out.push({ ...row });
    else {
      Object.assign(old, mergeFields(old, row));
      if (row.pdf88 && !old.pdf88) old.pdf88 = row.pdf88;
      if (row.via89 && !old.via89) old.via89 = row.via89;
      if (row.via89 && !row.manual89 && sameIdentifier(old, row)) {
        delete old.notice89;
        delete old.manual89;
      }
    }
  }
  return out;
}

const matched = (
  record: Matched,
  hit: Citation,
  via89: Provenance,
): Matched => ({
  ...record,
  ...mergeFields(record, hit),
  title: hit.title || record.title,
  via89,
});
const fail = (r: Matched, notice89: string): Matched => ({
  ...r,
  notice89,
  manual89: true,
});
const term = (v: Matched) =>
  v.pmid ? v.pmid + "[pmid]" : '"' + v.doi?.replace(/["\\]/g, "") + '"[doi]';

// Only repeat idempotent public lookups. Never retry writes or a policy/validation failure.
export async function retryMetadata<T>(
  read: () => Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const value = await read();
      signal.throwIfAborted();
      return value;
    } catch (err) {
      signal.throwIfAborted();
      if (
        attempt >= 2 ||
        !/HTTP (?:408|429|500|502|503|504)\b|连接失败|请求超时|接收结果中断|未返回有效的 JSON|检索服务繁忙|Failed to fetch/.test(
          String(err),
        )
      )
        throw err;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => {
            signal.removeEventListener("abort", stop);
            resolve();
          },
          (attempt + 1) * 1250,
        );
        function stop() {
          clearTimeout(timer);
          reject(signal.reason);
        }
        signal.addEventListener("abort", stop, { once: true });
      });
    }
  }
}

/** Resolve exact public identifiers together. Never guess a match for an ambiguous title. */
export async function resolveCitations(
  input: Matched[],
  source: Source,
  signal: AbortSignal,
  progress?: (n: number) => void,
) {
  const result: Matched[][] = input.map(() => []);
  const ids: number[] = [],
    titles: number[] = [];
  input.forEach((x, i) => {
    if (x.pmid || x.doi) ids.push(i);
    else titles.push(i);
  });
  let calls = 0,
    done = 0;
  const ask = async (q: string) => {
    signal.throwIfAborted();
    if (calls++) await new Promise((r) => setTimeout(r, 400));
    signal.throwIfAborted();
    return retryMetadata(() => source.pubmed(q), signal);
  };
  for (let i = 0; i < ids.length; ) {
    const batch = [ids[i++]];
    while (
      i < ids.length &&
      batch.length < 8 &&
      new TextEncoder().encode(
        [...batch, ids[i]].map((j) => term(input[j])).join(" OR "),
      ).length < 1200
    )
      batch.push(ids[i++]);
    let hits: Citation[] = [];
    let offline = false;
    try {
      hits = await ask(batch.map((j) => term(input[j])).join(" OR "));
    } catch {
      offline = true;
    }
    for (const index of batch) {
      signal.throwIfAborted();
      const v = input[index];
      const matches = hits.filter((t) => sameIdentifier(v, t));
      if (matches.length === 1)
        result[index] = [matched(v, matches[0], "PubMed")];
      else if (matches.length > 1)
        result[index] = matches.map((h) => ({
          ...matched(v, h, "PubMed"),
          manual89: true,
          notice89: "请选择匹配项",
        }));
      else if (source.europe) {
        const query =
          v.pmid && /^\d+$/.test(v.pmid)
            ? "EXT_ID:" + v.pmid + " AND SRC:MED"
            : v.doi && /^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/i.test(v.doi)
              ? 'DOI:"' + v.doi + '"'
              : "";
        if (query) {
          try {
            const alternatives = (await source.europe(query)).filter((h) =>
              sameIdentifier(v, h),
            );
            if (alternatives.length === 1) {
              let paper = matched(v, alternatives[0], "Europe PMC");
              if (
                !v.pmid &&
                paper.pmid &&
                /^\d+$/.test(paper.pmid) &&
                !paper.abstract &&
                !offline
              ) {
                try {
                  const full = (await ask(paper.pmid + "[pmid]")).find(
                    (h) => sameIdentifier(paper, h) && h.pmid === paper.pmid,
                  );
                  if (full) paper = matched(paper, full, "PubMed");
                } catch {
                  signal.throwIfAborted();
                }
              }
              result[index] = [paper];
            } else if (alternatives.length > 1) {
              result[index] = alternatives.map((h) => ({
                ...matched(v, h, "Europe PMC"),
                manual89: true,
                notice89: "请选择匹配项",
              }));
            }
          } catch {
            signal.throwIfAborted();
            offline = true;
          }
        }
      }
      if (
        !result[index].length &&
        v.doi &&
        !v.pmid &&
        !hits.some((t) => t.doi && doiOf(t.doi) === v.doi)
      ) {
        try {
          const hit = await retryMetadata(
            () => source.crossref(v.doi!),
            signal,
          );
          if (hit && sameIdentifier(v, hit))
            result[index] = [matched(v, hit, "Crossref")];
        } catch {
          offline = true;
        }
      }
      if (!result[index].length)
        result[index] = [
          fail(v, offline ? "暂未连通，可重试" : "未匹配，请核对标识符"),
        ];
      progress?.(++done);
    }
  }
  for (const index of titles) {
    const v = input[index];
    signal.throwIfAborted();
    if (v.url || (v.pdf88 && v.title === v.pdf88.name.replace(/\.pdf$/i, ""))) {
      result[index] = [fail(v, "请补充题名或 DOI")];
    } else {
      try {
        const hits = await ask(v.title);
        const exact = hits.filter(
          (h) =>
            clean(h.title) === clean(v.title) &&
            (!h.year || !v.year || v.year === h.year),
        );
        if (exact.length === 1)
          result[index] = [matched(v, exact[0], "PubMed")];
        else if (input.length === 1 && hits.length)
          result[index] = hits.map((h) => ({
            ...matched(v, h, "PubMed"),
            manual89: true,
            notice89: "请选择匹配项",
          }));
        else
          result[index] = [
            fail(
              v,
              hits.length ? "多条候选，请单独核对" : "未匹配，可手动收录",
            ),
          ];
      } catch {
        result[index] = [fail(v, "暂未连通，可重试")];
      }
    }
    progress?.(++done);
  }
  signal.throwIfAborted();
  return combineCitations(result.flat());
}
