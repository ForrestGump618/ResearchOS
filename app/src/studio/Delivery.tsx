import { useState } from "react";
import { Modal } from "../ui";
import { Select } from "../Select";
import { Upload, Check, FileText, Paperclip, X } from "lucide-react";
import type { Actions } from "../types";
import { exportFile, storeFile } from "../bridge";
import { statusLabel, record, type Source, type Origin } from "./project";
import "./projectFiles.css";
export function Delivery({
  a,
  task,
  close,
}: {
  a: Actions;
  task: NonNullable<Actions["fileTask"]>;
  close: () => void;
}) {
  const [pid, change] = useState(task.pid || "");
  const [who, source] = useState<Origin>("用户上传"),
    [entry, name] = useState(""),
    [notes, note] = useState(""),
    [ref, identify] = useState("");
  const [actor, attribute] = useState(""),
    [upload, attach] = useState<File[]>([]),
    [method, describe] = useState("");
  const [busy, work] = useState(false),
    [message, warn] = useState(""),
    [ids, select] = useState<string[]>([]);
  const project = a.projects.find(
    (p) => p.id === pid && !p.deleted && !p.archived,
  );
  const files = a.items.filter(
    (t) =>
      t.projectId === pid && !t.missing10 && !t.deleted && t.sourceLocal?.hash,
  );
  const selected = files
    .filter((t) => ids.includes(t.id))
    .map((t) => t.sourceLocal as Source);
  const x = a.items.find((t) => t.id === task.itemId && t.trace && !t.deleted);
  const label = x ? "交付与运行记录" : "接收外部结果";
  async function receive() {
    if (!project || busy) return;
    work(true);
    try {
      const outputs = [];
      for (const f of upload) outputs.push(await storeFile(f));
      const row = record(
        project,
        who,
        entry,
        selected,
        outputs,
        { job: ref.trim(), actor, notes, script: method },
        a.items,
      );
      await a.save([row], "已保存交付记录");
      close();
    } catch (e) {
      warn(String(e));
    } finally {
      work(false);
    }
  }
  return (
    <Modal
      label={label}
      cls="projectDelivery column"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="row">
        <strong>{label}</strong>
        <span className="spacer" />
        <button
          className="icon"
          disabled={busy}
          aria-label="关闭"
          onClick={close}
        >
          <X />
        </button>
      </div>
      <div className="inlineFiles">
        {x ? (
          <>
            <strong>{x.title}</strong>
            <p>
              {[
                x.trace.origin,
                statusLabel(x.trace.status),
                x.trace.actor,
                new Date(x.createdAt).toLocaleString(),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p>
              {[x.trace.evidence, x.trace.replay, x.trace.review]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <details>
              <summary>输入和版本 · {x.trace.inputs?.length || 0}</summary>
              {x.trace.job && <p>运行编号 {x.trace.job}</p>}
              {x.trace.inputs?.map((t: any, j: number) => (
                <p key={j}>
                  {t.path} {t.rev ? "v" + t.rev : ""} · {t.hash}
                  {t.id &&
                  !files.some(
                    (f) => f.id === t.id && f.sourceLocal.hash === t.hash,
                  )
                    ? " · 旧版或离线"
                    : ""}
                </p>
              ))}
            </details>
            {x.trace.notes && <p>{x.trace.notes}</p>}
            {(x.trace.exit != null || x.trace.stdout || x.trace.stderr) && (
              <details>
                <summary>运行日志</summary>
                {x.trace.exit != null && (
                  <p>
                    退出码 {x.trace.exit} · {x.trace.elapsedMs} ms · 略过{" "}
                    {x.trace.skipped} 件
                  </p>
                )}
                {x.trace.stdout && <pre>{x.trace.stdout}</pre>}
                {x.trace.stderr && <pre>{x.trace.stderr}</pre>}
              </details>
            )}
            {x.trace.script && (
              <details>
                <summary>执行代码</summary>
                {x.trace.scriptHash && (
                  <small>SHA-256 {x.trace.scriptHash}</small>
                )}
                <pre>{x.trace.script}</pre>
                {project?.studio && (
                  <button
                    className="btn"
                    onClick={() => {
                      close();
                      window.dispatchEvent(
                        new CustomEvent("ros:studio", {
                          detail: {
                            mode: "run",
                            pid: x.projectId,
                            itemId: x.id,
                          },
                        }),
                      );
                    }}
                  >
                    在助手中核对代码与输入
                  </button>
                )}
              </details>
            )}
            {x.files?.map((f, j) => (
              <button
                className="btn"
                key={j}
                onClick={() =>
                  void exportFile(f, x).catch((e) => warn(String(e)))
                }
              >
                导出 {f.name}
              </button>
            ))}
          </>
        ) : task.mode === "history" ? (
          <p>记录已移除，请重新选择。</p>
        ) : (
          <>
            <input
              className="deliveryTitle"
              placeholder="结果标题"
              aria-label="结果标题"
              data-focus
              value={entry}
              onChange={(e) => name(e.target.value)}
            />
            <div className="deliveryDetails">
              <span>归属项目</span>
              <Select
                aria-label="关联项目"
                value={pid}
                onChange={(e) => {
                  change(e.target.value);
                  select([]);
                }}
              >
                <option value="">请选择项目</option>
                {a.projects
                  .filter((p) => !p.deleted && !p.archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
              </Select>
              <span>结果来源</span>
              <div className="rsLine originChoices">
                {(["用户上传", "外部智能体"] as const).map((type) => (
                  <button
                    key={type}
                    className="linkAction"
                    aria-pressed={who === type}
                    onClick={() => source(type)}
                  >
                    {who === type && <Check />}
                    {type}
                  </button>
                ))}
              </div>
              <span>提交者</span>
              <input
                placeholder="提交者或智能体名称"
                aria-label="提交者或智能体名称"
                value={actor}
                onChange={(e) => attribute(e.target.value)}
              />
              <span>运行编号</span>
              <input
                placeholder="运行编号，可用于去重"
                aria-label="运行编号"
                value={ref}
                onChange={(e) => identify(e.target.value)}
              />
            </div>
            {!!files.length && (
              <details className="inputVersions">
                <summary>
                  选择输入版本{" "}
                  <small>
                    {ids.length} / {files.length}
                  </small>
                </summary>
                {files.map((t) => (
                  <button
                    className="fileChoice"
                    aria-pressed={ids.includes(t.id)}
                    key={t.id}
                    onClick={() =>
                      select(
                        ids.includes(t.id)
                          ? ids.filter((k) => k !== t.id)
                          : [...ids, t.id],
                      )
                    }
                  >
                    {ids.includes(t.id) ? <Check /> : <FileText />}
                    <span>{t.sourceLabel || t.title}</span>
                    <small>v{t.rev}</small>
                  </button>
                ))}
              </details>
            )}
            <textarea
              placeholder="方法、参数、环境和局限"
              aria-label="过程说明"
              value={notes}
              onChange={(e) => note(e.target.value)}
            />
            <details>
              <summary>附上执行代码</summary>
              <textarea
                placeholder="代码仅作为材料保存"
                value={method}
                onChange={(e) => describe(e.target.value)}
              />
            </details>
            {upload.map((f, j) => (
              <div key={j} className="rsLine">
                <Paperclip />
                {f.name}
                <button
                  className="icon"
                  title="移除"
                  onClick={() => attach(upload.filter((_, i) => i !== j))}
                >
                  <X />
                </button>
              </div>
            ))}
            <div className="rsLine deliveryFooter">
              <label className="linkAction">
                <Upload />
                添加交付文件
                <input
                  type="file"
                  aria-label="交付文件"
                  multiple
                  onChange={(e) => {
                    attach([...upload, ...Array.from(e.target.files || [])]);
                    e.target.value = "";
                  }}
                />
              </label>
              <span className="spacer" />
              <button
                className="btn primary"
                disabled={busy || !project || !entry.trim() || !upload.length}
                onClick={receive}
              >
                保存交付记录
              </button>
            </div>
          </>
        )}
        {message && <div role="alert">{message}</div>}
      </div>
    </Modal>
  );
}
