import { storeFile } from "../bridge";
import type { Attachment } from "../model";

export type Incoming = { file: File; path: string; summaryOf?: number };
const MiB = 1024 * 1024;
export function collect(previous: Incoming[], entries: Incoming[]) {
  const all = new Map(previous.map((x) => [x.path, x]));
  let skipped = 0;
  for (const entry of entries) {
    const { path, file } = entry;
    if (
      !path ||
      path.length > 480 ||
      /[\\:\x00-\x1f]/.test(path) ||
      path
        .split("/")
        .some(
          (t) =>
            !t ||
            t.startsWith(".") ||
            /^(node_modules|__MACOSX|__pycache__|credentials?|secrets?|private[_-]?keys?)$/i.test(
              t,
            ),
        ) ||
      /(?:^|[-_. ])(?:secrets?|passwords?|dsh api|api[-_ ]?key|credentials?|id_rsa)(?:$|[-_. ])/i.test(
        file.name,
      ) ||
      !/\.(txt|md|csv|tsv|json|pdf|docx|pptx|xlsx|xls|doc|ppt|bib|ris|rtf|html|xml|png|jpe?g|tiff?|svg|webp|r|py|ipynb|sav|dta|parquet)$/i.test(
        file.name,
      ) ||
      file.size > 64 * MiB ||
      !file.size ||
      all.has(path)
    ) {
      skipped++;
      continue;
    }
    all.set(path, entry);
  }
  const data = [...all.values()];
  if (data.length > 80 || data.reduce((n, x) => n + x.file.size, 0) > 256 * MiB)
    throw Error("每批最多 80 份、合计 256 MiB，请分目录添加");
  return { data, skipped };
}
export async function dropped(data: DataTransfer) {
  const files = [...data.files];
  const roots = [...data.items]
    .map((t) => t.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => !!e);
  if (!roots.length)
    return files.map((file) => ({
      file,
      path: file.webkitRelativePath || file.name,
    }));
  const out: Incoming[] = [];
  async function walk(entry: FileSystemEntry, base = "") {
    if (
      entry.name.startsWith(".") ||
      ["node_modules", "__pycache__"].includes(entry.name)
    )
      return;
    if (out.length >= 5000 || base.length > 480)
      throw Error("请选择较小的子目录");
    if (entry.isFile) {
      const file = await new Promise<File>((yes, no) =>
        (entry as FileSystemFileEntry).file(yes, no),
      );
      out.push({ file, path: base + file.name });
    } else {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const chunk = await new Promise<FileSystemEntry[]>((yes, no) =>
          reader.readEntries(yes, no),
        );
        if (!chunk.length) break;
        for (const item of chunk) await walk(item, base + entry.name + "/");
      }
    }
  }
  for (const entry of roots) await walk(entry);
  return out;
}
export function manifest(files: Incoming[], offset = 0) {
  return files
    .slice(offset, offset + 16)
    .map(({ file, path, summaryOf }, i) => ({
      id: "F" + (i + 1 + offset),
      path,
      size: file.size,
      ...(summaryOf ? { summaryOf, indexed: 0, read: 0, archived: 0 } : {}),
    }));
}
export function selection(files: Incoming[], write = storeFile) {
  const cache = new Map<string, Promise<Attachment>>();
  function get(id: string) {
    const item = files[Number(id.slice(1)) - 1];
    if (!/^F[1-9]\d*$/.test(id) || !item)
      throw Error("未选择这份附件，请使用目录中的 F 编号");
    return item;
  }
  async function upload(id: string) {
    const { file, path } = get(id);
    if (!cache.has(id))
      cache.set(
        id,
        write(file).catch((e) => {
          cache.delete(id);
          throw e;
        }),
      );
    return { file: await cache.get(id)!, path };
  }
  async function preview(id: string, page = 1) {
    const { file, path } = get(id);
    if (!Number.isSafeInteger(page) || page < 1) throw Error("页码从 1 开始");
    const bytes = async () => new Uint8Array(await file.arrayBuffer());
    if (/\.(csv|tsv)$/i.test(path)) {
      const { readSheet } = await import("../data/engine");
      const table = readSheet(await bytes(), file.name);
      return {
        path,
        columns: table.headers.slice(0, 150),
        rows: table.rows.length,
        notices: table.notices.slice(0, 3),
      };
    }
    let text = "";
    if (/\.pdf$/i.test(path)) {
      const { openDocument, pageText } = await import("../pdfTools");
      const task = await openDocument(
        { name: file.name, size: file.size, hash: id },
        bytes,
      );
      try {
        const doc = await task.promise;
        return {
          path,
          page,
          pages: doc.numPages,
          text: (await pageText(doc, page)).slice(0, 5500),
        };
      } finally {
        await task.destroy();
      }
    }
    if (/\.(docx|pptx|xlsx)$/i.test(path)) {
      const { unzipSync, strFromU8 } = await import("fflate");
      const zip = unzipSync(await bytes(), {
        filter: (e) =>
          /^(word\/document|ppt\/slides\/slide\d+|xl\/workbook)\.xml$/.test(
            e.name,
          ) &&
          e.originalSize <= 4 * MiB &&
          e.originalSize >= 0 &&
          (!e.name.startsWith("ppt/") ||
            e.name === "ppt/slides/slide" + page + ".xml"),
      });
      const xml = Object.values(zip)[0];
      if (!xml) throw Error("该页没有可读正文，可保留原件");
      const doc = new DOMParser().parseFromString(
        strFromU8(xml),
        "application/xml",
      );
      if (/\.xlsx$/i.test(path))
        return {
          path,
          sheets: Array.from(doc.getElementsByTagName("sheet"), (n) =>
            n.getAttribute("name"),
          ),
        };
      text = Array.from(
        doc.getElementsByTagNameNS("*", "p"),
        (p) => p.textContent,
      ).join("\n");
      if (/\.pptx$/i.test(path))
        return { path, page, text: text.slice(0, 5000) };
    } else if (/\.(txt|md|json|ris|bib|xml|r|py|html)$/i.test(path)) {
      text = await file.slice(0, 2 * MiB).text();
    } else return { path, mode: "仅登记原件" };
    return {
      path,
      page,
      pages: Math.ceil(text.length / 4000),
      text: text.slice((page - 1) * 4000, page * 4000),
      limited: file.size > 2 * MiB,
    };
  }
  return { upload, preview };
}
