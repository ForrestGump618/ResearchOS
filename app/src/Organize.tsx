import { useState } from "react";
import { Item, labels, makeItem } from "./model";
import { Modal, Head } from "./ui";
import { Select } from "./Select";
import { Actions } from "./types";
export function Organize({
  rows,
  a,
  close,
}: {
  rows: Item[];
  a: Actions;
  close: () => void;
}) {
  const [target, set] = useState(""),
    [fresh, type] = useState(""),
    [selected, pick] = useState<string[]>([]),
    [busy, lock] = useState(false),
    [fail, error] = useState("");
  const allowed = rows.filter(
    (x) =>
      ["meeting", "note", "task", "event", "question", "method"].includes(
        x.kind,
      ) &&
      !x.plan &&
      !x.restricted &&
      !x.origin &&
      !a.projects.find((t) => t.id === x.projectId)?.restricted,
  );
  const project = (id?: string) =>
    a.projects.find((p) => p.id === id)?.title || "无项目";
  const chosen = allowed.filter(
    (x) => selected.includes(x.id) && target !== (x.projectId || ""),
  );
  async function submit() {
    if (busy || !chosen.length) return;
    lock(true);
    try {
      const created =
        target === "new" ? makeItem("project", fresh.trim()) : undefined;
      if (created && !fresh.trim()) throw Error("请填写新项目名称");
      await a.save(
        [
          ...(created ? [created] : []),
          ...chosen.map((t) => ({
            ...t,
            projectId: created?.id || target || undefined,
          })),
        ],
        "已整理 " + chosen.length + " 条",
      );
      close();
    } catch (e) {
      error(String(e));
    } finally {
      lock(false);
    }
  }
  return (
    <Modal label="批量整理" cls="organize" onClose={() => !busy && close()}>
      <Head title="批量整理" onClose={() => !busy && close()} />
      <div className="row">
        <Select
          aria-label="目标项目"
          value={target}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">移出项目，保留记录</option>
          <option value="new">归入新项目</option>
          {a.projects
            .filter((x) => !x.archived)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
        </Select>
        {target === "new" && (
          <input
            placeholder="新项目名称"
            maxLength={120}
            value={fresh}
            onChange={(e) => type(e.target.value)}
          />
        )}
      </div>
      <p className="sub">
        仅列出可调整归属的普通记录。每次最多处理 100 条，提交后可整组撤销。
      </p>
      <div className="scroll recycle">
        {allowed.map((x) => (
          <label className="cmdRow" key={x.id}>
            <input
              type="checkbox"
              checked={selected.includes(x.id)}
              disabled={
                target === (x.projectId || "") ||
                (!selected.includes(x.id) && selected.length >= 100)
              }
              onChange={(e) =>
                pick(
                  e.target.checked
                    ? [...selected, x.id]
                    : selected.filter((id) => id !== x.id),
                )
              }
            />
            <b>{x.title}</b>
            <small>
              {labels[x.kind]} · {project(x.projectId)}{" "}
              {chosen.includes(x)
                ? " → " +
                  (target === "new" ? fresh || "新项目" : project(target))
                : ""}
            </small>
          </label>
        ))}
        {!allowed.length && <p>当前筛选下没有可整理的普通记录</p>}
      </div>
      {fail && <p className="notice">{fail}</p>}
      <footer className="row">
        <span className="spacer" />
        <button className="btn" onClick={close} disabled={busy}>
          取消
        </button>
        <button
          disabled={busy || !chosen.length}
          className="btn primary"
          onClick={submit}
        >
          确认变更 · {chosen.length}
        </button>
      </footer>
    </Modal>
  );
}
