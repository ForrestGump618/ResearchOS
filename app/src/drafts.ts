import { call } from "./bridge";
import type { Item } from "./model";
// Serialize delayed edits and explicit discards. Pending work for one ID never follows a workspace switch.
let tail = Promise.resolve();
export async function draftWrite(item: Item, discard = false) {
  const task = tail.then(() =>
    call<void>("draft", { id: item.id, item: discard ? null : item }),
  );
  tail = task.catch(() => {});
  return task;
}
export const draftIdle = () => tail;
export const getDrafts = () => call<Item[]>("drafts");
