import { pendingNotices } from "./tasks";
import { useState, useEffect } from "react";
import { Item } from "./model";
import { history } from "./bridge";
type Job = {
  id: string;
  at: string;
  targets: { id: string; old: number }[];
  status: string;
};
const key = (ws: string) => "actions." + ws;
export const jobsFor = (ws: string): Job[] =>
  JSON.parse(localStorage.getItem(key(ws)) || "[]");
export function begin(ws: string, rows: Item[], stable?: string) {
  const job = {
    id: stable || crypto.randomUUID(),
    at: new Date().toLocaleString("zh-CN"),
    targets: rows.map((t) => ({ id: t.id, old: t.rev })),
    status: "提交中",
  };
  localStorage.setItem(
    key(ws),
    JSON.stringify(
      [job, ...jobsFor(ws).filter((j) => j.id !== job.id)].slice(0, 100),
    ),
  );
  return job.id;
}
export function finish(ws: string, id: string, status: string) {
  try {
    localStorage.setItem(
      key(ws),
      JSON.stringify(jobsFor(ws).map((j) => (j.id === id ? { ...j, status } : j))),
    );
  } catch {
    /* the Rust transaction log remains authoritative */
  }
}
export async function undoRows(ws: string, rows: Item[], id?: string) {
  const job = jobsFor(ws).find(
    (j) => j.status === "已保存" && (!id || j.id === id),
  );
  if (!job) throw Error("暂无可撤销的操作");
  const changes = await Promise.all(
    job.targets.map(async (t) => {
      const x = rows.find((i) => i.id === t.id);
      if (!x || x.rev !== t.old + 1)
        throw Error("记录已有新版本，请先查看历史");
      if (!t.old) return { ...x, deleted: true };
      const former = (await history(t.id)).find((v) => v.rev === t.old);
      if (!former) throw Error("找不到对应的历史版本");
      return { ...former, rev: x.rev };
    }),
  );
  return { id: job.id, changes };
}
export function Journal({
  ws,
  items,
  undo,
}: {
  ws: string;
  items: Item[];
  undo: (id: string) => void;
}) {
  const jobs = jobsFor(ws);
  return (
    <div className="scroll recycle">
      {!jobs.length && <p>暂无操作</p>}
      {jobs.map((j) => (
        <div key={j.id} className="cmdRow">
          <small>{j.at}</small>
          <b>
            {j.targets
              .map((t) => items.find((x) => x.id === t.id)?.title || "未找到")
              .join("、")}
          </b>
          <span>{j.status === "提交中" ? "中断 · 请核对历史" : j.status}</span>
          {j.status === "已保存" && (
            <button
              className="btn"
              disabled={j.targets.some(
                (t) => items.find((i) => i.id === t.id)?.rev !== t.old + 1,
              )}
              onClick={() => undo(j.id)}
            >
              撤销
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
export function Alarms({
  ws,
  items,
  open,
}: {
  ws: string;
  items: Item[];
  open: (x: Item) => void;
}) {
  const [now, tick] = useState(Date.now()),
    [seen, mark] = useState<string[]>([]);
  useEffect(() => {
    const it = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(it);
  }, []);
  let match: { t: Item; k: string; text: string } | undefined;
  for (const t of items) {
    const event = pendingNotices(t).find(({ at, text }) => {
      const k = ws + t.id + at + text;
      return (
        now >= at &&
        now - at < 86400000 &&
        !seen.includes(k) &&
        !localStorage.getItem("notified." + k)
      );
    });
    if (event) {
      match = { t, k: ws + t.id + event.at + event.text, text: event.text };
      break;
    }
  }
  if (!match) return null;
  const { t, k, text } = match;
  const clear = () => {
    localStorage.setItem("notified." + k, "1");
    mark([...seen, k]);
  };
  return (
    <div className="alarm row" role="alert" aria-label="到期提醒">
      <button
        title={text + " · " + t.title}
        onClick={() => {
          clear();
          open(t);
        }}
      >
        {text} · {t.title}
      </button>
      <button className="btn" onClick={clear}>
        知道了
      </button>
    </div>
  );
}
