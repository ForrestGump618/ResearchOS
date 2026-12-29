import type { Attachment, Item } from "../model";

export function tables11(x: Item): Attachment[] {
  const files = x.files || [];
  const link = x.sourceLocal;
  return link?.grant && !files.some((f) => f.hash === link.hash)
    ? [...files, link] : files;
}

/** A historical query can still be read when the original table is unavailable. */
export function queryInput(note: Item, items: Item[]) {
  const q = note.querySnapshot;
  const origin = note.origin;
  const source = items.find((x) => x.id === origin?.id && !x.deleted && x.projectId === note.projectId);
  const file = source && q?.hash ? tables11(source).find(
    (f) => f.hash === q.hash && /\.(csv|tsv)$/i.test(f.name),
  ) : undefined;
  const changedLink = !!(source?.missing10 && source.sourceLocal?.hash === q?.hash);
  const missing = !source || !file || changedLink;
  const problem = !origin?.id || !q?.hash ? "缺少原表标识或文件指纹"
    : !source ? "原表已移除或移出项目"
    : !file ? "原表文件版本缺失"
    : changedLink ? "原表链接已变化"
    : !q.sql || !q.output ? "缺少查询或历史结果"
    : "";
  const warning = problem ? "历史笔记可读，复算条件不足 · " + problem
    : source?.rev !== origin?.rev ? "原表现为 v" + source?.rev + "，文件指纹相同，请复核版本"
    : "";
  // Do not copy a linked-file path, grant token or any of the table cells.
  const input = {
    id: String(origin?.id || ""), title: String(origin?.title || "原表"),
    rev: Number(origin?.rev || 0), hash: String(q?.hash || ""),
    missing, warning,
  };
  return { source, file, input, problem };
}
