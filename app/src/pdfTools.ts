import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Item, refOf, makeItem, Attachment } from "./model";
import { restricted } from "./evidence/record";
import type { Call, Change } from "./agent/actions";
export type Mark = {
  id: string;
  hash: string;
  page: number;
  quote: string;
  at: string;
  kind?: "highlight" | "bookmark" | "comment";
  offset?: number;
  note?: string;
  color?: string;
};
export const flatten = (s: string) => s.replace(/\s+/gu, "").toLowerCase();
export async function openDocument(
  file: Attachment,
  read: (hash: string) => Promise<Uint8Array>,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  if (file.size > 32 * 1024 * 1024) throw Error("阅读器支持 32 MiB 以内的 PDF");
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  signal?.throwIfAborted();
  const local=file as Attachment&{grant?:string;path?:string}
  const data = local.grant&&local.path?
    Uint8Array.from(atob(await (await import("./bridge")).call<string>("view_link",{token:local.grant,path:local.path,hash:file.hash,mode:"pdf"})),c=>c.charCodeAt(0)):await read(file.hash);
  signal?.throwIfAborted();
  lib.GlobalWorkerOptions.workerSrc = worker;
  return lib.getDocument({
    data,
    isEvalSupported: false,
    useWorkerFetch: false,
    maxImageSize: 16000000,
    disableAutoFetch: true,
  });
}
export async function pageText(doc: PDFDocumentProxy, page: number) {
  if (!Number.isInteger(page) || page < 1 || page > doc.numPages)
    throw Error("页码超出范围，共 " + doc.numPages + " 页");
  const info = await (await doc.getPage(page)).getTextContent();
  return info.items
    .map((t) => ("str" in t ? t.str + (t.hasEOL ? "\n" : "") : ""))
    .join("")
    .trim();
}
export type Hit = { page: number; excerpt: string; count: number };
export async function findPages(
  doc: PDFDocumentProxy,
  q: string,
  signal?: AbortSignal,
  progress?: (n: number) => void,
  limit = 200,
) {
  const search = flatten(q);
  if (!search) throw Error("请输入检索词");
  const hits: Hit[] = [];
  let checked = 0;
  for (let page = 1; page <= doc.numPages; page++) {
    signal?.throwIfAborted();
    const text = await pageText(doc, page);
    checked = page;
    progress?.(page);
    const full = flatten(text),
      i = full.indexOf(search);
    if (i === -1) continue;
    let offset = 0,
      n = 0;
    while (offset < text.length && n < i) {
      n += flatten(text[offset++]).length;
    }
    const p = Math.max(0, offset - 35);
    hits.push({
      page,
      excerpt: text.slice(p, p + 140),
      count: full.split(search).length - 1,
    });
    if (hits.length >= limit) break;
  }
  return { hits, checked };
}
export async function pdfAction(
  c: Call,
  x: Item,
  all: Item[],
  read: (hash: string) => Promise<Uint8Array>,
): Promise<Change> {
  const v = c.arguments,
    candidates = [...(x.files||[]),...(x.sourceLocal?.grant&&!x.files?.some(t=>t.hash===x.sourceLocal.hash)?[x.sourceLocal]:[])].filter(
      (f) => /\.pdf$/i.test(f.name) && (!v.hash || f.hash === v.hash),
    );
  if (candidates.length !== 1) throw Error("请选择唯一的 PDF 附件");
  const f = candidates[0];
  const note = (text: string, p?: number) => {
    if (v.kind && !["note", "task"].includes(v.kind))
      throw Error("仅支持笔记和任务");
    const title =
      v.title ||
      (v.kind === "task" ? "复核 · " : "阅读笔记 · ") +
        x.title.slice(0, 150) +
        (p ? " · 第 " + p + " 页" : "");
    return {
      rows: [
        {
          ...makeItem(v.kind || "note", title, x.projectId),
          restricted: restricted(x, all),
          origin: { ...refOf(x), hash: f.hash, page: p },
          body: [
            text,
            v.body,
            "来源 · " +
              f.name +
              (p ? " · 第 " + p + " 页" : "") +
              " · v" +
              x.rev,
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
    };
  };
  if (c.name === "pdf_summary") {
    const marks: Mark[] = (x.annotations || [])
      .filter((m: Mark) => m.hash === f.hash && m.kind !== "bookmark")
      .sort((a: Mark, b: Mark) => a.page - b.page);
    if (!marks.length) throw Error("此文档尚无批注或高亮");
    return note(
      marks
        .map(
          (m) =>
            "第 " + m.page + " 页 · " + m.quote + (m.note ? "\n" + m.note : ""),
        )
        .join("\n\n"),
    );
  }
  const task = await openDocument(f, read);
  try {
    const doc = await task.promise;
    if (c.name === "pdf_find") {
      const r = await findPages(doc, v.query, undefined, undefined, 35);
      return {
        data: {
          文档: f.name,
          总页数: doc.numPages,
          已查页数: r.checked,
          结果: r.hits.map((t) => ({
            页码: t.page,
            摘录: t.excerpt,
            命中: t.count,
          })),
        },
      };
    }
    const text = await pageText(doc, v.page);
    if (!text) throw Error("本页没有可提取的文本");
    if (c.name === "pdf_read")
      return {
        data: {
          文档: f.name,
          页码: v.page,
          总页数: doc.numPages,
          正文: text.slice(0, 10000),
          截断: text.length > 10000,
        },
      };
    const quote = (v.quote || text.slice(0, 6000)).trim();
    if (!flatten(quote) || !flatten(text).includes(flatten(quote)))
      throw Error("选段与该页原文不匹配，请重新选取");
    return note("> " + quote.split("\n").join("\n> "), v.page);
  } finally {
    await task.destroy().catch(() => {});
  }
}
