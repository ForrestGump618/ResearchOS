import { SlotTime } from "./Signals";
import { useState, useRef, useLayoutEffect } from "react";
import { animate } from "motion/mini";
import {
  Tag,
  Link2,
  FileCheck2,
  CalendarPlus,
  Plus,
  X,
  Copy,
  FolderOpen,
} from "lucide-react";
import { Item, labels, dateKey, makeItem, refOf } from "./model";
import { addTags, connectRecord } from "./relations";
import { Select } from "./Select";
import { call } from "./bridge";
import { remember, read6, key6, Memo } from "./agent/pulse";
export function Tags({ x }: { x: Item }) {
  return x.tags?.length ? (
    <span className="tags6">
      {x.tags.map((t: string) => (
        <span key={t}>#{t}</span>
      ))}
    </span>
  ) : null;
}
export function useReveal(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (
      !active ||
      !el ||
      
      document.documentElement.dataset.still === "true" ||
      document.documentElement.dataset.keys === "true"
    )
      return;
    const run = animate(
      el,
      {
        opacity: [0.25, 1],
        transform: ["translateY(-4px)", "translateY(0px)"],
      },
      { duration: 0.17, ease: [0.2, 0.75, 0.25, 1] },
    );
    return () => run.cancel();
  }, [active]);
  return ref;
}
type Props = {
  ws?: string;
  x: Item;
  patch: (o: Partial<Item>) => void;
  items: Item[];
  navigate: (t: Item, edit?: boolean) => void;
  fail: (s: string) => void;
};
export function Relations({ ws, x, patch, items, navigate, fail }: Props) {
  const [open, set] = useState(!!x.tagDraft),
    [link, toggle] = useState(false),
    [busy, wait] = useState(false),
    [notice, say] = useState("");
  const tagRef = useReveal(open),
    ref = useReveal(link);
  const same = items.filter(
    (t) => t.projectId === x.projectId && t.id !== x.id && !t.deleted,
  );
  const file = x.kind === "sourcefile",
    event = x.kind === "event",
    meeting = x.kind === "meeting",
    task = x.kind === "task";
  const tags: string[] = x.tags || [],
    refs: ReturnType<typeof refOf>[] = x.sourceRefs || [];
  const available = same.filter(
    (t) =>
      !refs.some((v) => v.id === t.id) &&
      [
        "task",
        "meeting",
        "reference",
        "dataset",
        "sourcefile",
        "method",
        "analysis",
        "run",
        "note",
        "idea",
      ].includes(t.kind),
  );
  const options = [...new Set(items.flatMap((t) => t.tags || []) as string[])]
    .filter(
      (t) =>
        !tags.includes(t) &&
        t.toLowerCase().includes((x.tagDraft || "").toLowerCase()),
    )
    .slice(0, 8);
  function tag(value: string) {
    try {
      patch({ tags: addTags(tags, value), tagDraft: undefined });
    } catch (e) {
      fail(String(e));
    }
  }
  function create(kind: string) {
    const next = makeItem(kind, kind === "event" ? x.title : "", x.projectId);
    next.origin = refOf(x);
    if (meeting) next.discussionId = x.id;
    if (kind === "event") {
      next.date = x.date || dateKey();
      if (task) {
        next.parentId = x.id;
        next.discussionId = x.discussionId;
      }
    }
    if (kind === "sourcefile") next.sourceRefs = [refOf(x)];
    navigate(next, true);
  }
  async function pick(verify = false) {
    wait(true);
    say("");
    try {
      const data = await call<any>("locate_source", {});
      if (!data) return;
      if (verify) {
        say(
          data.hash === x.sourceLocal?.hash
            ? "内容一致 · SHA-256 相同"
            : "文件内容不一致，原关联已保留",
        );
        return;
      }
      patch({
        sourceLocal: { ...data, checkedAt: new Date().toISOString() },
        title: x.title || data.name,
      });
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="relations6">
      <div className="bar6">
        {tags.map((t) => (
          <button
            key={t}
            className="chip6"
            aria-label={"移除标签 " + t}
            onClick={() => patch({ tags: tags.filter((v) => v !== t) })}
          >
            #{t}
            <X />
          </button>
        ))}
        <button aria-expanded={open} onClick={() => set(!open)}>
          <Tag />
          标签
        </button>
        <button aria-expanded={link} onClick={() => toggle(!link)}>
          <Link2 />
          关联{refs.length ? " · " + refs.length : ""}
        </button>
        {!!x.rev && (
          <button
            onClick={() => {
              try {
                if (
                  !read6<Memo>(key6(ws, "memory")).some(
                    (m) => m.target === x.id,
                  )
                )
                  remember(ws, {
                    text: x.title,
                    project: x.projectId,
                    target: x.id,
                    rev: x.rev,
                  });
                say("已关注 · 有更新时在记忆面板提示");
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            关注更新
          </button>
        )}
        {!!x.rev && (meeting || task) && (
          <button onClick={() => create("event")}>
            <CalendarPlus />
            安排日程
          </button>
        )}
        {!!x.rev && (meeting || x.kind === "idea") && (
          <button onClick={() => create("task")}>
            <Plus />
            跟进任务
          </button>
        )}
        {!!x.rev &&
          ["task", "dataset", "method", "meeting"].includes(x.kind) && (
            <button onClick={() => create("sourcefile")}>
              <Plus />
              关联文件
            </button>
          )}
      </div>
      {!file && notice && <small>{notice}</small>}
      {task &&
        same
          .filter((t) => t.kind === "event" && t.parentId === x.id)
          .sort((a, b) =>
            [a.date, a.time].join().localeCompare([b.date, b.time].join()),
          )
          .map((t) => (
            <button key={t.id} className="slot6" onClick={() => navigate(t)}>
              <CalendarPlus size={15} />
              <span>{t.title}</span>
              <SlotTime item={t} />
              <small>{t.status === "done" ? "已完成" : "查看日程"}</small>
            </button>
          ))}
      {open && (
        <div className="box6" ref={tagRef}>
          <div className="bar6">
            <input
              autoFocus
              className="grow"
              aria-label="自定义标签"
              placeholder="输入标签，按回车添加"
              value={x.tagDraft || ""}
              onChange={(e) => patch({ tagDraft: e.target.value })}
              onKeyDown={(e) => {
                if (!e.nativeEvent.isComposing && e.key === "Enter") {
                  e.preventDefault();
                  tag(x.tagDraft || "");
                }
              }}
            />
            <button onClick={() => tag(x.tagDraft || "")}>添加标签</button>
          </div>
          {options.length > 0 && (
            <div className="bar6">
              {options.map((t) => (
                <button key={t} onClick={() => tag(t)}>
                  #{t}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {(link || file || event || x.discussionId) && (
        <div ref={ref} className="box6">
          {event && (
            <label>
              所属任务
              <Select
                aria-label="所属任务"
                value={x.parentId || ""}
                onChange={(e) =>
                  patch({ parentId: e.target.value || undefined })
                }
              >
                <option value="">
                  {x.rev ? "历史独立日程" : "保存时新建同名任务"}
                </option>
                {same
                  .filter((t) => t.kind === "task" && !t.inactive)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </Select>
            </label>
          )}
          {(task || event) && (
            <label>
              关联讨论
              <Select
                aria-label="关联讨论"
                value={x.discussionId || ""}
                onChange={(e) =>
                  patch({ discussionId: e.target.value || undefined })
                }
              >
                <option value="">暂不关联</option>
                {same
                  .filter((t) => t.kind === "meeting")
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </Select>
            </label>
          )}
          {file && (
            <>
              <div className="bar6">
                <button disabled={busy} onClick={() => pick()}>
                  <FolderOpen />
                  {busy ? "正在计算指纹…" : "选择本地原件"}
                </button>
                {x.sourceLocal && (
                  <>
                    <button
                      onClick={() =>
                        navigator.clipboard.writeText(x.sourceLocal.path).then(
                          () => say("路径已复制"),
                          () => say("展开文件详情后可复制路径"),
                        )
                      }
                    >
                      复制路径
                    </button>
                    <button disabled={busy} onClick={() => pick(true)}>
                      <FileCheck2 />
                      重选核验
                    </button>
                    <button onClick={() => patch({ sourceLocal: undefined })}>
                      解除本地关联
                    </button>
                  </>
                )}
              </div>
              {x.sourceLocal && (
                <details>
                  <summary>
                    {x.sourceLocal.name} · {x.sourceLocal.size} B
                  </summary>
                  <small>
                    {x.sourceLocal.path}
                    <br />
                    SHA-256　{x.sourceLocal.hash}
                    <br />
                    {new Date(x.sourceLocal.checkedAt).toLocaleString()}
                  </small>
                </details>
              )}
              <div className="bar6">
                <input
                  className="grow"
                  aria-label="在线文件地址"
                  placeholder="或粘贴在线文件链接 https://…"
                  value={x.sourceUrl || ""}
                  onChange={(e) => patch({ sourceUrl: e.target.value })}
                />
                {x.sourceUrl && (
                  <button
                    onClick={() =>
                      navigator.clipboard.writeText(x.sourceUrl).then(
                        () => say("链接已复制"),
                        () => say("请选中链接后复制"),
                      )
                    }
                  >
                    <Copy />
                    复制链接
                  </button>
                )}
              </div>
              <input
                aria-label="来源与版本"
                placeholder="来源、批次或版本说明"
                value={x.sourceLabel || ""}
                onChange={(e) => patch({ sourceLabel: e.target.value })}
              />
              <small>{notice || "保留原件位置 · 链接请去掉密钥"}</small>
            </>
          )}
          {(link || file) && (
            <>
              <Select
                aria-label="关联已有记录"
                value=""
                onChange={(e) => {
                  const t = same.find((v) => v.id === e.target.value);
                  if (t) patch(connectRecord(x, t));
                }}
              >
                <option value="">选择同项目任务、数据集或其他资料</option>
                {available.map((t) => (
                  <option key={t.id} value={t.id}>
                    {labels[t.kind]} · {t.title}
                  </option>
                ))}
              </Select>
              {refs.map((r) => {
                const t = same.find((t) => t.id === r.id);
                return (
                  <div key={r.id} className="bar6">
                    <button disabled={!t} onClick={() => t && navigate(t)}>
                      {r.title} · v{r.rev}
                      {!t
                        ? " · 来源已移走"
                        : t.rev !== r.rev
                          ? " · 已有新版"
                          : ""}
                    </button>
                    <button
                      aria-label={"解除关联 " + r.title}
                      onClick={() =>
                        patch({ sourceRefs: refs.filter((v) => v.id !== r.id) })
                      }
                    >
                      <X />
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
