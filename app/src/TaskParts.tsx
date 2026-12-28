import { useRef, useState, useEffect, ReactNode } from "react";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Ellipsis,
  X,
  ArrowUpRight,
} from "lucide-react";
import { Item, labels, refOf } from "./model";
import { checks, CheckItem, child, progressOf } from "./tasks";
import { IconBtn } from "./ui";
import { Select } from "./Select";
import { DateInput } from "./DateInput";
import { repeatItem } from "./planning";
type Props = { x: Item; patch: (p: Partial<Item>) => void; items: Item[] };
export function Fold({
  title,
  children,
  summary,
  remove,
}: {
  title: string;
  children: ReactNode;
  summary?: string;
  remove?: () => void;
}) {
  const [open, toggle] = useState(true);
  return (
    <section className="leafPart">
      <div className="row">
        <button
          className="leafHeading"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <ChevronRight size={14} />
          {title}
        </button>
        <small>{summary}</small>
        <span className="spacer" />
        {remove && (
          <IconBtn title={"收起" + title} onClick={remove}>
            <X />
          </IconBtn>
        )}
      </div>
      <div className="leafFold" aria-hidden={!open} inert={!open}>
        <div>
          <div className="leafInside">{children}</div>
        </div>
      </div>
    </section>
  );
}
export function Picker({
  x,
  items,
  use,
  mode,
}: {
  x: Item;
  items: Item[];
  use: (x: Item) => void;
  mode: string;
}) {
  const [q, set] = useState("");
  const hits = items
    .filter(
      (t) =>
        x.id !== t.id &&
        !t.deleted &&
        (!t.projectId || t.projectId === x.projectId) &&
        (!t.restricted || t.id === x.projectId) &&
        (mode === "方法引用"
          ? t.kind === "method"
          : mode === "资源引用"
            ? !!t.files?.length ||
              ["dataset", "sourcefile", "run", "external"].includes(t.kind)
            : true) &&
        (
          t.title +
          " " +
          labels[t.kind] +
          " " +
          (t.files || []).map((f) => f.name).join(" ")
        )
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .slice(0, 30);
  return (
    <div className="leafPicker">
      <input
        autoFocus
        placeholder={
          "查找" + (mode === "引用对象" ? "任务、文献或文件" : mode.slice(0, 2))
        }
        aria-label="查找引用"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && hits.length)
            use(hits[0]);
        }}
      />
      <div className="scroll">
        {hits.length ? (
          hits.map((t) => (
            <button key={t.id} onClick={() => use(t)}>
              <small>{labels[t.kind]}</small>
              <span className="crop">{t.title}</span>
              <ArrowUpRight size={14} />
            </button>
          ))
        ) : (
          <p className="sub">当前范围内没有匹配的内容</p>
        )}
      </div>
    </div>
  );
}
function Prep({ x, items, patch }: Props) {
  const list = checks(x);
  const [edit, more] = useState("");
  const text = x.prepDraft || "";
  const set = (s: string) => patch({ prepDraft: s });
  const input = useRef<HTMLInputElement>(null);
  const candidates = items.filter(
    (t) =>
      (!t.projectId || t.projectId === x.projectId) &&
      !t.restricted &&
      t.id !== x.id &&
      (t.files?.length ||
        ["sourcefile", "dataset", "method", "external"].includes(t.kind)),
  );
  const add = () => {
    if (!text.trim()) return;
    patch({
      checklist: [...list, { id: crypto.randomUUID(), text: text.trim() }],
    });
    set("");
    input.current?.focus();
  };
  return (
    <>
      {list.map((c) => {
        const asset = candidates.find((t) => t.id === c.asset);
        const change = (p: Partial<CheckItem>) =>
          patch({ checklist: list.map((t) => (t === c ? { ...t, ...p } : t)) });
        return (
          <div key={c.id}>
            <div className={"row prepLine" + (c.done ? " checked" : "")}>
              <input
                type="checkbox"
                aria-label={"完成准备 " + c.text}
                checked={!!c.done}
                onChange={(e) => change({ done: e.target.checked })}
              />
              <input
                value={c.text}
                aria-label="准备内容"
                onChange={(e) => change({ text: e.target.value })}
              />
              <small className="crop">
                {[asset?.title, c.owner, c.due].filter(Boolean).join(" · ")}
              </small>
              <IconBtn
                title="准备详情"
                onClick={() => more(edit === c.id ? "" : c.id)}
              >
                <Ellipsis />
              </IconBtn>
              <IconBtn
                title="移除准备"
                onClick={() =>
                  patch({ checklist: list.filter((t) => t !== c) })
                }
              >
                <X />
              </IconBtn>
            </div>
            {edit === c.id && (
              <div className="fields">
                <label>
                  负责人
                  <input
                    value={c.owner || ""}
                    onChange={(e) => change({ owner: e.target.value })}
                  />
                </label>
                <label>
                  截止日期
                  <DateInput
                    type="date"
                    value={c.due || ""}
                    onChange={(e) => change({ due: e.target.value })}
                  />
                </label>
                <label>
                  提醒时间
                  <DateInput
                    type="datetime-local"
                    value={c.alarm || ""}
                    onChange={(e) => change({ alarm: e.target.value })}
                  />
                </label>
                <label>
                  资源
                  <Select
                    aria-label="关联资源"
                    value={c.asset || ""}
                    onChange={(e) => change({ asset: e.target.value })}
                  >
                    <option value="">未关联</option>
                    {candidates.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </Select>
                </label>
                <label>
                  备注
                  <input
                    value={c.note || ""}
                    onChange={(e) => change({ note: e.target.value })}
                  />
                </label>
                {asset && (
                  <small>
                    {[
                      asset.location,
                      asset.batch,
                      asset.quantity,
                      asset.unit,
                      asset.files?.[0]?.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div className="row prepLine">
        <Plus size={15} />
        <input
          ref={input}
          value={text}
          onChange={(e) => set(e.target.value)}
          placeholder="添加一项准备，回车继续"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
          }}
        />
        <button onClick={add} disabled={!text.trim()}>
          添加
        </button>
      </div>
    </>
  );
}
export type PartProps = Props & {
  modules: string[];
  remove: (name: string) => void;
  insert: (s: string, at?: boolean) => void;
  at: boolean;
};
export function TaskParts(p: PartProps) {
  const { x, items, patch, modules, remove, insert, at } = p;
  const section = (name: string, content: ReactNode, summary?: string) =>
    modules.includes(name) ? (
      <Fold title={name} summary={summary} remove={() => remove(name)}>
        {content}
      </Fold>
    ) : null;
  const draft = (x.draftChildren || []) as Item[];
  const linked = items.find((t) => t.id === x.methodId);
  const entries = (output: boolean) =>
    draft
      .filter((t) => !!t.artifactOf === output)
      .map((t) => (
        <div className="row prepLine" key={t.id}>
          <input
            autoFocus
            value={t.title}
            placeholder={output ? "产出名称" : "子任务标题"}
            onChange={(e) =>
              patch({
                draftChildren: draft.map((z) =>
                  z === t ? { ...t, title: e.target.value } : z,
                ),
              })
            }
          />
          <IconBtn
            title="移除"
            onClick={() =>
              patch({ draftChildren: draft.filter((z) => z !== t) })
            }
          >
            <X />
          </IconBtn>
        </div>
      ));
  const add = (output: boolean) => (
    <button
      className="leafLink"
      onClick={() => patch({ draftChildren: [...draft, child(x, "", output)] })}
    >
      <Plus size={14} />
      {output ? "增加产出" : "增加子任务"}
    </button>
  );
  return (
    <div className="taskParts">
      {section("准备事项", <Prep {...p} />, progressOf(x).replace("准备 ", ""))}
      {section(
        "子任务",
        <>
          {entries(false)}
          {add(false)}
        </>,
      )}
      {section(
        "提醒",
        <div className="fields">
          <label>
            应用内提醒
            <DateInput
              type="datetime-local"
              value={x.remindAt || ""}
              onChange={(e) => patch({ remindAt: e.target.value })}
            />
          </label>
          {x.time && (
            <label>
              提前分钟
              <input
                type="number"
                min="0"
                max="10080"
                value={x.lead ?? ""}
                onChange={(e) =>
                  patch({
                    lead:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              />
            </label>
          )}
        </div>,
      )}
      {section(
        "等待与跟进",
        <div className="fields">
          <label>
            正在等待
            <input
              value={x.waitingFor || ""}
              onChange={(e) => patch({ waitingFor: e.target.value })}
            />
          </label>
          <label>
            预计收到
            <DateInput
              type="date"
              value={x.expectedOn || ""}
              onChange={(e) => patch({ expectedOn: e.target.value })}
            />
          </label>
          <label>
            再次跟进
            <DateInput
              type="date"
              value={x.follow || ""}
              onChange={(e) => patch({ follow: e.target.value })}
            />
          </label>
          <label>
            下一步
            <input
              value={x.nextStep || ""}
              onChange={(e) => patch({ nextStep: e.target.value })}
            />
          </label>
        </div>,
      )}
      {section(
        "结果与产出",
        <>
          <textarea
            placeholder="写下结果，或从附件中添加文件"
            value={x.outcome || ""}
            onChange={(e) => patch({ outcome: e.target.value })}
          />
          {entries(true)}
          {add(true)}
        </>,
      )}
      {["引用对象", "方法引用", "资源引用"].map((name) => (
        <div key={name}>
          {section(
            name,
            <>
              {name === "方法引用" && linked && (
                <div className="row">
                  <span className="grow">
                    {linked.title} · v{x.methodRevision}
                  </span>
                  <button
                    onClick={() =>
                      patch({ methodId: undefined, methodRevision: undefined })
                    }
                  >
                    解除引用
                  </button>
                </div>
              )}
              <Picker
                x={x}
                items={items}
                mode={name}
                use={(t) => {
                  if (name === "方法引用") {
                    patch({ methodId: t.id, methodRevision: t.rev });
                  } else
                    insert(
                      "[" +
                        t.title.replace(/[\[\]]/g, "") +
                        "](#ros-" +
                        t.id +
                        ") ",
                      at,
                    );
                  remove(name);
                }}
              />
            </>,
          )}
        </div>
      ))}
    </div>
  );
}
