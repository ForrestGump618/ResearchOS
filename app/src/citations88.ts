import type { Item } from "./model";

export type Citation = {
  title: string;
  authors?: string;
  journal?: string;
  year?: string;
  abstract?: string;
  url?: string;
  doi?: string;
  pmid?: string;
};
export function doiOf(input: string){
  const s=input.replace(/(https?:\/\/(?:dx\.)?doi\.org\/[^\s?#]+)(?:[?#]\S*)/gi,"$1")
  let doi=s.match(/\b10\.\d{4,9}\/[^\s{}<>"\u3000，。]+/i)?.[0]?.replace(/[;.,:]+$/,"")
  if(!doi)return
  try{doi=decodeURIComponent(doi)}catch{/* Preserve literal percent signs. */}
  while(doi.endsWith(")") && doi.split(")").length>doi.split("(").length)doi=doi.slice(0,-1)
  if(/[\s"\\]/.test(doi))return
  return doi.toLowerCase()
}
export function citationLine(line: string): Citation {
  const doi = doiOf(line),
    pmid = line.match(
      /(?:^(?=\d{1,9}$)|\bpmid\s*:?\s*|pubmed\.ncbi\.nlm\.nih\.gov\/)(\d{1,9})(?:\b|$)/i,
    )?.[1];
  const url = line.match(/https?:\/\/[^\s<>"{}]+/i)?.[0];
  return { title: line.trim().slice(0, 220), doi, pmid, url };
}
const compact = (s: string | undefined) =>
  s?.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
export function parseCitations(source: string): Citation[] {
  const raw = source
    .replace(/^\ufeff/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!raw) return [];
  if (/^TY\s*-\s*/im.test(raw)) {
    return raw.split(/^ER\s*-[^\n]*$/im).flatMap((record) => {
      const fields = Array.from(
        record.matchAll(/^([A-Z0-9]{2})\s*-\s*(.*?)\s*$/gm),
      );
      const values = (...tags: string[]) =>
        fields
          .filter((m) => tags.includes(m[1]))
          .map((m) => m[2].trim())
          .filter(Boolean);
      const title = values("TI", "T1", "CT")[0],
        url = values("UR")[0],
        doi = doiOf(values("DO")[0] || url || "");
      const pmid = values("PM", "AN").find((s) => /^\d{1,9}$/.test(s));
      return title || doi || pmid
        ? [
            {
              title: title || doi || "PMID " + pmid,
              authors: values("AU", "A1").join(", "),
              journal: values("JO", "JF", "T2", "JA")[0],
              year: values("PY", "Y1")[0]?.slice(0, 4),
              abstract: values("AB", "N2")[0],
              doi,
              pmid,
              url,
            },
          ]
        : [];
    });
  }
  if (/^@\w+\s*[{(]/m.test(raw)) {
    return raw.split(/(?=^@\w+\s*[{(])/m).flatMap((record) => {
      const fields: Record<string, string> = {};
      for (const m of record.matchAll(
        /(?:^|,)\s*(\w+)\s*=\s*(?:\{((?:[^{}]|\{[^{}]*\})*)\}|"([^"]*)"|(\d+))/gm,
      ))
        fields[m[1].toLowerCase()] = compact(m[2] || m[3] || m[4]) || "";
      const { title, journal, year, url, abstract, pmid } = fields,
        doi = doiOf(fields.doi || url || "");
      return title || doi
        ? [
            {
              title: title || doi!,
              authors: fields.author?.replace(/\s+and\s+/gi, ", "),
              journal,
              year,
              url,
              abstract,
              doi,
              pmid,
            },
          ]
        : [];
    });
  }
  return raw
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(citationLine);
}
export function duplicate(a: Partial<Citation>, b: Partial<Citation>) {
  if (a.pmid && b.pmid && String(a.pmid)!==String(b.pmid)) return false;
  if (a.doi && b.doi)
    return (
      (doiOf(a.doi) || a.doi.trim().toLowerCase()) ===
      (doiOf(b.doi) || b.doi.trim().toLowerCase())
    );
  if (a.pmid && b.pmid) return String(a.pmid) === String(b.pmid);
  if (a.url && a.url === b.url) return true;
  const key = (s: string) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\p{P}\s]+/gu, "");
  return !!(
    a.title &&
    b.title &&
    key(a.title) &&
    key(a.title) === key(b.title) &&
    (!a.year || !b.year || a.year === b.year)
  );
}
export function findExisting(rows: Item[], q: Citation, pid?: string) {
  const matches = rows.filter(
    (t) => !t.deleted && t.kind === "reference" && duplicate(q, t),
  );
  return (
    matches.find(
      (t) => t.projectId === pid || (pid && t.shared10?.includes(pid)),
    ) || matches[0]
  );
}
