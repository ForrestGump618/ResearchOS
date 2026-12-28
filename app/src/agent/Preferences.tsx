import { useState, useEffect } from "react";
import { Select } from "../Select";
import { DateInput } from "../DateInput";
import { dateKey, Item } from "../model";
import { Bell, Trash2 } from "lucide-react";
import { Connections, sections } from "./Connections";
import {
  Trigger,
  due,
  pending,
  persist,
  tick,
  next,
  first,
  stamp as fire,
} from "./scheduler";
const read = <T,>(key: string): T[] => {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
};
export function Due({
  ws,
  items,
  manage,
}: {
  ws: string;
  items: Item[];
  manage: () => void;
}) {
  const [version, update] = useState(0);
  useEffect(() => {
    const on = () => update((i) => i + 1);
    window.addEventListener("research-schedule", on);
    return () => window.removeEventListener("research-schedule", on);
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    const loop = () => {
      if (!ctrl.signal.aborted)
        void tick(ws, items, ctrl.signal).catch((e) => {
          if (!ctrl.signal.aborted) console.warn("自动化未保存");
        });
    };
    const timer = setTimeout(loop, 250);
    const id = setInterval(() => {
      loop();
      update((t) => t + 1);
    }, 30000);
    return () => {
      ctrl.abort();
      clearInterval(id);
      clearTimeout(timer);
    };
  }, [ws, items, version]);
  const num = first(ws).filter((j) => pending(j) || due(j, items)).length;
  return num ? (
    <button
      className="btn"
      title="自动化待核对"
      aria-label="自动化待核对"
      onClick={manage}
    >
      <Bell size={14} />
      {num}
    </button>
  ) : null;
}
export function Preferences({
  ws,
  items,
  launch,
}: {
  ws: string;
  items: Item[];
  launch: (q: string, project?: string) => void;
}) {
  const [message, say] = useState(""),
    [jobs, show] = useState(() => first(ws));
  useEffect(() => {
    const refresh = () => show(first(ws));
    window.addEventListener("research-schedule", refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      window.removeEventListener("research-schedule", refresh);
      clearInterval(timer);
    };
  }, [ws]);
  const [section, setSection] = useState(() =>
    jobs.some((t) => pending(t) || due(t, items)) ? sections[4] : "",
  );
  const [j, adjust] = useState<Trigger>({
    id: "",
    when: "每天",
    at: "09:00",
    last: "",
    enabled: true,
    query: "列出待办",
    scope: "",
    left: 30,
  });
  const schedule = (arr: Trigger[]) => {
    try {
      persist(ws, arr);
      show(arr);
    } catch {
      say("存储空间不足，请精简规则");
    }
  };
  const group = items.filter((x) => x.kind === "project");
  return (
    <div className="scroll pref3">
      {section !== sections[4] ? (
        <Connections ws={ws} items={items} section={section} set={setSection} />
      ) : (
        <>
          <button className="leafBack" onClick={() => setSection("")}>
            ← 本机自动化
          </button>
          {message && <small role="status">{message}</small>}
          <p>本地预检 · 写入前确认</p>
          {jobs.map((t) => {
            const project = group.find((p) => p.id === t.scope);
            const review = () => {
              if (t.outcome?.calls && pending(t)) {
                if (
                  Object.entries(t.outcome.expected || {}).some(
                    ([id, rev]) =>
                      !items.some((x) => x.id === id && x.rev === rev),
                  )
                ) {
                  say("源版本变化，请忽略本次并重新规划");
                  return;
                }
                const k = "desk.3." + ws + "." + (t.scope || "all");
                const plans = read<any>(k);
                if (plans.length >= 10) {
                  say("请先整理暂停计划");
                  return;
                }
                localStorage.setItem(
                  k,
                  JSON.stringify([
                    {
                      id: crypto.randomUUID(),
                      at: Date.now(),
                      calls: t.outcome.calls,
                      expected: t.outcome.expected,
                    },
                    ...plans,
                  ]),
                );
              }
              schedule(
                jobs.map((i) =>
                  i !== t
                    ? i
                    : pending(i)
                      ? { ...i, outcome: { ...i.outcome!, seen: true } }
                      : { ...i, left: i.left - 1, last: fire(i, items) },
                ),
              );
              launch(
                t.outcome?.calls && pending(t)
                  ? "@pending-automation"
                  : t.query,
                t.scope,
              );
            };
            return (
              <article className="ruleCard" key={t.id}>
                <div className="row">
                  <b className="grow">{t.query}</b>
                  {((!t.auto && due(t, items)) ||
                    (pending(t) && t.outcome?.state !== "完成")) && (
                    <button
                      disabled={!!t.scope && !project}
                      className="btn primary"
                      onClick={review}
                    >
                      核对
                    </button>
                  )}
                  {pending(t) && (
                    <button
                      className="btn"
                      onClick={() =>
                        schedule(
                          jobs.map((i) =>
                            i === t
                              ? { ...i, outcome: { ...i.outcome!, seen: true } }
                              : i,
                          ),
                        )
                      }
                    >
                      {t.outcome?.state === "完成" ? "已阅" : "忽略本次"}
                    </button>
                  )}
                  <button
                    className="btn"
                    onClick={() =>
                      schedule(
                        jobs.map((i) =>
                          i === t ? { ...i, enabled: !t.enabled } : i,
                        ),
                      )
                    }
                  >
                    {t.enabled ? "暂停" : "启用"}
                  </button>
                  <button
                    aria-label="删除规则"
                    onClick={() => schedule(jobs.filter((i) => i !== t))}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <small>
                  {t.scope ? project?.title || "项目不可用" : "工作区"} ·{" "}
                  {t.when} {t.when === "每天" && t.at} ·{" "}
                  {t.auto ? "自动预检" : "提醒"} · {next(t, items)} · 剩{" "}
                  {t.left} 次
                </small>
                {t.outcome && (
                  <details open={pending(t)}>
                    <summary>
                      {t.outcome.state} · {t.outcome.at}
                    </summary>
                    <pre>{t.outcome.summary}</pre>
                  </details>
                )}
              </article>
            );
          })}
          <h3>添加触发条件</h3>
          <div
            className={"triggerFields" + (j.when === "每天" ? " daily" : "")}
          >
            <Select
              aria-label="触发条件"
              value={j.when}
              onChange={(e) => adjust({ ...j, when: e.target.value })}
            >
              {[
                "每天",
                "附件清单变化",
                "任务状态变化",
                "新增讨论",
                "新增随手记",
                "任务截止",
                "新增文件",
                "日程变化",
                "送测到件",
                "分析完成",
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
            {j.when === "每天" && (
              <DateInput
                type="time"
                value={j.at}
                onChange={(e) => adjust({ ...j, at: e.target.value })}
              />
            )}
            <Select
              aria-label="自动化范围"
              value={j.scope}
              onChange={(e) => adjust({ ...j, scope: e.target.value })}
            >
              <option value="">工作区</option>
              {group.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </div>
          <label className="row">
            <input
              type="checkbox"
              checked={!!j.auto}
              onChange={(e) => adjust({ ...j, auto: e.target.checked })}
            />
            自动预检
          </label>
          <div className="bar6">
            <small>常用指令</small>
            {["项目简报", "查看排期", "列出待办", "逾期任务"].map((t) => (
              <button
                key={t}
                onClick={() =>
                  adjust({
                    ...j,
                    query:
                      t === "项目简报" ? "列出待办；查看排期；今天的冲突" : t,
                  })
                }
              >
                {t}
              </button>
            ))}
          </div>
          <div className="row">
            <input
              className="grow"
              aria-label="自动化指令"
              maxLength={500}
              value={j.query}
              onChange={(e) => adjust({ ...j, query: e.target.value })}
            />
            <button
              className="btn"
              disabled={
                !j.query.trim() ||
                jobs.length >= 15 ||
                (j.when === "每天" && !j.at)
              }
              onClick={() =>
                schedule([
                  ...jobs,
                  {
                    ...j,
                    id: crypto.randomUUID(),
                    last: j.when === "每天" ? "" : fire(j, items),
                  },
                ])
              }
            >
              添加规则
            </button>
          </div>
          <small>
            每条最多 30
            次。应用关闭时暂停，重新打开按当前状态核对。结果仅保存在此设备。
          </small>
        </>
      )}
    </div>
  );
}
