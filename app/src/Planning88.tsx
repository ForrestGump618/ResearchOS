import { DeadlineButton } from "./Deadline110";
import { ForecastPanel } from "./Projection89";
import { useState } from "react";
import {
  CalendarDays,
  ChartGantt,
  ChevronDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  Flag,
  Plus,
} from "lucide-react";
import { type Actions } from "./types";
import { type Item, dateKey } from "./model";
import { DateInput } from "./DateInput";
import { Select } from "./Select";
import { Pop } from "./ui";
import {
  drift,
  period,
  previewSchedule,
  estimate,
  movable,
  type Horizon,
} from "./schedule88";

export function TaskViews({ a, current }: { a: Actions; current: string }) {
  const views = [
    ["计划", Flag],
    ["清单", List],
    ["看板", Columns3],
    ["日历", CalendarDays],
    ["时间线", ChartGantt],
  ] as const;
  const Icon = views.find(([v]) => v === current)?.[1] || List;
  return (
    <Pop
      title="切换工作视图"
      cls="view89"
      button={
        <>
          <Icon size={16} />
          <span>{current === "清单" ? "待办" : current}</span>
          <ChevronDown size={13} className="arrow89" aria-hidden="true" />
        </>
      }
    >
      {(close) => (
        <div className="menu10 switchMenu89">
          {views.map(([key, I]) => (
            <button
              key={key}
              aria-pressed={key === current}
              onClick={() => {
                close();
                a.route10?.("tasks", key, a.scope10);
              }}
            >
              <I />
              <span>{key === "清单" ? "待办清单" : key}</span>
              {key === current && <Check size={14} />}
            </button>
          ))}
        </div>
      )}
    </Pop>
  );
}
type Goal = { key: string; text: string; original: string; due: string };
export function Planning({ a, rows }: { a: Actions; rows: Item[] }) {
  const [unit, setUnit] = useState<Horizon>("周"),
    [date, pick] = useState(dateKey());
  const range = period(date, unit),
    key = unit + range.start;
  const projects = a.projects.filter(
    (t) => !t.archived && !t.deleted && (!a.scope10 || t.id === a.scope10),
  );
  const today = dateKey();
  const [plan, show] = useState<
    ReturnType<typeof previewSchedule> & { when: number; stamp: string }
  >();
  const [busy, lock] = useState(false),
    [keep, limit] = useState("保留期限"),
    [excluded, skip] = useState<string[]>([]);
  const [replan, refresh] = useState(false),
    [limitOverride, capacity] = useState<{ key: string; value: number }>();
  const saved = projects.length === 1 ? projects[0] : undefined;
  const preferences = JSON.stringify([saved?.id, saved?.forecast89]);
  const daily =
    limitOverride?.key === preferences
      ? limitOverride.value
      : (saved?.forecast89?.daily ?? 480);
  const all = rows.filter(
    (t) => t.kind === "task" && !t.deleted && !t.inactive,
  );
  const tasks = all.filter((t) => t.status !== "done");
  const inPeriod = (date?: string) =>
    !!date && date >= range.start && date <= range.end;
  const backlog = tasks.filter((t) =>
    !t.date
      ? movable(t) || t.status === "waiting"
      : replan && inPeriod(t.date) && movable(t) && estimate(t) > 0,
  );
  const stamp = JSON.stringify([
    a.ws,
    a.scope10,
    excluded,
    keep,
    key,
    daily,
    replan,
    a.items.map((t) => [t.id, t.rev]),
  ]);
  const preview = () =>
    show({
      ...previewSchedule(
        backlog.filter((t) => !excluded.includes(t.id)),
        a.items,
        new Date(),
        keep === "保留期限",
        daily,
      ),
      stamp,
      when: Date.now(),
    });
  const changes = plan?.changes || [];
  const apply = async () => {
    if (!plan || busy || !changes.length) return;
    if (plan.stamp !== stamp || Date.now() - plan.when > 60000) {
      preview();
      return;
    }
    lock(true);
    try {
      await a.save(
        changes,
        "已安排 " + changes.length + " 项任务",
        undefined,
        Object.fromEntries(
          a.items
            .filter(
              (t) =>
                ["task", "event", "delivery", "meeting", "project"].includes(
                  t.kind,
                ) ||
                tasks.some((x) =>
                  x.plan?.needs?.some((n: { id: string }) => n.id === t.id),
                ),
            )
            .map((t) => [t.id, t.rev]),
        ),
      );
      show(undefined);
      skip([]);
    } catch (e) {
      a.error(e);
    } finally {
      lock(false);
    }
  };
  const summary = all.filter((t) =>
    [t.date, t.dueOn, t.completedAt && dateKey(new Date(t.completedAt))].some(
      (v) => v && v >= range.start && v <= range.end,
    ),
  );
  const overdue = tasks.filter((t) => t.dueOn && t.dueOn < today);
  const reviewRows =
    unit === "日"
      ? summary.filter((t) => t.status !== "done")
      : unit === "月"
        ? summary.filter((t) => t.milestone10)
        : unit === "年"
          ? summary.filter((t) => t.status === "done")
          : summary;
  const resources = summary.flatMap((t) =>
    (t.plan?.resources || [])
      .map((r: { name?: string; category?: string }) => r.name || r.category)
      .filter(Boolean),
  );
  const outputs = rows.filter(
    (t) =>
      !t.deleted &&
      ["run", "paper", "snapshot", "dataset"].includes(t.kind) &&
      inPeriod(dateKey(new Date(t.updatedAt))),
  );
  const setGoal = (project: Item, change: Partial<Goal>) => {
    const goals: Goal[] = project.goals88 || [];
    const old = goals.find((g) => g.key === key);
    const fresh = {
      key,
      text: "",
      due: range.end,
      original: range.end,
      ...old,
      ...change,
    };
    if (!old) fresh.original = fresh.due;
    if (!fresh.text.trim()) return;
    void a
      .save(
        [
          {
            ...project,
            goals88: [...goals.filter((g) => g.key !== key), fresh],
          },
        ],
        "目标已保存",
      )
      .catch(a.error);
  };
  return (
    <div className="scroll10 plan88">
      <div className="row10">
        <button aria-label="上个周期" onClick={() => pick(range.prev)}>
          <ChevronLeft />
        </button>
        <strong>
          {range.start}
          {unit !== "日" && " — " + range.end}
        </strong>
        <button aria-label="下个周期" onClick={() => pick(range.next)}>
          <ChevronRight />
        </button>
        <button onClick={() => pick(today)}>本期</button>
        <Select
          aria-label="计划周期"
          value={unit}
          onChange={(e) => setUnit(e.target.value as Horizon)}
        >
          {["日", "周", "月", "季", "年"].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </Select>
        <DeadlineButton a={a} tasks={tasks} />
      </div>
      <ForecastPanel a={a} projects={projects} />
      <h3>{unit}目标</h3>
      {projects.map((p) => {
        const g: Goal | undefined = p.goals88?.find((v: Goal) => v.key === key);
        return (
          <form
            key={p.id + key + p.rev}
            className="goal88"
            onSubmit={(e) => {
              e.preventDefault();
              setGoal(p, {
                text: String(new FormData(e.currentTarget).get("text")).trim(),
              });
            }}
          >
            <button type="button" onClick={() => a.open(p)}>
              {p.title}
            </button>
            <input
              aria-label={p.title + "目标"}
              name="text"
              defaultValue={g?.text}
              placeholder="本期准备完成什么？"
              required
            />
            {g && (
              <DateInput
                type="date"
                aria-label="目标日期"
                value={g.due}
                onChange={(e) => {
                  if (e.target.value) setGoal(p, { due: e.target.value });
                }}
              />
            )}
            {g && g.original !== g.due && <span>原定 {g.original}</span>}
            <button type="submit" className="action10">
              保存
            </button>
          </form>
        );
      })}
      {!projects.length && (
        <button onClick={() => a.create("project")}>
          <Plus />
          新建项目
        </button>
      )}
      <div className="row10">
        <h3>{unit}复盘</h3>
        <span>
          完成 {summary.filter((t) => t.status === "done").length} /{" "}
          {summary.length}
        </span>
        <span>已逾期 {overdue.length}</span>
        <button
          onClick={() =>
            a.agent?.(
              "请回顾 " +
                range.start +
                " 至 " +
                range.end +
                " 的进展。" +
                {
                  日: "列出今天遗留的待办。",
                  周: "对照本周目标。",
                  月: "按里程碑梳理进度。",
                  季: "检查资源安排和冲突。",
                  年: "按项目归纳成果。",
                }[unit] +
                "请先核对记录，再给出下一步建议。没有记录的原因留空，先不修改任何内容。",
              projects.length === 1 ? projects[0] : undefined,
            )
          }
        >
          请 Milo 回顾
        </button>
      </div>
      {unit === "季" && (
        <p>
          资源 {resources.length} 项　
          {Array.from(new Set(resources)).join("、")}　预计工作量{" "}
          {summary.reduce((sum, t) => sum + estimate(t), 0)} 分钟
        </p>
      )}
      {unit === "年" &&
        outputs.map((t) => (
          <button className="action10" key={t.id} onClick={() => a.open(t)}>
            {t.title}
          </button>
        ))}
      {unit === "月" && <p>里程碑 · {reviewRows.length}</p>}
      {unit === "日" && <p>遗留待办 · {reviewRows.length}</p>}
      {reviewRows.length > 0 && (
        <div className="review88">
          <span>任务</span>
          <span>原定截止</span>
          <span>排期</span>
          <span>进度</span>
        </div>
      )}
      {reviewRows.map((t) => (
        <button className="review88" key={t.id} onClick={() => a.open(t)}>
          <span>{t.title}</span>
          <span>{t.originalDue88 || t.dueOn || "—"}</span>
          <span>{t.through || t.date || "待安排"}</span>
          <small>
            {t.status === "done" && !t.completedAt
              ? "已完成"
              : drift(
                  t.originalDue88 || t.dueOn,
                  t.through || t.date,
                  today,
                  t.completedAt && dateKey(new Date(t.completedAt)),
                )}
          </small>
        </button>
      ))}
      <div className="row10 arrange89">
        <h3>
          {replan ? "调整安排" : "待安排"} · {backlog.length}
        </h3>
        <Select
          aria-label="排期范围"
          value={replan ? "重新安排" : "仅未排期"}
          onChange={(e) => {
            refresh(e.target.value === "重新安排");
            show(undefined);
            skip([]);
          }}
        >
          <option>仅未排期</option>
          <option value="重新安排">含本期灵活任务</option>
        </Select>
        <Select
          aria-label="每日安排上限"
          value={String(daily)}
          onChange={(e) => {
            capacity({ key: preferences, value: Number(e.target.value) });
            show(undefined);
          }}
        >
          {[60, 120, 180, 240, 300, 360, 420, 480].map((n) => (
            <option key={n} value={String(n)}>
              每天最多 {n / 60} 小时
            </option>
          ))}
        </Select>
        <Select
          aria-label="排期策略"
          value={keep}
          onChange={(e) => {
            limit(e.target.value);
            show(undefined);
          }}
        >
          {["保留期限", "允许顺延"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <button
          className="action10"
          disabled={!backlog.length}
          onClick={preview}
        >
          预览排期
        </button>
        <button onClick={() => a.route10?.("tasks", "日历", a.scope10)}>
          查看日历
        </button>
      </div>
      {backlog.map((x) => (
        <div className="row10 unslot88" key={x.id}>
          <input
            type="checkbox"
            aria-label={"纳入 " + x.title}
            checked={!excluded.includes(x.id)}
            onChange={() => {
              skip(
                excluded.includes(x.id)
                  ? excluded.filter((k) => k !== x.id)
                  : [...excluded, x.id],
              );
              show(undefined);
            }}
          />
          <button className="grow" onClick={() => a.open(x)}>
            {x.title}
          </button>
          {x.date && (
            <span>
              {x.date} {x.time}
            </span>
          )}
          <span>{estimate(x) ? estimate(x) + " 分钟" : "用时未填"}</span>
          <span>{x.dueOn ? "截止 " + x.dueOn : ""}</span>
        </div>
      ))}
      {plan && plan.stamp === stamp && (
        <section aria-label="排期预览">
          {plan.blocked && (
            <p role="alert">有原任务未能排入，请调整范围或每日上限。</p>
          )}
          <p>
            工作日 09:00–12:00、13:00–18:00 · 未来七天已占用 {plan.occupied}{" "}
            分钟
          </p>
          {plan.proposals.map(({ task, day, start, end, reason }) => (
            <div className="row10" key={task.id}>
              <strong>{task.title}</strong>
              {task.milestone10 && <span>里程碑</span>}
              {task.plan?.needs?.length > 0 && (
                <span>
                  前置 ·{" "}
                  {task.plan.needs
                    .map(
                      (n: { id: string }) =>
                        a.items.find((t) => t.id === n.id)?.title,
                    )
                    .filter(Boolean)
                    .join("、")}
                </span>
              )}
              <span>{reason || day + " " + start + "–" + end}</span>
              {day && <span>{drift(task.dueOn, day, today)}</span>}
            </div>
          ))}
          <div className="row10">
            <button onClick={() => show(undefined)}>取消</button>
            <button
              className="action10"
              disabled={busy || !changes.length}
              onClick={() => void apply()}
            >
              {plan.stamp !== stamp
                ? "更新预览"
                : "应用排期 · " + changes.length}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
