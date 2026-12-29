import { useState, ReactNode } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  Clock3,
  Copy,
  Ellipsis,
  FlaskConical,
  List,
  MessageCircle,
  Plus,
  ChartGantt,
  ArrowUpRight,
  TimerReset,
  Send,
} from "lucide-react";
import { Actions } from "./types";
import { dateKey, Item, makeItem, refOf } from "./model";
import { Select } from "./Select";
import { Pop } from "./ui";
import { TimeMap } from "./TimeMap";
import { DateInput } from "./DateInput";
import { quickTask } from "./studio";
import { addTags } from "./relations";
import { nextContact } from "./tasks";
import {
  openTasks,
  owner10,
  group10,
  day10,
  dayAfter,
  fallsIn,
  progress10,
  bindings,
} from "./workspace10";
import { Binding10 } from "./Shell10";
export function Follow10({
  x,
  a,
  patch,
}: {
  x: Item;
  a: Actions;
  patch: (p: Partial<Item>) => void;
}) {
  const [reply, type] = useState(""),
    [draft, write] = useState(""),
    [tone, style] = useState("自然");
  const when = x.follow || day10(1),
    next = dateKey(new Date(nextContact({ ...x, follow: when })));
  const log = (text: string, other: Partial<Item> = {}) => {
    patch({
      ...other,
      contacts10: [
        ...(x.contacts10 || []),
        { text, at: new Date().toISOString() },
      ],
    });
    type("");
  };
  return (
    <div className="follow10">
      <div className="row10">
        <Clock3 />
        <b>等待与跟进</b>
        <span>自 {x.waitingSince || x.createdAt.slice(0, 10)}</span>
      </div>
      <div className="row10">
        <input
          value={x.waitingFor || ""}
          placeholder="联系人"
          onChange={(e) => patch({ waitingFor: e.target.value })}
        />
        <input
          value={x.nextStep || ""}
          placeholder="等什么结果"
          onChange={(e) => patch({ nextStep: e.target.value })}
        />
      </div>
      <div className="row10">
        预计交付
        <DateInput
          type="date"
          aria-label="预计交付"
          value={x.dueOn || ""}
          onChange={(e) => patch({ dueOn: e.target.value || undefined })}
        />
      </div>
      <div className="row10">
        下次联系
        <DateInput
          type="date"
          aria-label="下次联系"
          value={next}
          onChange={(e) => patch({ follow: e.target.value || undefined })}
        />
        <DateInput
          type="time"
          aria-label="跟进时间"
          value={x.contactTime || "09:00"}
          onChange={(e) => patch({ contactTime: e.target.value })}
        />
      </div>
      <div className="row10">
        <Select
          aria-label="提醒间隔"
          value={x.cadence10 || 0}
          onChange={(e) =>
            patch({ cadence10: Number(e.target.value), follow: next })
          }
        >
          {[0, 1, 2, 3, 5, 7, 14, 30].map((v) => (
            <option key={v} value={v}>
              {v ? "每 " + v + " 天" : "仅一次"}
            </option>
          ))}
        </Select>
        <button
          aria-pressed={!!x.weekdays10}
          onClick={() => patch({ weekdays10: !x.weekdays10, follow: when })}
        >
          {x.weekdays10 && <Check />}跳过周末
        </button>
        <button
          onClick={() =>
            log("延后一天", {
              follow: dayAfter(
                next < day10(0) ? day10(0) : next,
                1,
                x.weekdays10,
              ),
            })
          }
        >
          <TimerReset />
          延后
        </button>
      </div>
      <textarea
        value={reply}
        placeholder="粘贴对方回复或记录进展"
        onChange={(e) => type(e.target.value)}
      />
      <div className="row10">
        <button
          disabled={!reply.trim()}
          onClick={() =>
            a.agent?.(
              "对方回复如下。请只提取对方承诺的时间和下一次建议提醒日期，给我核对后再安排。\n" +
                reply,
              x,
            )
          }
        >
          提取时间
        </button>
        <button
          disabled={!reply.trim()}
          onClick={() =>
            log(reply, {
              follow: dayAfter(day10(0), x.cadence10 || 1, x.weekdays10),
            })
          }
        >
          记下回复
        </button>
        <button
          onClick={() =>
            log(reply || "已收到结果", {
              status: "done",
              stage8: "已完成",
              follow: undefined,
              received10: new Date().toISOString(),
            })
          }
        >
          <Check />
          收到结果
        </button>
        <button
          onClick={() =>
            write(
              draft
                ? ""
                : (x.waitingFor || "") +
                    "你好，想问一下" +
                    (x.nextStep || x.title) +
                    "现在进展如何？方便时告诉我一下，谢谢！",
            )
          }
        >
          <MessageCircle />
          拟微信
        </button>
      </div>
      {draft && (
        <>
          <textarea value={draft} onChange={(e) => write(e.target.value)} />
          <div className="row10">
            <Select value={tone} onChange={(e) => style(e.target.value)}>
              {["自然", "简短", "委婉", "正式"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
            <button
              onClick={() =>
                a.agent?.(
                  "请把这条跟进消息写得更" +
                    tone +
                    "，只给我可复制的微信草稿，保留原来的日期，不代发。\n" +
                    draft,
                  x,
                )
              }
            >
              助手润色
            </button>
            <button
              onClick={() =>
                void navigator.clipboard.writeText(draft).catch(a.error)
              }
            >
              <Copy />
              复制
            </button>
            <button
              onClick={() =>
                log("已联系 · " + draft, {
                  follow: dayAfter(day10(0), x.cadence10 || 1, x.weekdays10),
                })
              }
            >
              记为已联系
            </button>
          </div>
        </>
      )}
      <Contacts10 x={x} />
    </div>
  );
}
export function Contacts10({ x }: { x: Item }) {
  return x.contacts10?.length ? (
    <details className="history10">
      <summary>沟通记录 · {x.contacts10.length}</summary>
      {x.contacts10.map((v: any, i: number) => (
        <p key={i}>
          {new Date(v.at).toLocaleDateString()}　{v.text}
        </p>
      ))}
    </details>
  ) : null;
}
export function Task10({
  a,
  t,
  board = false,
}: {
  a: Actions;
  t: Item;
  board?: boolean;
}) {
  const project = a.projects.find((x) => x.id === t.projectId),
    exp = a.items.find((x) => x.id === (t.batchId || t.experimentId));
  const date =
    t.follow && t.status === "waiting"
      ? dateKey(new Date(nextContact(t)))
      : t.date || t.dueOn;
  function move(i: number) {
    void a
      .save([progress10(t, i)], ["已恢复待办", "已加入跟进", "已完成"][i])
      .catch(a.error);
  }
  return (
    <div
      className={"task10 " + (t.status === "done" ? "done10" : "")}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-ros-task", t.id);
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      <button
        className="check10"
        aria-label={t.status === "done" ? "恢复待办" : "完成任务"}
        onClick={() => move(t.status === "done" ? 0 : 2)}
      >
        {t.status === "done" && <Check />}
      </button>
      <button className="taskTitle10" onClick={() => a.open(t)}>
        <strong>{t.title}</strong>
        <span>
          {[
            !a.scope10 && project?.title,
            t.waitingFor,
            t.nextStep,
            ...(t.tags || []).map((s: string) => "#" + s),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </button>
      {exp && (
        <button
          title={exp.title}
          className="link10"
          onClick={() => a.open(exp)}
        >
          <FlaskConical />
          {exp.number10}
        </button>
      )}
      {date && (
        <span
          className={date < dateKey() && t.status !== "done" ? "late10" : ""}
        >
          {date === dateKey() ? "今天" : date.slice(5)}{" "}
          {t.status === "waiting" ? t.contactTime : t.time}
        </span>
      )}
      <Pop title="任务操作" cls="icon10" button={<Ellipsis />}>
        {(close) => (
          <div className="menu10">
            {["待办", "等待与跟进", "已完成"].map((s, i) => (
              <button
                key={s}
                onClick={() => {
                  move(i);
                  close();
                }}
              >
                {s}
                {group10(t) === i && <Check />}
              </button>
            ))}
            <button
              onClick={() => {
                a.create("note", {
                  ...bindings(t),
                  artifactOf: t.id,
                  title: t.title + " · 结果",
                });
                close();
              }}
            >
              添加结果
            </button>
            <button
              onClick={() => {
                a.edit(t);
                close();
              }}
            >
              编辑详情
            </button>
          </div>
        )}
      </Pop>
    </div>
  );
}
export function Plan10({
  a,
  rows,
  entry,
  calendar,
}: {
  a: Actions;
  rows: Item[];
  entry: string;
  calendar: ReactNode;
}) {
  const [range, setRange] = useState("今日"),
    [from, start] = useState(dateKey()),
    [to, end] = useState(day10(6)),
    [closed, fold] = useState([2]),
    [q, type] = useState(""),
    [drag, over] = useState(-1);
  const [pending, create] = useState<Item>(() =>
    makeItem("task", "", owner10(a.scope10)),
  );
  const views = ["清单", "看板", "日历", "时间线"];
  const view = entry.includes("看板")
    ? "看板"
    : views.includes(entry)
      ? entry
      : "清单";
  const tasks = openTasks(rows)
    .filter((t) => fallsIn(t, range, from, to))
    .sort((x, y) =>
      ((x.follow || x.date || x.dueOn || "z") + (x.time || "")).localeCompare(
        (y.follow || y.date || y.dueOn || "z") + (y.time || ""),
      ),
    );
  async function add() {
    try {
      const date =
        range === "明日"
          ? day10(1)
          : range === "自定义"
            ? from
            : range === "全部"
              ? undefined
              : dateKey();
      const t = {
        ...quickTask(q, owner10(a.scope10), dateKey(), date),
        experimentId: pending.experimentId,
        batchId: pending.batchId,
      };
      await a.save([t], "已添加任务");
      if (!fallsIn(t, range, from, to)) setRange("全部");
      type("");
    } catch (e) {
      a.error(e);
    }
  }
  return (
    <div
      className={
        "plan10 frame10 " +
        (view === "日历" || view === "时间线" ? "dates10" : "")
      }
    >
      <div className="toolbar10">
        {view === "清单" || view === "看板" ? (
          <Select
            aria-label="日期范围"
            value={range}
            onChange={(e) => setRange(e.target.value)}
          >
            {["全部", "今日", "明日", "近七天", "自定义"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        ) : (
          <h2>{view}</h2>
        )}
        <div className="tabs10">
          {[List, Columns3, CalendarDays, ChartGantt].map((Icon, i) => (
            <button
              key={i}
              title={views[i]}
              className={view === views[i] ? "sel10" : ""}
              onClick={() => a.route10?.("tasks", views[i], a.scope10)}
            >
              <Icon />
              {views[i]}
            </button>
          ))}
        </div>
      </div>
      {view === "日历" ? (
        calendar
      ) : view === "时间线" ? (
        <TimeMap
          a={a}
          rows={rows}
          p={a.projects.find((t) => t.id === a.scope10)}
        />
      ) : (
        <>
          {range === "自定义" && (
            <div className="row10">
              <DateInput
                type="date"
                value={from}
                onChange={(e) => start(e.target.value)}
              />
              至
              <DateInput
                type="date"
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </div>
          )}
          <form
            className="quick10"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <Plus />
            <input
              placeholder="添加任务，例 明天下午 3 点整理记录"
              value={q}
              onChange={(e) => type(e.target.value)}
            />
            {a.items.some(
              (t) => t.exp10 && t.projectId === pending.projectId,
            ) && (
              <Pop
                cls="icon10"
                title="关联实验"
                button={
                  <>
                    <FlaskConical />
                    {
                      a.items.find((t) => t.id === pending.experimentId)
                        ?.number10
                    }
                  </>
                }
              >
                {() => (
                  <div className="menu10">
                    <Binding10 a={a} x={pending} change={create} />
                  </div>
                )}
              </Pop>
            )}
            <button title="添加任务" type="submit" disabled={!q.trim()}>
              <Send />
            </button>
          </form>
          <div
            className={"scroll10 " + (view === "看板" ? "board10" : "list10")}
          >
            {["待办", "等待与跟进", "已完成"].map((s, i) => {
              const items = tasks.filter((t) => group10(t) === i);
              const hide = closed.includes(i) && view === "清单";
              return (
                <section
                  key={s}
                  className={drag === i ? "drop10" : ""}
                  onDragOver={(e) => {
                    if (
                      e.dataTransfer.types.includes("application/x-ros-task")
                    ) {
                      e.preventDefault();
                      over(i);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node))
                      over(-1);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    over(-1);
                    const x = tasks.find(
                      (t) =>
                        t.id ===
                        e.dataTransfer.getData("application/x-ros-task"),
                    );
                    if (x && group10(x) !== i)
                      void a.save([progress10(x, i)]).catch(a.error);
                  }}
                >
                  <div className="row10">
                    <button
                      onClick={() =>
                        fold(
                          hide ? closed.filter((n) => n !== i) : [...closed, i],
                        )
                      }
                    >
                      {view === "清单" &&
                        (hide ? <ChevronRight /> : <ChevronDown />)}
                      <b>{s}</b>
                      <span>{items.length}</span>
                    </button>
                    {i === 1 && (
                      <button
                        title="所有跟进"
                        onClick={() => {
                          setRange("全部");
                          fold(closed.filter((v) => v !== 1));
                        }}
                      >
                        <Clock3 />
                        全部跟进
                      </button>
                    )}
                  </div>
                  {!hide &&
                    items.map((t) => (
                      <Task10 key={t.id} t={t} a={a} board={view === "看板"} />
                    ))}
                  {!hide && !items.length && i < 2 && (
                    <button
                      className="empty10"
                      onClick={() =>
                        a.create("task", {
                          ...progress10(
                            makeItem("task", "", owner10(a.scope10)),
                            i,
                          ),
                          date:
                            range === "明日"
                              ? day10(1)
                              : range === "自定义"
                                ? from
                                : dateKey(),
                        })
                      }
                    >
                      <Plus />
                      添加{s}
                    </button>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
