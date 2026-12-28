import { unzipSync, strFromU8 } from "fflate";
import { Item, makeItem } from "./model";
export async function workbook(file: File) {
  if (file.size > 8388608) throw Error("工作簿上限 8 MiB");
  let total = 0;
  const z = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (
        !/^xl\/(workbook.xml|sharedStrings.xml|_rels\/workbook.xml.rels|worksheets\/sheet\d+\.xml)$/.test(
          f.name,
        )
      )
        return false;
      total += f.originalSize;
      if (total > 12582912) throw Error("展开的表格超过 12 MiB");
      return true;
    },
  });
  function xml(path: string) {
    if (!z[path]) throw Error("未找到工作簿部件 " + path);
    const src = strFromU8(z[path]);
    if (/<!DOCTYPE|<!ENTITY/i.test(src)) throw Error("不支持外部实体");
    const d = new DOMParser().parseFromString(src, "application/xml");
    if (d.querySelector("parsererror")) throw Error("工作簿结构无效");
    return d;
  }
  const get = (d: Element | Document, n: string) =>
    Array.from(d.getElementsByTagNameNS("*", n));
  const strings = z["xl/sharedStrings.xml"]
    ? get(xml("xl/sharedStrings.xml"), "si").map((t) =>
        get(t, "t")
          .map((a) => a.textContent)
          .join(""),
      )
    : [];
  const rels = get(xml("xl/_rels/workbook.xml.rels"), "Relationship");
  const options = get(xml("xl/workbook.xml"), "sheet")
    .filter(
      (t) => !["hidden", "veryHidden"].includes(t.getAttribute("state") || ""),
    )
    .map((t, i) => {
      const id =
        t.getAttribute("r:id") ||
        t.getAttributeNS(
          "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
          "id",
        );
      const target =
        rels
          .find(
            (r) =>
              r.getAttribute("Id") === id &&
              r.getAttribute("TargetMode") !== "External",
          )
          ?.getAttribute("Target") || "";
      const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
      const name = t.getAttribute("name") || "表" + (i + 1);
      return {
        name,
        path,
        csv: () => {
          const lines = get(xml(path), "row");
          if (lines.length > 30000) throw Error("请选用较小的工作表");
          let width = 0,
            chars = 0;
          const rows = lines.map((r) => {
            const cells: string[] = [];
            for (const c of get(r, "c")) {
              const letters = c.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
              const idx = letters
                ? Array.from(letters).reduce(
                    (i, l) => i * 26 + l.charCodeAt(0) - 64,
                    0,
                  ) - 1
                : cells.length;
              if (idx >= 256) throw Error("上限 256 列");
              const type = c.getAttribute("t"),
                v = get(c, "v")[0]?.textContent ?? "";
              const value =
                type === "s"
                  ? strings[Number(v)]
                  : type === "inlineStr"
                    ? get(c, "t")
                        .map((a) => a.textContent)
                        .join("")
                    : v;
              if (value == null || type === "e" || (get(c, "f").length && !v))
                throw Error("存在错误或未缓存公式，请在原表核对");
              chars += value.length;
              if (chars > 2097152) throw Error("工作表文本过大");
              cells[idx] = value;
            }
            width = Math.max(width, cells.length);
            return cells;
          });
          if (rows.length * width > 300000) throw Error("单元格过多");
          const csv = rows
            .map((row) =>
              Array.from(
                { length: width },
                (_, i) => '"' + (row[i] || "").replaceAll('"', '""') + '"',
              ).join(","),
            )
            .join("\n");
          return new File(
            [csv],
            file.name.replace(/\.xlsx$/i, "") + " - " + name + ".csv",
            { type: "text/csv" },
          );
        },
      };
    })
    .filter((t) => !!z[t.path]);
  if (!options.length) throw Error("未找到可见工作表");
  return options;
}
export function bibliography(s: string, items: Item[], project?: string) {
  const norms = (v?: string) =>
    v
      ?.trim()
      .toLowerCase()
      .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/, "") || "";
  const result: Item[] = [];
  let skipped = 0;
  const blocks = s
    .replaceAll("\r", "")
    .split(/(?=^TY\s+-\s|^@[a-z]+\s*[{(])/gim)
    .filter((t) => /^(TY\s+-|@)/i.test(t.trim()));
  if (blocks.length > 100) throw Error("一次最多导入 100 条题录");
  for (const block of blocks) {
    const fields = new Map<string, string[]>();
    for (const line of block.split("\n")) {
      const m =
        line.match(/^([A-Z0-9]{2})\s+-\s*(.+?)\s*$/) ||
        line.match(/^\s*([a-z]+)\s*=\s*[{"](.+?)[}"]\s*,?\s*$/i);
      if (m) {
        const k = m[1].toLowerCase();
        fields.set(k, [...(fields.get(k) || []), m[2]]);
      }
    }
    const f = (...keys: string[]) =>
      keys.map((k) => fields.get(k)?.join("、")).find(Boolean) || "";
    const title = f("ti", "t1", "title"),
      doi = norms(f("do", "doi")),
      pmid = f("pmid");
    if (
      !title ||
      [...items, ...result].some(
        (i) =>
          i.kind === "reference" &&
          i.projectId === project &&
          ((doi && doi === norms(i.doi)) ||
            (pmid && pmid === i.pmid) ||
            (!doi && !pmid && norms(title) === norms(i.title))),
      )
    ) {
      skipped++;
      continue;
    }
    result.push({
      ...makeItem("reference", title, project),
      doi,
      pmid,
      scope: "unknown",
      body: [
        f("au", "a1", "author"),
        f("jo", "jf", "journal"),
        f("py", "year"),
        f("ab", "abstract"),
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  if (!result.length) throw Error("未找到可导入的新题录，请检查重复条目与格式");
  return { result, skipped };
}
