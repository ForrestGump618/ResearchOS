import { createPortal } from "react-dom";
import { useRef, useState } from "react";
import {
  AtSign,
  PanelRight,
  X,
  ListChecks,
  ListTree,
  Paperclip,
  Hash,
  FileText,
  Plus,
  Table2,
  Link2,
} from "lucide-react";
import { defaultCodes, type CodeKind, attached10, isData } from "./workspace10";
import type { Actions } from "./types";
import { refOf, type Item, labels } from "./model";
import { Pop } from "./ui";
import { storeFile, exportFile } from "./bridge";
import { restricted } from "./evidence/record";
import { Thumb8 } from "./Doc8";
import RichBody from "./RichBody";

export function NumberOptions({ a }: { a: Actions }) {
  const p = a.projects.find((t) => t.id === a.scope10);
  if (!p) return null;
  return (
    <Pop cls="icon10" button={<Hash />} title="编号设置">
      {(close) => (
        <form
          className="codeForm88"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const numberRules = Object.fromEntries(
              Object.entries(defaultCodes).map(([k, v]) => [
                k,
                String(fields.get(k) || "").trim() || v,
              ]),
            );
            void a
              .save(
                [
                  {
                    ...p,
                    numberRules: {
                      ...numberRules,
                      byParent: fields.has("byParent"),
                    },
                  },
                ],
                "编号设置已保存",
              )
              .then(close)
              .catch(a.error);
          }}
        >
          <strong>新记录的编号前缀</strong>
          {(Object.keys(defaultCodes) as CodeKind[]).map((k, i) => (
            <label key={k}>
              {["实验", "方法", "模板", "批次"][i]}
              <input
                name={k}
                maxLength={12}
                placeholder={defaultCodes[k]}
                pattern="[^0-9]*"
                title="前缀请使用文字或短横线"
                defaultValue={p.numberRules?.[k] || defaultCodes[k]}
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              name="byParent"
              defaultChecked={p.numberRules?.byParent}
            />
            批次沿用实验号
          </label>
          <button type="submit" className="btn primary">
            保存
          </button>
        </form>
      )}
    </Pop>
  );
}

type Props = {
  x: Item;
  a: Actions;
  patch: (p: Partial<Item>) => void;
  flush: () => Promise<Item>;
};
const emptyMeeting = "## 议题\n\n## 讨论记录\n\n## 决定\n\n## 待办\n\n";
const emptyStudy = "## 目的\n\n## 过程\n\n## 观察\n\n";
export function Notebook({ x, a, patch, flush }: Props) {
  const meeting = x.kind === "meeting";
  const [menu, pick] = useState(""),
    [q, search] = useState(""),
    [busy, setBusy] = useState(false);
  const key = "ros.outline88." + a.ws + "." + x.kind;
  const [outline, show] = useState(() => localStorage.getItem(key) !== "off");
  const [detail, reveal] = useState(false);
  const sideOffset = useRef(0);
  const [left, place] = useState(false);
  const [active, mark] = useState("");
  const dock = document.getElementById("outlineHost88"),
    switcher = document.getElementById("outlineSwitch88");
  function switchOutline(next: boolean) {
    const tree = document.querySelector<HTMLElement>(".side10 .sideScroll10");
    if (tree && next) sideOffset.current = tree.scrollTop;
    place(next);
    if (tree && !next)
      requestAnimationFrame(() => {
        tree.scrollTop = sideOffset.current;
      });
  }
  const host = useRef<HTMLDivElement>(null);
  const insert = useRef<((v: string, replace: boolean) => void) | undefined>(
    undefined,
  );
  const methods = a.items.filter(
    (t) =>
      !t.deleted &&
      t.kind === "method" &&
      (!t.projectId ||
        t.projectId === x.projectId ||
        t.shared10?.includes(x.projectId)),
  );
  const refs: { id: string; rev: number; title: string; body: string }[] =
    x.methodRefs88 || [];
  const linked = attached10(a.items, x),
    records = linked.filter(isData),
    actions = linked.filter((t) => t.kind === "task");
  const titles = Array.from(x.body.matchAll(/^#{1,6} (.+)$/gm), (m) => m[1]);
  const go = (target: Item) =>
    void flush()
      .then(() => a.open(target))
      .catch(a.error);
  const snap = (m: Item) => {
    insert.current?.(
      "[" +
        m.title.replace(/[\[\]]/g, "") +
        " · v" +
        m.rev +
        "](#ros-" +
        m.id +
        ") ",
      true,
    );
    patch({
      links10: [...new Set([...(x.links10 || []), m.id])],
      methodRefs88: refs.some((r) => r.id === m.id && r.rev === m.rev)
        ? refs
        : [...refs, { ...refOf(m), body: m.body }],
    });
    pick("");
  };
  const attach = async (files: File[]) => {
    if (busy || !files.length) return;
    setBusy(true);
    try {
      const next = [...(x.files || [])];
      for (const file of files) {
        const f = await storeFile(file);
        if (!next.some((j) => j.hash === f.hash)) next.push(f);
      }
      patch({ files: next });
    } catch (e) {
      a.error(e);
    } finally {
      setBusy(false);
    }
  };
  const jump = (sel: string, i = 0) => {
    const el = host.current?.querySelectorAll(sel)[i];
    el?.scrollIntoView({ block: "start", behavior: "smooth" });
    if (el)
      el.animate(
        [
          { backgroundColor: "rgba(123,157,179,.23)" },
          { backgroundColor: "rgba(123,157,179,0)" },
        ],
        { duration: 900 },
      );
  };
  const put = (value: string) => {
    insert.current?.(value, true);
    pick("");
  };
  const field = (k: string, title: string) => (
    <section data-block={k}>
      <h3>{title}</h3>
      <textarea
        rows={1}
        placeholder={k === "results10" ? "记录观察和解释…" : "写下目的和安排…"}
        aria-label={title}
        value={x[k] || ""}
        onChange={(e) => patch({ [k]: e.target.value })}
      />
    </section>
  );
  const nav = (
    <nav
      aria-label="文档大纲"
      ref={(nav) =>
        nav
          ?.querySelectorAll("button")
          .forEach((b) =>
            b.setAttribute(
              "aria-current",
              b.textContent === active ? "location" : "false",
            ),
          )
      }
      onClick={(e) =>
        mark((e.target as Element).closest("button")?.textContent || "")
      }
    >
      {!meeting && (
        <button onClick={() => jump("[data-block=design10]")}>实验设计</button>
      )}
      <button onClick={() => jump(".entry88")}>
        {meeting ? "会议记录" : "实验记录"}
      </button>
      {titles.map((t, i) => (
        <button
          className="nested88"
          key={i}
          onClick={() => jump(".ProseMirror :is(h1,h2,h3,h4,h5,h6)", i)}
        >
          {t}
        </button>
      ))}
      {meeting && x.rev > 0 && (
        <button onClick={() => jump(".actions88")}>行动项</button>
      )}
      {(records.length > 0 || !!x.files?.length) && (
        <button onClick={() => jump(".resources88")}>
          {meeting ? "汇报材料" : "实验数据"}
        </button>
      )}
      {!meeting && (
        <button onClick={() => jump("[data-block=results10]")}>
          结果与讨论
        </button>
      )}
    </nav>
  );
  return (
    <div
      className="book88"
      data-details={detail}
      onKeyDown={(e) => {
        if (detail && !e.defaultPrevented && e.key === "Escape") {
          e.preventDefault();
          reveal(false);
        }
      }}
      ref={host}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          void attach(Array.from(e.dataTransfer.files));
        }
      }}
    >
      {switcher &&
        createPortal(
          <button
            title={left ? "返回文件夹" : "在侧栏查看大纲"}
            aria-label={left ? "返回文件夹" : "在侧栏查看大纲"}
            onClick={() => switchOutline(!left)}
          >
            <ListTree />
          </button>,
          switcher,
        )}
      {left && dock
        ? createPortal(
            <div className="sideNav88">
              <button className="action10" onClick={() => switchOutline(false)}>
                ‹ 文件夹
              </button>
              {nav}
            </div>,
            dock,
          )
        : outline && nav}
      <article>
        <div className="row10 bookTools88">
          <button
            title="文档大纲"
            aria-pressed={outline || left}
            onClick={() => {
              if (left) {
                switchOutline(false);
                show(true);
                return;
              }
              localStorage.setItem(key, outline ? "off" : "on");
              show(!outline);
            }}
          >
            <ListTree />
          </button>
          <button
            aria-label="引用方法"
            title="引用方法"
            onClick={() => pick(menu === "方法" ? "" : "方法")}
          >
            <AtSign />
            方法
          </button>
          <button title="插入表格" onClick={() => put("| ---")}>
            <Table2 />
          </button>
          <button title="插入清单" onClick={() => put("- [ ]")}>
            <ListChecks />
          </button>
          <label title="添加附件">
            <Paperclip />
            <input
              type="file"
              hidden
              multiple
              disabled={busy}
              aria-label="添加附件"
              onChange={(e) => {
                void attach(Array.from(e.target.files || []));
                e.target.value = "";
              }}
            />
          </label>
          <Pop
            title="使用模板"
            cls="action10"
            button={
              <>
                <FileText />
                模板
              </>
            }
          >
            {(close) => (
              <div className="menu10">
                <button
                  onClick={() => {
                    put(meeting ? emptyMeeting : emptyStudy);
                    close();
                  }}
                >
                  {meeting ? "会议纪要" : "实验笔记"}
                </button>
                {meeting && (
                  <>
                    <button
                      onClick={() => {
                        put("## 上周进展\n\n## 讨论要点\n\n## 下周安排\n");
                        close();
                      }}
                    >
                      周会
                    </button>
                    <button
                      onClick={() => {
                        put("## 汇报主题\n\n## 结果\n\n## 反馈\n\n## 行动项\n");
                        close();
                      }}
                    >
                      汇报
                    </button>
                  </>
                )}
                {methods
                  .filter((m) => m.template8)
                  .map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        put(m.body);
                        patch({ templateId: m.id, templateRev88: m.rev });
                        close();
                      }}
                    >
                      {m.number10} {m.title}
                    </button>
                  ))}
                <button
                  disabled={!x.body.trim()}
                  onClick={() => {
                    close();
                    void flush()
                      .then((t) =>
                        a.create("method", {
                          title: t.title + " 模板",
                          template8: true,
                          body: t.body,
                          projectId: t.projectId,
                        }),
                      )
                      .catch(a.error);
                  }}
                >
                  <Plus />
                  正文存为模板
                </button>
              </div>
            )}
          </Pop>
          {meeting && /^https?:\/\/[^\s]+$/i.test(x.meetingUrl88 || "") && (
            <button
              onClick={() =>
                void navigator.clipboard
                  .writeText(x.meetingUrl88)
                  .catch(a.error)
              }
            >
              <Link2 />
              复制链接
            </button>
          )}
          <button
            className="detailToggle110"
            title="资料与关联"
            aria-label="资料与关联"
            aria-expanded={detail}
            aria-pressed={detail}
            onClick={() => reveal(!detail)}
          >
            <PanelRight />
          </button>
        </div>
        {!meeting && field("design10", "实验设计")}
        <section className="entry88">
          <h3>{meeting ? "会议记录" : "实验记录"}</h3>
          {menu === "方法" && (
            <div className="lookup88">
              <input
                autoFocus
                value={q}
                placeholder="搜索方法或编号"
                onKeyDown={(e) => {
                  if (e.key === "Escape") pick("");
                }}
                onChange={(e) => search(e.target.value)}
              />
              {methods
                .filter(
                  (t) =>
                    !t.template8 &&
                    ((t.number10 || "") + t.title)
                      .toLowerCase()
                      .includes(q.toLowerCase()),
                )
                .map((m) => (
                  <button key={m.id} onClick={() => snap(m)}>
                    {m.number10} {m.title} · v{m.rev}
                  </button>
                ))}
              <button onClick={() => pick("")}>收起</button>
            </div>
          )}
          {menu === "插入" && (
            <div className="row10">
              <button onClick={() => put("##")}>标题</button>
              <button onClick={() => put("| ---")}>表格</button>
              <button onClick={() => put("- [ ]")}>清单</button>
              <button onClick={() => pick("")}>收起</button>
            </div>
          )}
          <RichBody
            inline
            value={x.body}
            change={(body) => patch({ body })}
            selected={() => {}}
            insert={insert}
            mention={() => {
              search("");
              pick("方法");
            }}
            slash={(v) => pick((m) => (v ? "插入" : m === "插入" ? "" : m))}
            hint="开始书写…"
            files={(files) => void attach(files)}
            ask={(s) =>
              void flush()
                .then((t) => a.agent?.("请整理这段记录\n" + s, t))
                .catch(a.error)
            }
            openRef={(id) => {
              const t = a.items.find((m) => m.id === id);
              if (t) go(t);
            }}
          />
        </section>
        {refs.map((r) => (
          <details key={r.id + r.rev}>
            <summary>
              {r.title} · 引用版本 {r.rev}
            </summary>
            <pre>{r.body}</pre>
          </details>
        ))}
        {meeting && x.rev > 0 && (
          <section className="actions88">
            <div className="row10">
              <h3>行动项</h3>
              <button
                aria-label="添加会议待办"
                onClick={() =>
                  void flush()
                    .then((t) =>
                      a.create("task", {
                        projectId: t.projectId,
                        discussionId: t.id,
                        origin: refOf(t),
                      }),
                    )
                    .catch(a.error)
                }
              >
                <Plus />
              </button>
            </div>
            {actions.map((t) => (
              <button className="action10" key={t.id} onClick={() => go(t)}>
                {t.title} {t.date}
              </button>
            ))}
          </section>
        )}
        <div className="resources88" hidden={detail}>
          {x.files?.map((f) => (
            <div className="file8" key={f.hash}>
              <Thumb8 f={f} />
              <button
                disabled={restricted(x, a.items)}
                onClick={() => void exportFile(f, x).catch(a.error)}
              >
                {f.name}
              </button>
            </div>
          ))}
          {records.map((t) => (
            <button key={t.id} onClick={() => go(t)}>
              <Link2 />
              {t.title}
            </button>
          ))}
        </div>
        {!meeting && field("results10", "结果与讨论")}
      </article>
      {detail && (
        <aside className="inspector110" aria-label="资料与关联">
          <header>
            <h3>资料与关联</h3>
            <button aria-label="收起资料" onClick={() => reveal(false)}>
              <X />
            </button>
          </header>
          <dl>
            {x.number10 && (
              <>
                <dt>编号</dt>
                <dd>{x.number10}</dd>
              </>
            )}
            {x.date && (
              <>
                <dt>日期</dt>
                <dd>
                  {x.date} {x.time}
                </dd>
              </>
            )}
            <dt>项目</dt>
            <dd>
              {a.projects.find((p) => p.id === x.projectId)?.title || "个人"}
            </dd>
            {x.folder11 && (
              <>
                <dt>目录</dt>
                <dd>{x.folder11}</dd>
              </>
            )}
            {x.tags?.length > 0 && (
              <>
                <dt>标签</dt>
                <dd>{x.tags.join(" · ")}</dd>
              </>
            )}
          </dl>
          <section>
            <header>
              <h3>附件</h3>
              <label title="添加资料">
                <Plus />
                <input
                  aria-label="添加资料"
                  type="file"
                  hidden
                  multiple
                  disabled={busy}
                  onChange={(e) => {
                    void attach([...(e.target.files || [])]);
                    e.target.value = "";
                  }}
                />
              </label>
            </header>
            {x.files?.map((f) => (
              <button
                key={f.hash}
                disabled={restricted(x, a.items)}
                onClick={() => void exportFile(f, x).catch(a.error)}
              >
                <Paperclip />
                <span>{f.name}</span>
              </button>
            ))}
            {!x.files?.length && <p>拖入文件</p>}
          </section>
          {refs.length > 0 && (
            <section>
              <h3>引用的方法</h3>
              {refs.map((r) => (
                <details key={r.id + "." + r.rev}>
                  <summary>
                    {r.title} · v{r.rev}
                  </summary>
                  <pre>{r.body}</pre>
                </details>
              ))}
            </section>
          )}
          {linked.filter(
            (t) => !t.deleted && !t.inactive && t.kind !== "method",
          ).length > 0 && (
            <section>
              <h3>关联记录</h3>
              {linked
                .filter((t) => !t.deleted && !t.inactive && t.kind !== "method")
                .map((t) => (
                  <button key={t.id} onClick={() => go(t)}>
                    <span>{t.title}</span>
                    <small>
                      {t.kind === "experiment" && t.experimentId
                        ? "批次"
                        : labels[t.kind]}
                    </small>
                  </button>
                ))}
            </section>
          )}
        </aside>
      )}
    </div>
  );
}
