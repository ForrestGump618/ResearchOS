import type { Item } from "../model";
import { call, readFile } from "../bridge";
import { readSheet } from "./engine";
import { queryInput } from "./queryInput";
export { tables11 } from "./queryInput";

export async function readOriginal11(x:Item,file:{name:string;hash:string},read:(h:string)=>Promise<Uint8Array>){
 const local=x.sourceLocal
 if(!local?.grant||file.hash!==local.hash)return read(file.hash)
 if(x.missing10)throw Error("原件有变化，请重新定位")
 const data=await call<string>("view_link",{token:local.grant,path:local.path,hash:file.hash,mode:"table"})
 return Uint8Array.from(atob(data),s=>s.charCodeAt(0))
}
type QueryOutput = { columns: string[]; rows: unknown[][]; inputRows: number };
export async function replayQuery(
  note: Item,
  scope: Item[],
  read: (hash: string) => Promise<Uint8Array> = readFile,
) {
  const q = note.querySnapshot;
  const { source, file, problem } = queryInput(note, scope);
  if (!file || !source || problem)
    throw Error("请检查这份分析关联的原表和文件版本");
  const sheet = readSheet(await readOriginal11(source,file,read), file.name);
  const result = await call<QueryOutput>("analyze_table", {
    headers: sheet.headers,
    rows: sheet.rows.map((r) => r.cells),
    sql: q.sql,
  });
  const matches = (["inputRows", "columns", "rows"] as const).every(
    (k) => JSON.stringify(q.output[k]) === JSON.stringify(result[k]),
  );
  return {
    matches,
    source: source.title,
    version: note.origin.rev,
    output: result,
  };
}
