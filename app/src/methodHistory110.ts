import type { Item } from "./model";
export function methodUses(items: Item[], methodId: string) {
  const groups = new Map<number, Map<string, Item>>();
  for (const item of items) {
    if (item.deleted || item.inactive || item.id === methodId) continue;
    for (const ref of [...(item.methodRefs88 || []), item.methodVersion]) {
      if (
        !ref ||
        (ref.id ?? item.methodId) !== methodId ||
        !Number.isInteger(ref.rev)
      )
        continue;
      const rows = groups.get(ref.rev) ?? new Map<string, Item>();
      rows.set(item.id, item);
      groups.set(ref.rev, rows);
    }
  }
  return [...groups]
    .sort(([a], [b]) => b - a)
    .map(([rev, uses]) => ({ rev, uses: [...uses.values()] }));
}
