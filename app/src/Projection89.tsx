import { useEffect, useMemo, useState } from "react";
import { ChartNoAxesGantt, ChevronDown, Flag, X, Check } from "lucide-react";
import { type Item, frozen } from "./model";
import { type Actions } from "./types";
import {
  projectForecast,
  type Schedule89,
  validEstimate89,
} from "./forecast89";
import { DateInput } from "./DateInput";
import { Select } from "./Select";

const effort = (v: number) =>
  v < 60 ? v + " 分钟" : (v / 60).toFixed(1).replace(/\.0$/, "") + " 小时";
const when = (s: string) =>
  s.slice(5, 10).replace("-", "/") + " " + s.slice(11);
export function ForecastPanel({
  a,
  projects,
}: {
  a: Actions;
  projects: Item[];
}) {
  const [id, pick] = useState("");
  const project = projects.find((p) => p.id === id) || projects[0];
  if (!project) return null;
  return (
    <Projection
      key={project.id}
      a={a}
      project={project}
      projects={projects}
      pick={pick}
    />
  );
}
function Projection({
  a,
  project,
  projects,
  pick,
}: {
  a: Actions;
  project: Item;
  projects: Item[];
  pick: (id: string) => void;
}) {
  const [open, toggle] = useState(false),
    [draft, edit] = useState<Schedule89>({}),
    [count, more] = useState(16);
  const [working, lock] = useState(false),
    [clock, tick] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => tick(Date.now());
    const id = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const data = useMemo(() => {
    const ids = new Set(
      a.projects.filter((t) => t.archived || t.deleted).map((t) => t.id),
    );
    return a.items.filter((t) => !t.projectId || !ids.has(t.projectId));
  }, [a.items, a.projects]);
  const source = useMemo(() => new Map(data.map((t) => [t.id, t])), [data]);
  const info = useMemo(
    () => projectForecast(project, data, new Date(clock), draft),
    [project, data, draft, clock],
  );
  const risk = useMemo(
    () =>
      open && info.completion
        ? projectForecast(project, data, new Date(clock), draft, 1.2).completion
        : null,
    [open, project, data, clock, draft, info.completion],
  );
  const { daily, deadline, daysOff, completion, pending, variance, lines } =
    info;
  const save = async (t: Item) => {
    if (working) return;
    lock(true);
    try {
      await a.save([t], t.id === project.id ? "已保存工期设置" : "已更新用时");
      if (t.id === project.id) edit({});
      tick(Date.now());
    } catch (e) {
      a.error(e);
    } finally {
      lock(false);
    }
  };
  const outcome = completion
    ? completion.slice(0, 10)
    : pending
      ? pending + " 项待确认"
      : "暂无待办";
  const shift =
    variance == null
      ? ""
      : variance === 0
        ? "按期"
        : variance > 0
          ? "晚 " + variance + " 天"
          : "提前 " + -variance + " 天";
  const change = (next: Schedule89) => edit((prev) => ({ ...prev, ...next }));
  return (
    <section className="forecast89" aria-label="项目工期">
      <button
        className="forecastHead89"
        aria-label="工期预测"
        aria-expanded={open}
        onClick={() => {
          toggle(!open);
          tick(Date.now());
        }}
      >
        <ChartNoAxesGantt />
        <strong>工期预测</strong>
        <span className="caption89" title={project.title}>
          {projects.length > 1
            ? project.title
            : lines.length +
              " 项 · " +
              (pending ? "已知 " : "") +
              effort(info.minutes)}
        </span>
        <span className="eta89" data-warn={!!pending || Number(variance) > 0}>
          {outcome} {shift}
        </span>
        <ChevronDown />
      </button>
      {open && (
        <div className="forecastBody89">
          <div className="row10 rules89">
            {projects.length > 1 && (
              <Select
                aria-label="预测项目"
                value={project.id}
                onChange={(e) => pick(e.target.value)}
              >
                {projects.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            )}
            <Select
              aria-label="每天可用时间"
              value={String(daily)}
              onChange={(e) => change({ daily: Number(e.target.value) })}
            >
              {[60, 120, 180, 240, 300, 360, 420, 480].map((m) => (
                <option key={m} value={m}>
                  每天 {m / 60} 小时
                </option>
              ))}
            </Select>
            <div className="datePair89">
              <span>目标日</span>
              <DateInput
                aria-label="项目目标日"
                type="date"
                value={deadline || ""}
                onChange={(e) => change({ deadline: e.target.value })}
              />
            </div>
            <div className="datePair89">
              <span>休息日</span>
              <DateInput
                key={daysOff.join(",")}
                aria-label="添加休息日"
                type="date"
                value=""
                onChange={(e) => {
                  const s = e.target.value;
                  if (s && !daysOff.includes(s))
                    change({ daysOff: [...daysOff, s].sort() });
                }}
              />
            </div>
            {!!Object.keys(draft).length && (
              <>
                <button onClick={() => edit({})}>还原</button>
                <button
                  className="action10"
                  disabled={working || frozen(project)}
                  onClick={() =>
                    void save({
                      ...project,
                      forecast89: { daily, deadline, daysOff },
                    })
                  }
                >
                  保存设置
                </button>
              </>
            )}
          </div>
          {daysOff.length > 0 && (
            <div className="row10">
              {daysOff.map((d) => (
                <button
                  key={d}
                  className="off89"
                  aria-label={"移除休息日 " + d}
                  onClick={() =>
                    change({ daysOff: daysOff.filter((s) => s !== d) })
                  }
                >
                  {d}
                  <X />
                </button>
              ))}
            </div>
          )}
          <div className="basis89">
            <span>周一至周五 · 9–12 时 / 13–18 时</span>
            {completion && <span>预计完成 {completion}</span>}
            {risk && <span>灵活任务增加 20% 用时 → {risk.slice(0, 10)}</span>}
            {!!info.late && <span data-warn="true">{info.late} 项超期</span>}
          </div>
          {lines.slice(0, count).map((l) => {
            const t = source.get(l.id)!;
            const deps = l.depends.map((x) => source.get(x)?.title).join("、");
            const editable = !l.fixed && !l.waiting && !t.locked8 && !frozen(t);
            return (
              <div className="forecastLine89" key={l.id}>
                <button
                  className="lineLabel89"
                  onClick={() => a.open(t)}
                  title={t.title + (deps ? " · 前置 " + deps : "")}
                >
                  <span>
                    {l.milestone && <Flag />}
                    {l.title}
                  </span>
                  {deps && <small>接续 {deps}</small>}
                </button>
                {editable ? (
                  <form
                    className="effort89"
                    key={t.rev}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const minutes = Number(
                        new FormData(e.currentTarget).get("min"),
                      );
                      if (validEstimate89(minutes) && minutes !== l.minutes)
                        void save({ ...t, minutes88: minutes });
                    }}
                  >
                    <input
                      name="min"
                      type="number"
                      aria-label={"预计分钟 " + t.title}
                      min={1}
                      max={60000}
                      required
                      defaultValue={l.minutes || ""}
                      placeholder="估时"
                    />
                    <span>分</span>
                    <button
                      aria-label={"保存估时 " + t.title}
                      title="保存估时"
                      disabled={working}
                    >
                      <Check />
                    </button>
                  </form>
                ) : (
                  <small>
                    {l.waiting
                      ? "等待交付"
                      : l.fixed
                        ? "已排期"
                        : effort(l.minutes)}
                  </small>
                )}
                <span
                  className="lineDate89"
                  data-warn={!!l.issue || !!l.late}
                  title={l.issue || l.start + " — " + l.finish}
                >
                  {l.issue ||
                    (l.finish &&
                      (l.waiting ? l.finish.slice(0, 10) : when(l.finish)))}
                  {l.late ? " · 晚 " + l.late + " 天" : ""}
                </span>
              </div>
            );
          })}
          {lines.length > count && (
            <button onClick={() => more(count + 20)}>
              再看 {Math.min(lines.length - count, 20)} 项
            </button>
          )}
        </div>
      )}
    </section>
  );
}
