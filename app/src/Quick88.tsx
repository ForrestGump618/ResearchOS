import { useEffect, useRef, useState } from "react";
import { Plus, ArrowUp, Check, ChevronDown } from "lucide-react";
import { makeItem, dateKey, type Item } from "./model";
import type { Actions } from "./types";
import { owner10 } from "./workspace10";
import { quickTask } from "./studio";
import { Pop } from "./ui";

const destinations = [
  ["idea", "收集箱", "shoujixiang sjx linggan"],
  ["task", "任务", "renwu rw daiban db"],
  ["note", "笔记", "biji bj jilu"],
  ["meeting", "会议", "huiyi hy huibao"],
  ["experiment", "实验", "shiyan sy"],
  ["paper", "稿件", "gaojian gj lunwen"],
  ["method", "方法", "fangfa ff"],
  ["reference", "文献", "wenxian wx"],
];
export function Quick88({ a }: { a: Actions }) {
  const key = "quick10." + a.ws + "." + a.scope10;
  const input = useRef<HTMLTextAreaElement>(null),
    lock = useRef(false);
  const [text, type] = useState(() => localStorage.getItem(key) || ""),
    [busy, wait] = useState(false);
  const [kind, select] = useState(
    () => localStorage.getItem(key + ".kind") || "idea",
  );
  const [at, mark] = useState(0);
  const extra =
    a.projects
      .find((t) => t.id === a.scope10)
      ?.sections10?.filter(
        (s: any) =>
          !s.hidden &&
          !["papers", "files", "experiments", "meetings", "writing"].includes(
            s.key,
          ),
      )
      .map((s: any) => ["folder:" + s.key, s.title, ""]) || [];
  const options: string[][] = [...destinations, ...extra];
  const current = options.findIndex((x) => x[0] === kind);
  const match = text.match(/(?:^|\s)[/／]([a-zA-Z\u4e00-\u9fa5]*)$/);
  const filtered = match
    ? options.filter((v) =>
        v.join(" ").toLowerCase().includes(match[1].toLowerCase()),
      )
    : [];
  function update(v: string) {
    type(v);
    mark(0);
    localStorage.setItem(key, v);
  }
  function choose(v: string) {
    select(v);
    localStorage.setItem(key + ".kind", v);
    if (match) update(text.slice(0, match.index).trimEnd());
    input.current?.focus();
  }
  useEffect(() => {
    const el = input.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(224, el.scrollHeight) + "px";
    }
  }, [text]);
  async function save() {
    const body = text.trim();
    if (lock.current || !body) return;
    const pid = owner10(a.scope10);
    const title = body.split(/\r?\n/)[0].slice(0, 100);
    const target = kind.startsWith("folder:") ? "note" : kind;
    if (current < 0) {
      a.error(Error("请选择保存位置"));
      return;
    }
    const row: Item =
      target === "task"
        ? {
            ...quickTask(title, pid, dateKey(), undefined),
            body: body.slice(title.length).trim(),
          }
        : { ...makeItem(target, title, pid), body };
    if (kind.startsWith("folder:")) row.section10 = kind.slice(7);
    if (target === "meeting" || target === "experiment") row.date = dateKey();
    if (target === "experiment") row.exp10 = true;
    if (target === "paper") {
      row.writingType = "论文";
      row.writingStage = "起草";
    }
    row.tags = [
      ...new Set([
        ...(row.tags || []),
        ...Array.from(body.matchAll(/(?:^|\s)#([^\s#]+)/g), (x) => x[1]),
      ]),
    ];
    lock.current = true;
    wait(true);
    try {
      await a.save([row], "已保存到" + options[current][1]);
      if (localStorage.getItem(key) === text) {
        type("");
        localStorage.removeItem(key);
      }
      select("idea");
      localStorage.removeItem(key + ".kind");
      input.current?.focus();
    } catch (e) {
      a.error(e);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <div className="capture88">
      <textarea
        ref={input}
        autoFocus
        rows={1}
        readOnly={busy}
        aria-label="快速记录"
        placeholder="记下一个想法…  / 选择类型"
        value={text}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (filtered.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            mark(
              (at + (e.key === "ArrowDown" ? 1 : -1) + filtered.length) %
                filtered.length,
            );
            return;
          }
          if (e.key === "Escape" && match) {
            e.preventDefault();
            update(text.slice(0, match.index));
            return;
          }
          if (e.key === "Tab" && text.trim()) {
            e.preventDefault();
            choose(
              filtered[at]?.[0] ||
                options[
                  (current + options.length + (e.shiftKey ? -1 : 1)) %
                    options.length
                ][0],
            );
            return;
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (filtered[at]) choose(filtered[at][0]);
            else void save();
          }
        }}
      />
      <div>
        <Pop
          title="保存位置"
          cls="chip88"
          button={
            <>
              {options[current]?.[1] || "选择分类"}
              <ChevronDown />
            </>
          }
        >
          {(close) => (
            <div className="menu10">
              {options.map(([id, title]) => (
                <button
                  key={id}
                  onClick={() => {
                    close();
                    choose(id);
                  }}
                >
                  {title}
                  {kind === id && <Check />}
                </button>
              ))}
            </div>
          )}
        </Pop>
        <button
          aria-label="保存随手记"
          title="保存随手记"
          className="send88"
          disabled={busy || !text.trim()}
          onClick={() => void save()}
        >
          <ArrowUp />
        </button>
      </div>
      {!!filtered.length && (
        <div className="pick88">
          {filtered.map(([id, label], i) => (
            <button key={id} aria-pressed={at === i} onClick={() => choose(id)}>
              <Plus />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
