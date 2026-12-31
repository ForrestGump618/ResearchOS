import { useEffect, useRef, useState } from "react";
import { Item } from "./model";
import { Actions } from "./types";
import { draftWrite } from "./drafts";
import { mergeDoc, safeLabel } from "./studio";
import { toast } from "sonner";

export function useInline(a: Actions, item: Item) {
  const [x, update] = useState(item),
    [state, mark] = useState(""),
    [epoch, restart] = useState(0);
  const current = useRef(item),
    base = useRef(item),
    pending = useRef<Partial<Item>>({}),
    saving = useRef<Promise<void> | null>(null),
    alive = useRef(true),
    timer = useRef(0),
    api = useRef(a);
  api.current = a;
  function patch(delta: Partial<Item>) {
    const next = { ...current.current, ...delta };
    current.current = next;
    pending.current = { ...pending.current, ...delta };
    update(next);
    mark("未保存");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void flush().catch(() => {});
    }, 800);
  }
  async function store() {
    while (Object.keys(pending.current).length) {
      const diff = pending.current;
      pending.current = {};
      const before = base.current;
      try {
        const notebook=["experiment","meeting"].includes(before.kind)
        const live = api.current.items.find((t) => t.id === before.id) || (notebook&&(!before.rev||!item.rev&&before.rev===1) ? before : undefined);
        if (!live) throw Error("记录已移除");
        const row = mergeDoc(
          before,
          live.rev > before.rev ? live : before,
          diff,
        );
        row.title =
          safeLabel(row.title) ||
          (row.kind === "idea" ? safeLabel(row.body.slice(0, 50)) : "");
        if (notebook&&!row.title) {
          const line=[row.body,row.design10,row.results10].find(t=>t?.trim())
          if (!line&&!row.files?.length&&!before.rev) {
            base.current={...row,rev:0}
            if(alive.current)mark("")
            return
          }
          row.title=safeLabel(line?.trim().split("\n")[0].replace(/^#+\s*/,"").slice(0,56))||before.title||row.files?.[0]?.name||"记录"
        }
        if (!row.title) throw Error("请填写标题");
        if (alive.current) mark("保存中");
        await draftWrite(row);
        await api.current.save([row], "");
        const actual = api.current.verify?.([row])[0] || {
          ...row,
          rev: row.rev + 1,
        };
        base.current = actual;
        current.current = { ...actual, ...pending.current };
        if (alive.current) update(current.current);
        await draftWrite(actual, true).catch(() => {});
        if (alive.current) mark("已保存");
      } catch (e) {
        pending.current = { ...diff, ...pending.current };
        await draftWrite(current.current).catch(() => {});
        if (alive.current) mark("重试保存");
        api.current.error(e);
        throw e;
      }
    }
  }
  async function flush() {
    clearTimeout(timer.current);
    if (!saving.current)
      saving.current = store().finally(() => {
        saving.current = null;
      });
    await saving.current;
    if (Object.keys(pending.current).length) await flush();
    return base.current;
  }
  useEffect(() => {
    if (
      item.rev > base.current.rev &&
      !saving.current &&
      !Object.keys(pending.current).length
    ) {
      if (item.body !== current.current.body) restart((n) => n + 1);
      current.current = base.current = item;
      update(item);
      mark("");
    }
  }, [item.rev]);
  useEffect(() => {
    alive.current = true;
    const saveNow = () => {
      void flush().catch(() => {});
    };
    const beforeClose = (e: BeforeUnloadEvent) => {
      if (saving.current || Object.keys(pending.current).length) {
        saveNow();
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("blur", saveNow);
    window.addEventListener("beforeunload", beforeClose);
    return () => {
      alive.current = false;
      window.removeEventListener("blur", saveNow);
      window.removeEventListener("beforeunload", beforeClose);
      saveNow();
    };
  }, []);
  return {
    x,
    patch,
    state,
    epoch,
    flush,
    restart: () => restart((n) => n + 1),
    after: (fn: (x: Item) => void | Promise<void>) => {
      void flush()
        .then(fn)
        .catch(() => {});
    },
  };
}

export type Editor8 = {
  flush: () => Promise<Item>;
  selection: () => string;
  locate: () => void;
  compose: (text: string, expected?: string) => string;
};
export const editors8 = new Map<string, Editor8>();
