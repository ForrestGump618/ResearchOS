import { call } from "../bridge";
import { selection } from "./intake";
import { readSheet } from "../data/engine";
import { workbook } from "../imports";
import { directoryMap, type Portfolio } from "./migration";
export type Directory = {
  token: string;
  name: string;
  skipped: number;
  rows: { path: string; id: string; size: number }[];
};
export const catalog = (d: Directory) =>
  directoryMap(
    d.rows.map((r) => ({
      path: d.name + "/" + r.path,
      file: { name: r.path.split("/").at(-1)!, size: r.size },
    })),
  );
export function sourceTools(d: Directory) {
  const index = new Map(d.rows.map((r) => [r.id, r]));
  const map = catalog(d);
  const resolve = (id: string) => {
    const r = index.get(id);
    if (!r) throw Error("需要目录中的 L 编号");
    return r;
  };
  async function link(id: string,copy=false) {
    const row = resolve(id);
    const result = await call<{
      name: string;
      path: string;
      size: number;
      hash: string;
    }>("directory_file", { id, token: d.token, mode: "link" });
    let files
    if(copy){
      const bytes=await call<{data:string;hash:string}>("directory_file",{id,token:d.token,mode:"read"})
      if(bytes.hash!==result.hash)throw Error("原件已更新，请重新连接目录")
      const added=await call<import("../model").Attachment>("store_file",{name:result.name,data:bytes.data})
      if(added.hash!==result.hash||added.size!==result.size)throw Error("副本与原件不符")
      files=[added]
    }
    return {
      ...(files?{files}:{}),
      sourceLocal: { ...result, checkedAt: new Date().toISOString() },
      sourcePath: row.path,
    };
  }
  async function verify(p: Portfolio) {
    for (const s of p.sections) {
      if (!s.source) continue;
      const source = s.source;
      const item = d.rows.find((r) =>
        source.path.replaceAll("\\", "/").endsWith("/" + r.path),
      );
      if (!item) throw Error("目录中缺少 " + source.name);
      const data = await link(item.id);
      if (data.sourceLocal.hash !== source.hash)
        throw Error("原件版本已变化 · " + source.name);
      s.source = data.sourceLocal;
    }
    return p;
  }
  async function run(name: string, v: Record<string, any>) {
    const page = v.page ?? 1;
    if (!Number.isSafeInteger(page) || page < 1) throw Error("页码从 1 开始");
    if (name === "directory_search") {
      if (!v.query)
        return {
          total: d.rows.length,
          folders: map.sections
            .slice(0, 25)
            .map((x) => ({
              path: x.title,
              summary: x.body.slice(x.title.length + 1, 108),
            })),
          rows: d.rows.length <= 30 ? d.rows : undefined,
          hint: "查询 * 可分页浏览所有文件，或按 .md .csv 等单个后缀分别检索",
        };
      const words = String(v.query)
        .toLowerCase()
        .replace(/\*/g, "")
        .split(/\s+/);
      const results = d.rows.filter((r) =>
        words.every((w) => r.path.toLowerCase().includes(w)),
      );
      return {
        total: results.length,
        rows: results.slice((page - 1) * 30, page * 30),
      };
    }
    const row = resolve(v.id);
    const data = await call<{ data: string; hash: string }>("directory_file", {
      id: v.id,
      token: d.token,
      mode: "read",
    });
    const file = new File(
      [Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0))],
      row.path.split("/").at(-1)!,
    );
    if (name === "directory_read" && !/\.(csv|tsv|xlsx)$/i.test(file.name)) {
      const value = await selection([{ file, path: row.path }]).preview(
        "F1",
        page,
      );
      return { ...value, hash: data.hash };
    }
    const sheets = /\.xlsx$/i.test(file.name)
      ? await workbook(file)
      : undefined;
    if (sheets && !v.sheet)
      return { sheets: sheets.map((s) => s.name), hash: data.hash };
    const selected = sheets
      ? sheets.find((s) => s.name === v.sheet)?.csv()
      : file;
    if (!selected) throw Error("请指定工作表名称");
    const table = readSheet(
      new Uint8Array(await selected.arrayBuffer()),
      selected.name,
    );
    const info = {
      file: v.id,
      sheet: v.sheet,
      hash: data.hash,
      columns: table.headers,
      rows: table.rows.length,
    };
    if (name === "directory_read") return info;
    if (typeof v.sql !== "string") throw Error("请提供汇总查询");
    const output = await call("analyze_table", {
      headers: table.headers,
      rows: table.rows.map((r) => r.cells),
      sql: v.sql,
    });
    return { source: info, output };
  }
  return { run, link, verify };
}
