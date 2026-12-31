import { activeEditors } from "./editorPositions110";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pin, RotateCcw, X } from "lucide-react";
import { type Item } from "./model";
import type { Actions } from "./types";
import { Glyph } from "./ui";

type Tab = { id: string; pin?: boolean };
type Position = {
  top?: number;
  at?: number;
  range?: { from: number; to: number; size: number };
};
function read<T>(key: string, initial: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? initial;
  } catch {
    return initial;
  }
}
function rememberPosition(key: string, active?: string) {
  if (!active) return;
  const name = key + "." + active;
  const pos = read<Position>(name, {});
  const page = () =>
    document.querySelector<HTMLElement>(
      ".detail10>.scroll10,.doc8 .docScroll8,.labSurface .scroll",
    );
  const remember = (event: Event) => {
    if (event.target === page()) pos.top = page()?.scrollTop;
  };
  const cursor = () => {
    const sel = getSelection(),
      area = page()?.querySelector(".ProseMirror");
    if (
      !area ||
      !sel?.anchorNode ||
      !sel.focusNode ||
      !area.contains(sel.focusNode) ||
      !area.contains(sel.anchorNode)
    )
      return;
    const editor = activeEditors.get(area);
    if (editor && !editor.isDestroyed) {
      // DOM selectionchange can fire before ProseMirror's deferred selection transaction.
      const range = sel.getRangeAt(0);
      const from = editor.view.posAtDOM(
        range.startContainer,
        range.startOffset,
        1,
      );
      const to = editor.view.posAtDOM(range.endContainer, range.endOffset, -1);
      if (from < 1 || to < from) return;
      pos.range = { from, to, size: editor.state.doc.content.size };
      delete pos.at;
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(area);
    range.setEnd(sel.anchorNode, sel.anchorOffset);
    pos.at = range.toString().length;
  };
  const frame = requestAnimationFrame(() => {
    const host = page();
    if (!host) return;
    if (pos.top) host.scrollTop = pos.top;
    const area = host.querySelector(".ProseMirror");
    if (area && pos.range) {
      const editor = activeEditors.get(area);
      const { from, to, size } = pos.range;
      if (
        editor &&
        !editor.isDestroyed &&
        size === editor.state.doc.content.size &&
        from > 0 &&
        to >= from &&
        to < size &&
        !document.activeElement?.matches(
          "textarea,input,[contenteditable=true]",
        )
      ) {
        editor.commands.setTextSelection({ from, to });
        editor.view.focus();
        if (pos.top != null) host.scrollTop = pos.top;
      }
      return;
    }
    if (
      !area ||
      pos.at == null ||
      !pos.at ||
      document.activeElement?.matches("textarea,input,[contenteditable=true]")
    )
      return;
    const walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    let left = pos.at;
    while (walk.nextNode()) {
      const node = walk.currentNode,
        n = node.textContent?.length || 0;
      if (n >= left) {
        getSelection()?.collapse(node, left);
        if (pos.top) host.scrollTop = pos.top;
        break;
      }
      left -= n;
    }
  });
  document.addEventListener("scroll", remember, true);
  document.addEventListener("selectionchange", cursor);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("scroll", remember, true);
    document.removeEventListener("selectionchange", cursor);
    localStorage.setItem(name, JSON.stringify(pos));
  };
}
export function Tabs88({
  a,
  active,
  close,
}: {
  a: Actions;
  active?: Item;
  close: () => void;
}) {
  const key = "ros.tabs88." + a.ws + "." + (a.scope10 || "all");
  const [tabs, update] = useState(() => read<Tab[]>(key, [])),
    [recent, history] = useState(() => read<Tab[]>(key + ".closed", []));
  const drag = useRef<string>("");
  const lookup = (id: string) =>
    a.items.find(
      (t) =>
        t.id === id &&
        !t.deleted &&
        (!t.projectId ||
          !a.projects.some((p) => p.id === t.projectId && p.archived)),
    );
  const save = (next: Tab[]) => {
    const sorted = next
      .filter((t) => !!lookup(t.id))
      .sort((a, b) => Number(!!b.pin) - Number(!!a.pin));
    if (sorted.length > 14) {
      const i = sorted.findIndex((t) => !t.pin && t.id !== active?.id);
      if (i >= 0) sorted.splice(i, 1);
    }
    update(sorted);
    localStorage.setItem(key, JSON.stringify(sorted));
  };
  const remember = (rows: Tab[]) => {
    history(rows);
    localStorage.setItem(key + ".closed", JSON.stringify(rows));
  };
  const id = active?.rev ? active.id : undefined;
  useLayoutEffect(() => rememberPosition(key, id), [key, id]);
  useEffect(() => {
    if (id && !tabs.some((t) => t.id === id)) {
      save([...tabs, recent.find((t) => t.id === id) || { id }]);
      remember(recent.filter((t) => t.id !== id));
    }
  }, [id, key]);
  const visible = tabs.filter((t) => lookup(t.id));
  function dismiss(tab: Tab) {
    const i = visible.indexOf(tab),
      other = visible[i + 1] || visible[i - 1];
    save(visible.filter((t) => t !== tab));
    remember([tab, ...recent].slice(0, 8));
    if (tab.id === id) {
      if (other) a.open(lookup(other.id)!);
      else close();
    }
  }
  const restore = recent.find((t) => lookup(t.id));
  if (!visible.length && !restore) return null;
  return (
    <nav className="documentTabs88" aria-label="打开的文档">
      {visible.map((t) => {
        const x = lookup(t.id)!;
        return (
          <div
            key={x.id}
            draggable
            aria-current={x.id === id ? "page" : undefined}
            onDragStart={(e) => {
              drag.current = t.id;
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", t.id);
            }}
            onDragOver={(e) => {
              if (drag.current) e.preventDefault();
            }}
            onDragEnd={() => (drag.current = "")}
            onDrop={(e) => {
              e.preventDefault();
              const from = visible.find((v) => v.id === drag.current);
              if (!from || t === from) return;
              const result = visible.filter((v) => v !== from);
              result.splice(visible.indexOf(t), 0, from);
              save(result);
              drag.current = "";
            }}
          >
            <button
              aria-label={(t.pin ? "取消固定 " : "固定 ") + x.title}
              title={t.pin ? "取消固定" : "固定"}
              className="pin88"
              aria-pressed={!!t.pin}
              onClick={() =>
                save(visible.map((v) => (v === t ? { ...v, pin: !v.pin } : v)))
              }
            >
              {t.pin ? <Pin /> : <Glyph kind={x.kind} />}
            </button>
            <button
              title={x.title}
              className="tabText88"
              onClick={() => {
                if (x.id !== id) a.open(x);
              }}
            >
              {x.title}
            </button>
            <button
              aria-label={"关闭 " + x.title}
              title="关闭标签页"
              onClick={() => dismiss(t)}
            >
              <X />
            </button>
          </div>
        );
      })}
      {restore && (
        <button
          title="恢复刚关闭的标签页"
          aria-label="恢复标签页"
          onClick={() => a.open(lookup(restore.id)!)}
        >
          <RotateCcw />
        </button>
      )}
    </nav>
  );
}
