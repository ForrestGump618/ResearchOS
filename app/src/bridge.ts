import { invoke } from "@tauri-apps/api/core";
import type { Item, Attachment } from "./model";

export type Snapshot = {
  root: string;
  items: Item[];
  workspaceId: string;
  avatar?: string;
  warning?: string;
};
let current = "";
export function connect(s: Snapshot) {
  current = s.workspaceId;
  return s;
}
export async function load() {
  return connect(await invoke<Snapshot>("workspace"));
}
export function call<T>(cmd: string, args: Record<string, unknown> = {}) {
  return invoke<T>(cmd, { ...args, workspaceId: current });
}
export function commit(
  items: Item[],
  key: string = crypto.randomUUID(),
  expected?: Record<string, number>,
) {
  return call<Snapshot>("commit", { items, key, expected });
}
export const history = (id: string) => call<Item[]>("history", { id });
export const switchSpace = (mode: string) =>
  invoke<Snapshot | null>("switch_workspace", { mode });
export function saveAvatar(data: string | null) {
  return invoke<string | null>("save_avatar", { data });
}
export async function storeFile(file: File): Promise<Attachment> {
  if (file.size > 64 * 1024 ** 2) throw Error("单个附件最大 64 MiB");
  const workspaceId = current;
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(Error("文件读取失败"));
    r.readAsDataURL(file);
  });
  if (current !== workspaceId) throw Error("工作区已切换");
  return call<Attachment>("store_file", { name: file.name, data });
}
export async function readFile(hash: string) {
  const data = await call<string>("read_file", { hash });
  return Uint8Array.from(atob(data), (s) => s.charCodeAt(0));
}
export function exportFile({ name, hash }: Attachment, source: Item) {
  return call<string | null>("export_file", {
    name,
    hash,
    sourceId: source.id,
    sourceRev: source.rev,
  });
}
export function exportText(name: string, text: string, source: Item) {
  return call<string | null>("export_text", {
    name,
    text,
    sourceId: source.id,
    sourceRev: source.rev,
  });
}
