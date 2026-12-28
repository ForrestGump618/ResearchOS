import type { Item } from "../model";
import { call, readFile } from "../bridge";
import { readSheet } from "./engine";

type QueryOutput = { columns: string[]; rows: unknown[][]; inputRows: number };
export async function replayQuery(
  note: Item,
  scope: Item[],
  read: (hash: string) => Promise<Uint8Array> = readFile,
) {
  const q = note.querySnapshot;
  const source = scope.find(
    (t) =>
      t.id === note.origin?.id && !t.deleted && t.projectId === note.projectId,
  );
  const file = source?.files?.find(
    (t) => t.hash === q?.hash && /\.(csv|tsv)$/i.test(t.name),
  );
  if (!file || !source || !q?.sql || !q.output)
    throw Error("请检查这份分析关联的原表和文件版本");
  const sheet = readSheet(await read(file.hash), file.name);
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
