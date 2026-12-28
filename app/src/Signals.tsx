import { useState } from "react";
import { Watch, Hit } from "./agent/pulse";
import { Item, labels } from "./model";
export const category = (h: Hit) =>
  h.type === "preprint" ||
  h.type === "posted-content" ||
  /preprint/i.test(h.type)
    ? "预印本"
    : h.type === "trial"
      ? "注册试验"
      : h.type === "news"
        ? "资讯"
        : h.type === "repository"
          ? "代码库"
          : "题录";
const colours = ["#78948f", "#92a6bd", "#bca180", "#a199b7", "#93a0a2"];
export function Breakdown({
  w,
  choose,
}: {
  w: Watch;
  choose: (key: string) => void;
}) {
  const [filter, set] = useState("");
  const count = w.hits.length;
  const groups = ["题录", "预印本", "注册试验", "资讯", "代码库"]
    .map((name, i) => ({
      name,
      n: w.hits.filter((t) => category(t) === name).length,
      color: colours[i],
    }))
    .filter((t) => t.n);
  return (
    <div className="signals6">
      {count > 0 && (
        <>
          <div className="split6" aria-hidden>
            {groups.map((g) => (
              <i key={g.name} style={{ flex: g.n, backgroundColor: g.color }} />
            ))}
          </div>
          <div className="bar6">
            {[{ name: "全部", n: count, color: "" }, ...groups].map((g) => (
              <button
                key={g.name}
                aria-pressed={
                  filter === g.name || (!filter && g.name === "全部")
                }
                onClick={() => {
                  const v = g.name === "全部" ? "" : g.name;
                  set(v);
                  choose(v);
                }}
              >
                {g.name} <b>{g.n}</b>
              </button>
            ))}
          </div>
        </>
      )}
      {w.feeds.map((name, i) => {
        const stat = w.state?.[i] || "";
        const num = Number(stat.match(/(\d+) 条/)?.[1] || 0),
          delta = stat.match(/新增 (\d+)/)?.[1];
        const err = stat.includes("失败");
        return (
          <div className="meter6" key={name}>
            <span>{name}</span>
            <div>
              <i
                style={{
                  backgroundColor: colours[i],
                  width: Math.min(100, (100 * num) / Math.max(1, count)) + "%",
                }}
              />
            </div>
            <span>
              {err
                ? "未连接"
                : stat.includes("未变化")
                  ? "无更新"
                  : !stat
                    ? "等待"
                    : num + (Number(delta) > 0 ? "　+" + delta : "")}
            </span>
          </div>
        );
      })}
      <details>
        <summary>来源详情</summary>
        <small>{w.state?.join("　") || "等待检索"}</small>
      </details>
    </div>
  );
}
export function Sequence({ rows }: { rows: Item[] }) {
  if (rows.length < 2) return null;
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.kind, (counts.get(row.kind) || 0) + 1);
  return (
    <div className="sequence6">
      {Array.from(counts, ([k, n]) => (
        <span key={k}>
          {labels[k] || "记录"} <b>{n}</b>
        </span>
      ))}
    </div>
  );
}
export function SlotTime({ item }: { item: Item }) {
  const pos = (s: string) => {
    const [h, m] = s.split(":").map(Number);
    return (h * 60 + m) / 14.4;
  };
  const x = item.time ? pos(item.time) : 0;
  const y = item.endTime ? pos(item.endTime) : x + 100 / 24;
  return (
    <div className="slotTime6">
      <time>
        {[item.date, item.time, item.endTime && "– " + item.endTime]
          .filter(Boolean)
          .join(" ")}
      </time>
      {item.time && (
        <div aria-hidden>
          <i
            style={{
              marginLeft: x + "%",
              width: Math.min(100 - x, Math.max(1, y - x)) + "%",
            }}
          />
        </div>
      )}
    </div>
  );
}
