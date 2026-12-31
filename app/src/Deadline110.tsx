import { useState } from "react";
import { CalendarClock, ArrowRight } from "lucide-react";
import { Head, Modal } from "./ui";
import { DateInput } from "./DateInput";
import { dateKey, type Item } from "./model";
import { canChangeDeadline, deadlinePreview } from "./schedule88";
import type { Actions } from "./types";

type Props = { a: Actions; tasks: Item[] };
export function DeadlineButton({ a, tasks }: Props) {
  const [opened, setOpen] = useState(false);
  const available = tasks.filter(canChangeDeadline);
  if (!available.length && !opened) return null;
  return (
    <>
      <button onClick={() => setOpen(true)}>
        <CalendarClock />
        调整截止日
      </button>
      {opened && (
        <DeadlineDialog tasks={available} a={a} close={() => setOpen(false)} />
      )}
    </>
  );
}
function DeadlineDialog({ a, tasks, close }: Props & { close: () => void }) {
  const [date, setDate] = useState(dateKey());
  const [query, search] = useState("");
  const [selected, set] = useState(new Map<string, number>());
  const [busy, lock] = useState(false);
  const title = (x: Item) =>
    a.projects.find((p) => p.id === x.projectId)?.title || "";
  const filtered = tasks.filter((x) =>
    (x.title + " " + title(x))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const checked =
    filtered.length > 0 && filtered.every((x) => selected.has(x.id));
  const chosen = tasks.filter((x) => selected.has(x.id));
  let issue = "",
    changes: Item[] = [];
  try {
    if (
      chosen.length !== selected.size ||
      chosen.some((x) => x.rev !== selected.get(x.id))
    )
      throw Error("任务已更新，请重新选择");
    changes = deadlinePreview(chosen, date);
  } catch (e) {
    issue = (e as Error).message;
  }
  const toggle = (targets: Item[], on: boolean) =>
    set((prev) => {
      const next = new Map(prev);
      for (const x of targets)
        if (on) next.set(x.id, x.rev);
        else next.delete(x.id);
      return next;
    });
  const apply = async () => {
    if (busy || issue || !changes.length) return;
    lock(true);
    try {
      await a.save(
        changes,
        "已调整 " + changes.length + " 项任务的截止日",
        undefined,
        Object.fromEntries(selected),
      );
      close();
    } catch (e) {
      a.error(e);
    } finally {
      lock(false);
    }
  };
  const cancel = () => {
    if (!busy) close();
  };
  return (
    <Modal label="调整截止日" cls="column deadlines110" onClose={cancel}>
      <Head title="调整截止日" onClose={cancel} />
      <div className="deadlineTools110">
        <input
          type="search"
          aria-label="筛选待办"
          placeholder="任务或项目"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <DateInput
          type="date"
          aria-label="新截止日"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="deadlineBar110">
        <label>
          <input
            type="checkbox"
            checked={checked}
            disabled={!filtered.length || busy}
            onChange={() => toggle(filtered, !checked)}
          />
          全选当前结果
        </label>
        {selected.size > 0 && (
          <button disabled={busy} onClick={() => set(new Map())}>
            清空已选 · {selected.size}
          </button>
        )}
      </div>
      <div className="deadlineRows110">
        {filtered.map((x) => (
          <label key={x.id}>
            <input
              type="checkbox"
              aria-label={"调整 " + x.title}
              checked={selected.has(x.id)}
              disabled={busy}
              onChange={(e) => toggle([x], e.target.checked)}
            />
            <span title={x.title}>
              {x.title}
              {!a.scope10 && title(x) && <small>{title(x)}</small>}
            </span>
            <time>{x.dueOn || "未设置"}</time>
            {selected.has(x.id) && date !== x.dueOn && (
              <strong>
                <ArrowRight />
                {date}
              </strong>
            )}
          </label>
        ))}
        {!filtered.length && <p>没有匹配的待办</p>}
      </div>
      {issue && <div role="alert">{issue}</div>}
      <footer>
        <button className="btn" disabled={busy} onClick={cancel}>
          取消
        </button>
        <button
          className="btn primary"
          disabled={busy || !!issue || !changes.length}
          onClick={apply}
        >
          应用{changes.length ? " · " + changes.length : ""}
        </button>
      </footer>
    </Modal>
  );
}
