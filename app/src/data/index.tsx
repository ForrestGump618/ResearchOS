import {Derived8} from "./Derived8"
import {runNumber,nextRun,resultLabel,why} from "../results";
import { Estimate } from "./Estimate";
import { testText } from "./contrast";
import { datasetBlocker } from "../planning/rules";
import { Select } from "../Select";
import { useEffect, useMemo, useState } from "react";
import { useDropzone } from "react-dropzone";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronDown,
  Database,
  Download,
  FileSpreadsheet,
  History,
  ListChecks,
  LockKeyhole,
  RotateCcw,
  Save,
  TableProperties,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { type Attachment, type Item, makeItem, display } from "../model";
import { storeFile, readFile, exportFile, exportText } from "../bridge";
import { Chart } from "./Chart";
import { MatchPanel, SourceTable } from "./Table";
import {
  ENGINE,
  MAX_BYTES,
  colTitle,
  emptyPlan,
  groupLabel,
  groupValue,
  inheritLab,
  missingIDs,
  suggestedMissingIDs,
  exportSummary,
  readSheet,
  review,
  validate,
  type Checked,
  type Plan,
  type Point,
  type Sheet,
  type Summary,
} from "./engine";
import "./data.css";

type Lab = {
  source: Attachment;
  plan: Plan;
  expected: string;
  layer: string;
  dataset?: { id: string; title: string; rev: number };
};
type Run = Lab & {
  engine: string;
  timestamp: string;
  headers: string[];
  summary: Summary;
  points: Point[];
  issues: Record<string, string>;
  parent?: string;
  checkedAgainst?: string;
  equal?: boolean;
  revised?: boolean;
};
type Props = {
  restore?:()=>void; agent?:()=>void;
  item: Item;
  items: Item[];
  save: (items: Item[], message?: string) => Promise<void>;
  open: (item: Item) => void;
};
const layers = ["来源待核对", "仪器原件", "平台导出", "清洗表", "汇总表"];
const mapped = [
  ["value", "数值列"],
  ["id", "独立单位 ID"],
  ["group", "分组"],
  ["batch", "批次"],
] as const;
const designLabels = {
  unknown: "配对待核对",
  independent: "独立分组",
  paired: "同一单位配对",
};
const describeError = (e: unknown) =>
  e instanceof Error ? e.message : String(e);
const prettyTime = (d: string) =>
  new Date(d).toLocaleString("zh-CN", { hour12: false });
const asText = (n: number) => n.toLocaleString("zh-CN");
const suffix = (file: Attachment) => " · " + asText(file.size) + " B";
// IPC implementations can reorder keys and preserve arrays. Compare values recursively.
function canonical(x: unknown): string {
  return JSON.stringify(x, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}

function RawPicker({
  choose,
  disabled,
  error,
}: {
  choose: (file: File) => void;
  disabled: boolean;
  error: (msg: string) => void;
}) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "text/csv": [".csv"], "text/tab-separated-values": [".tsv"] },
    maxSize: MAX_BYTES,
    multiple: false,
    disabled,
    onDropAccepted: (files) => choose(files[0]),
    onDropRejected: () =>
      error("请每次选择一份 2 MiB 以内的 CSV 或 TSV 文件。"),
  });
  return (
    <div
      {...getRootProps({
        className: "dl-drop" + (isDragActive ? " active" : ""),
        role: "button",
        "aria-label": "导入 CSV 或 TSV",
      })}
    >
      <input {...getInputProps()} />
      <UploadCloud size={27} />
      <b>{isDragActive ? "松开以预览" : "拖入表格或选择文件"}</b>
      <span>UTF-8 CSV / TSV · 2 MiB 以内</span>
    </div>
  );
}

function PlanControls({
  sheet,
  plan,
  setPlan,
}: {
  sheet: Sheet;
  plan: Plan;
  setPlan: (p: Plan) => void;
}) {
  const groups = [...new Set(sheet.rows.map((r) => groupValue(r.cells[plan.group] || "", plan))
    .filter((s) => s.trim()))].sort();
  const spaces = sheet.rows.filter((r) => {
    const raw = r.cells[plan.group];
    return raw && raw.trim() && raw !== raw.trim();
  });
  const codes = missingIDs(plan);
  const [editingCodes, editCodes] = useState(false);
  const suspect = sheet.rows.filter((r) => codes.has(r.cells[plan.id]?.trim().toUpperCase()));
  const affected = (rs: Sheet["rows"]) => rs.slice(0, 12).map((r) => r.line).join("、") + (rs.length > 12 ? "…" : "");
  return (
    <section className="dl-block">
      <div className="dl-settings">
        {mapped.map(([k, label]) => (
          <label key={k}>
            {label}
            <Select
              aria-label={label}
              value={plan[k]}
              onChange={(e) =>
                setPlan({ ...plan, [k]: Number(e.target.value),
                  ...(k === "group" ? { referenceGroup: "", trimGroups: false } : {}),
                  ...(k === "id" ? { missingIdCodes: undefined } : {}) })
              }
            >
              <option value={-1}>
                {k === "value"
                  ? "选择读数"
                  : k === "group"
                    ? "合并描述"
                    : k === "id"
                      ? "按行描述"
                      : "未指定"}
              </option>
              {sheet.headers.map((_, i) => (
                <option key={i} value={i}>
                  {colTitle(sheet, i)}
                </option>
              ))}
            </Select>
          </label>
        ))}
        <label>
          计量单位
          <input
            maxLength={40}
            placeholder="待确认"
            value={plan.unit}
            onChange={(e) => setPlan({ ...plan, unit: e.target.value })}
          />
        </label>
        <label>
          关系
          <Select
            aria-label="关系"
            value={plan.design}
            onChange={(e) =>
              setPlan({ ...plan, design: e.target.value as Plan["design"] })
            }
          >
            {Object.entries(designLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {spaces.length > 0 && <div className="dl-hint">
        <label className="testOpt">
          <input type="checkbox" checked={!!plan.trimGroups}
            onChange={(e) => setPlan({ ...plan, trimGroups: e.target.checked, referenceGroup: "" })} />
          去除组名首尾空白并合并同名组，保留原表
        </label>
        {spaces.length} 行含首尾空白（␣），原行 {affected(spaces)}。
        {[...new Set(spaces.map((r) => r.cells[plan.group]))].slice(0, 6)
          .map((g) => groupLabel(g) + " → " + groupLabel(groupValue(g, plan))).join("、")}
      </div>}
      {plan.id >= 0 && <details className="dl-id-codes"
        open={editingCodes || (!!suspect.length && plan.missingIdCodes === undefined)}
        onToggle={(e) => editCodes(e.currentTarget.open)}>
        <summary>单位 ID 缺失编码 · {suspect.length} 行{plan.missingIdCodes === undefined && !!suspect.length ? "待确认" : ""}</summary>
        {!!suspect.length && <p>涉及 {new Set(suspect.map((r) => r.cells[plan.id])).size} 个编码，原行 {affected(suspect)}。</p>}
        <label>排除以下编码（逗号分隔，不区分大小写，空白始终排除）
          <input aria-label="单位 ID 缺失编码" maxLength={300}
            value={plan.missingIdCodes ?? suggestedMissingIDs}
            onChange={(e) => setPlan({ ...plan, missingIdCodes: e.target.value })} />
        </label>
        <div className="dl-flex">
          <button type="button" className="btn" onClick={() => setPlan({ ...plan, missingIdCodes: suggestedMissingIDs })}>使用建议缺失编码</button>
          <button type="button" className="btn" onClick={() => setPlan({ ...plan, missingIdCodes: "" })}>仅空白为缺失</button>
        </div>
      </details>}
      {plan.test && plan.group>=0 && <label className="dl-reference">参照组
      <Select aria-label="参照组" value={plan.referenceGroup||""} onChange={e=>setPlan({...plan,referenceGroup:e.target.value})}><option value="">按组名排序，首组为参照</option>
      {groups.map(g=><option value={g} key={g}>{groupLabel(g)}</option>)}</Select>
      </label>}
    <label className="testOpt">
        <input
          type="checkbox"
          checked={!!plan.test}
          onChange={(e) => setPlan({ ...plan, test: e.target.checked })}
        />
        两组均值比较 · 95% 置信区间
        {plan.test && plan.group >= 0 && <small>比较组 − 参照组</small>}
      </label>
    </section>
  );
}

function Totals({ summary, layer }: { summary: Summary; layer: string }) {
  const alerts = [...summary.warnings];
  if (layer === "汇总表")
    alerts.unshift("仅有汇总表，缺少上游原始观测。这里只描述表中数值。");
  return (
    <section className="dl-block dl-count">
      <div className="dl-flex">
        <b>
          纳入 {asText(summary.used)} / {asText(summary.total)} 行
        </b>
        {summary.units !== null && (
          <span>独立单位 {asText(summary.units)}</span>
        )}
        {summary.paired !== null && (
          <span>
            完整配对 {summary.paired} / {summary.units}
          </span>
        )}
        <span>质控剔除 {summary.invalid}</span>
        <span>手动排除 {summary.excluded}</span>
      </div>
      {alerts.length > 0 && (
        <div className="dl-flags">
          {alerts.map((s) => (
            <span key={s} className="dl-flag">
              <AlertTriangle size={14} />
              {s}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function sourceRows(saved: Run, sheet: Sheet): Checked[] {
  // Render persisted contributions. Never run an updated algorithm on opening a snapshot.
  const lookup = new Map<number, Point>();
  for (const p of saved.points) for (const line of p.lines) lookup.set(line, p);
  return sheet.rows.map((r) => {
    const pt = lookup.get(r.line);
    return {
      ...r,
      id: r.cells[saved.plan.id] ?? "",
      batch: r.cells[saved.plan.batch] ?? "",
      group: pt?.group ?? "",
      value: null,
      issue: saved.issues[r.line] || "",
      reason: saved.plan.excluded[r.line] || "",
    };
  });
}

function headings(plan: Plan, headers: string[]) {
  const columns = mapped
    .filter(([k]) => plan[k] !== -1)
    .map(
      ([k, label]) => label + " " + (plan[k] + 1) + " · " + headers[plan[k]],
    );
  return [
    ...columns,
    designLabels[plan.design],
    plan.unit.trim() || "单位未知",
  ].join("　");
}
export function DataLab(props: Props) {
  const { item } = props;
  return <LabView key={item.id + "-" + item.rev} {...props} />;
}

function LabView({ item, items, save, open,restore:recover,agent }: Props) {
  // Parent refreshes snapshots on native focus. The key changes on a new revision.
  const [run] = useState<Run | undefined>(() =>
    item.kind === "run" ? item.run : undefined,
  );
  const [saved] = useState<Lab | undefined>(() => run || item.lab);
  const rootId = run ? item.analysisId : item.id;
  const owner = items.find((x) => x.id === rootId && !x.deleted);
  const runs = items
    .filter(
      (x) => !x.deleted && x.kind === "run" && x.analysisId === rootId && x.run,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const datasets = items.filter(
    (x) =>
      x.id !== item.id &&
      x.projectId === item.projectId &&
      !x.deleted &&
      (!x.restricted || item.restricted) &&
      x.kind === "dataset" &&
      x.lab?.source,
  );
  const project = items.find((x) => x.id === item.projectId);
  const restricted = !!(
    item.restricted ||
    project?.restricted ||
    owner?.restricted ||
    (item.projectId && !project)
  );
  const [draft, setDraft] = useState<Lab | undefined>(saved);
  const [staged, setStaged] = useState<File>();
  const [editing8,edit8]=useState(false)
  const [sheet, setSheet] = useState<Sheet>();
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(!saved);
  const [error, setError] = useState("");
  const [match, setMatch] = useState(false);
  const [trace, setTrace] = useState<number[]>();
  const [history, setHistory] = useState(false);
  const [exportContent, setExportContent] = useState<{
    name: string;
    text: string;
  }>();
  const [tab, setTab] = useState<"map" | "chart">(run ? "chart" : "map");
  const p = draft?.plan ?? emptyPlan;
  const changed = !!staged || draft !== saved;
  const keyError = sheet ? validate(sheet, p) : "";
  const computed = useMemo(
    () => (!run && sheet && !keyError ? review(sheet, p) : undefined),
    [run, sheet, p, keyError],
  );
  const rows = useMemo(
    () => (run && sheet ? sourceRows(run, sheet) : computed?.records),
    [run, sheet, computed],
  );
  const subset = useMemo(() => {
    if (!trace || !rows) return;
    const lines = new Set(trace);
    return rows.filter((r) => lines.has(r.line));
  }, [trace, rows]);
  const report = run || computed;
  const plan = (next: Plan) => {
    if (!draft || run) return;
    if (next.id !== draft.plan.id) setMatch(false);
    setDraft({
      ...draft,
      plan: next,
      expected: next.id !== draft.plan.id ? "" : draft.expected,
    });
  };

  useEffect(() => {
    if (!saved) return;
    let current = true;
    setBusy(true);
    readFile(saved.source.hash)
      .then((bytes) => {
        if (current) setSheet(readSheet(bytes, saved.source.name));
      })
      .catch((e) => {
        if (current) setError("原件暂不可读。" + describeError(e));
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [saved]);

  async function attempt(fn: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  }
  function choose(file: File | Attachment, other?: Item) {
    void attempt(async () => {
      const local = file instanceof File;
      const bytes = local
        ? new Uint8Array(await file.arrayBuffer())
        : await readFile(file.hash);
      const next = readSheet(bytes, file.name);
      const lab: Lab | undefined = other?.lab;
      setDraft({
        source: local ? { name: file.name, size: file.size, hash: "" } : file,
        ...(lab ? inheritLab(lab) : { expected: "", layer: layers[0], plan: emptyPlan }),
        dataset: other
          ? { id: other.id, title: other.title, rev: other.rev }
          : undefined,
      });
      setSheet(next);
      // Pin the bytes we actually previewed, even if the selected path later changes.
      setStaged(
        local
          ? new File([new Uint8Array(bytes)], file.name, { type: file.type })
          : undefined,
      );
      setPicker(false);
      setMatch(false);
      setTab("map");
      setTrace(undefined);
      setHistory(false);
    });
  }
  function restore() {
    void attempt(async () => {
      if (saved)
        setSheet(
          readSheet(await readFile(saved.source.hash), saved.source.name),
        );
      else setSheet(undefined);
      setDraft(saved);
      setStaged(undefined);
      setMatch(false);
      setPicker(!saved);
      setTab("map");
      setTrace(undefined);
    });
  }
  function submit(freeze: boolean) {
    void attempt(async () => {
      if (!draft || !sheet) return;
      const blocker = freeze && datasetBlocker(owner || item, items);
      if (blocker) throw new Error(blocker);
      const output = run ? review(sheet, draft.plan) : computed;
      if (freeze && !output?.summary.used)
        throw new Error("没有可纳入的读数，请核对数值和映射。");
      if (freeze && output!.summary.stats.length > 300)
        throw new Error("当前分组超过 300 类，请核对分组或拆分数据。");
      const source = staged ? await storeFile(staged) : draft.source;
      const lab: Lab = {
        source,
        layer: draft.layer,
        expected: draft.expected,
        plan: draft.plan,
        dataset: draft.dataset,
      };
      const attached = item.files || [];
      const files = attached.some(
        (f) => f.hash === source.hash && f.name === source.name,
      )
        ? attached
        : [...attached, source];
      const writes: Item[] = !run && changed ? [{ ...item, lab, files }] : [];
      if (!freeze) {
        if (writes.length)
          await save(
            writes,
            source.duplicate && staged
              ? "已复用原件并保存映射"
              : "已保存数据版本",
          );
        return;
      }
      const { points, summary, records } = output!;
      const issues = Object.fromEntries(
        records.filter((r) => r.issue).map((r) => [r.line, r.issue]),
      );
      const equal = run
        ? canonical({ points, summary, issues }) ===
          canonical({
            points: run.points,
            summary: run.summary,
            issues: run.issues,
          })
        : undefined;
      const revised =
        !run &&
        runs.length > 0 &&
        canonical(runs[0].run.plan) !== canonical(lab.plan);
      const sequence=nextRun(rootId,items);
      const snapshot: Run & {sequence:number} = {
        sequence,
        ...lab,
        engine: ENGINE,
        summary,
        points,
        issues,
        revised,
        headers: sheet.headers,
        timestamp: new Date().toISOString(),
        parent: run ? item.id : runs[0]?.id,
        checkedAgainst: run ? item.id : undefined,
        equal,
      };
      const suffix = run
        ? "本机复算"
        : revised
          ? "事后调整"
          : summary.comparison && "result" in summary.comparison
            ? "组间比较"
          : runs.length
            ? "再次描述"
            : "描述统计";
      const description = [
        suffix,
        testText(summary.comparison),
        "纳入 " + summary.used + " / " + summary.total + " 行",
        summary.units === null ? "按观测行统计" : "独立单位 " + summary.units,
        equal === undefined
          ? ""
          : equal
            ? "同环境复算一致"
            : "同环境复算有差异",
      ]
        .filter(Boolean)
        .join(" · ");
      const next: Item = {
        ...makeItem(
          "run",
          (owner ? display(owner) : display(item)).slice(0, 100) +
            " · " +
            suffix +
            " " +
            sequence,
          item.projectId,
        ),
        status: "done",
        analysisId: rootId,
        run: snapshot,
        body: description,
        files: [source],
        restricted,
      };
      await save(
        [...writes, next],
        equal === undefined
          ? summary.comparison && "blocked" in summary.comparison ? "仅描述统计，组间比较未执行" : "运行已冻结"
          : equal
            ? "本机复算一致"
            : "复算有差异，已保留两次结果",
      );
      open(next);
    });
  }
  function exportResult(svg?: string) {
    if (!run || restricted) return;
    setExportContent(
      svg === undefined
        ? {
            name: "summary-" + item.id.slice(0, 8) + ".csv",
            text: exportSummary(run.summary, p, item.id),
          }
        : { name: "distribution-" + item.id.slice(0, 8) + ".svg", text: svg },
    );
  }
  function exportNow() {
    if (!exportContent || restricted) return;
    void attempt(async () => {
      if (await exportText(exportContent.name, exportContent.text, item)) {
        toast.success("结果已导出");
        setExportContent(undefined);
      }
    });
  }
  function download() {
    if (!draft || restricted || !draft.source.hash) return;
    void attempt(async () => {
      if (await exportFile(draft.source, item)) toast.success("原件已导出");
    });
  }
  if (item.kind === "run" && !run)
    return (
      <div className="dl-lab">
        <section className="dl-block">此版本没有可读的运行清单。</section>
      </div>
    );

  const header = draft?.source;
  const editable=!!(sheet&&item.kind==="dataset"&&header?.hash&&!!item.files?.some(f=>f.hash===header.hash)&&sheet.rows.every(t=>t.cells.length===sheet.headers.length))
  if(editable&&editing8&&sheet&&header)return <Derived8 key={header.hash} sheet={sheet} source={item} hash={header.hash} save={save} close={()=>edit8(false)} open={open}/>
  const candidates = (item.files || []).filter(
    (f) => /\.(csv|tsv)$/i.test(f.name) && f.size <= MAX_BYTES,
  );
  return (
    <div className="dl-lab" aria-busy={busy}>
      <div className="dl-flex dl-top">
        {editable&&<button className="btn" onClick={()=>edit8(true)}>编辑副本</button>}
        {agent && <button className="btn" onClick={agent}>用助手分析</button>}
      {run && owner && (
          <button className="btn" type="button" onClick={() => open(owner)}>
            <ArrowLeft size={16} />
            回到{owner.kind === "analysis" ? "分析" : "数据集"}
          </button>
        )}
        {run ? (
          <b>
            <LockKeyhole size={16} /> 冻结结果
          </b>
        ) : (
          <b>
            <Database size={17} /> 数据工作台
          </b>
        )}
        {changed && <span className="dl-flag">尚未保存</span>}
        <span className="dl-space" />
        {runs.length > 0 && (
          <button
            type="button"
            className="btn"
            aria-expanded={history}
            onClick={() => setHistory(!history)}
          >
            <History size={16} />
            {run?"运行 "+runNumber(item,items)+" · 共 "+runs.length+" 次":"共 "+runs.length+" 次运行"}
            <ChevronDown size={15} />
          </button>
        )}
        {!run && draft && (
          <>
            {changed ? (
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={restore}
              >
                <RotateCcw size={15} />
                放弃修改
              </button>
            ) : (
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => setPicker(!picker)}
              >
                {picker ? "关闭选择" : "更换输入"}
              </button>
            )}
            <button
              type="button"
              className="btn"
              disabled={busy || !changed || (!!keyError && p.value !== -1)}
              onClick={() => submit(false)}
            >
              <Save size={16} />
              保存版本
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={busy || !computed?.summary.used}
              onClick={() => submit(true)}
            >
              <LockKeyhole size={15} />
              运行并冻结
            </button>
          </>
        )}
        {run && [ENGINE, "descriptive-1.0"].includes(run.engine) && (
          <button
            type="button"
            className="btn primary"
            disabled={busy || !sheet || !!keyError}
            onClick={() => submit(true)}
          >
            <RotateCcw size={15} />
            {run.engine === ENGINE ? "本机复算" : "按新规则复算"}
          </button>
        )}
      </div>
      {run && !owner && <button className="btn" onClick={recover}>源数据集或分析已回收 · 查看回收站</button>}
      {run && project?.archived && <div className="dl-hint">所属课题已归档</div>}
      {run && run.engine !== ENGINE && <div className="dl-hint">
        历史结果 · 配对、批次和缺失编码规则已更新，复算将另存。
      </div>}
      {run && !header?.hash && <details className="dl-hint"><summary>{resultLabel(item)} · 运行信息</summary>{why(item)} · {item.id} · {run.engine}</details>}
      {busy && (
        <div role="status" className="dl-hint">
          正在核对本地文件…
        </div>
      )}
      {error && (
        <div className="dl-error" role="alert">
          <AlertTriangle size={17} />
          {error}
          <button
            type="button"
            className="icon dl-icon"
            aria-label="收起错误"
            onClick={() => setError("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {history && (
        <section className="dl-block">
          <div className="dl-flex">
            <b>冻结记录</b>
          </div>
          {runs.map((x) => (
            <button
              type="button"
              className="dl-choice"
              disabled={x.id === item.id || busy || changed}
              key={x.id}
              onClick={() => open(x)}
            >
              <LockKeyhole size={15} />
              <span>运行 {runNumber(x,items)} · {x.id.slice(0,8)} · {prettyTime(x.createdAt)}</span>
              <span>{x.body}</span>
              {x.run.source.hash !== header?.hash && <em>不同输入</em>}
              <span className="dl-space" />
              {x.id === item.id ? (
                <Check size={16} />
              ) : (
                <ArrowUpRight size={16} />
              )}
            </button>
          ))}
        </section>
      )}
      {!run && picker && (
        <section className="dl-block dl-pick">
          <RawPicker choose={choose} disabled={busy} error={setError} />
          {[...datasets, ...candidates].length > 0 && (
            <>
              <b>从已有数据选择</b>
              {datasets.map((d) => (
                <button
                  type="button"
                  disabled={busy}
                  className="dl-choice"
                  key={d.id}
                  onClick={() => choose(d.lab.source, d)}
                >
                  <Database size={16} />
                  {display(d)}
                  <span className="dl-faint">
                    v{d.rev} · {d.lab.source.name} · 沿用排除 {Object.keys(d.lab.plan.excluded || {}).length} 行
                    {d.lab.expected && " · 含预期名单"}
                  </span>
                  <span className="dl-space" />
                  <ArrowUpRight size={16} />
                </button>
              ))}
              {candidates.map((f) => (
                <button
                  type="button"
                  disabled={busy}
                  className="dl-choice"
                  key={f.hash + f.name}
                  onClick={() => choose(f)}
                >
                  <FileSpreadsheet size={16} />
                  {f.name}
                  <span className="dl-faint">{f.hash.slice(0, 12)}</span>
                  <span className="dl-space" />
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </>
          )}
        </section>
      )}
      {header && draft && (
        <section className="dl-block dl-origin">
          <div className="dl-flex">
            <FileSpreadsheet size={18} />
            <b>{header.name}</b>
            {sheet && (
              <span>
                {asText(sheet.rows.length)} 行 × {sheet.headers.length} 列
              </span>
            )}
            {draft.dataset && (
              <span>
                来自 {draft.dataset.title} v{draft.dataset.rev}
              </span>
            )}
            <span className="dl-space" />
            {run ? (
              <span>
                {draft.layer} · {resultLabel(item)}
              </span>
            ) : (
              <Select
                value={draft.layer}
                aria-label="数据层级"
                onChange={(e) => setDraft({ ...draft, layer: e.target.value })}
              >
                {layers.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            )}
            {header.hash && !restricted && (
              <button
                type="button"
                className="btn"
                onClick={download}
                disabled={busy}
              >
                <Download size={15} />
                原件
              </button>
            )}
          </div>
          {header.hash && (
            <details>
              <summary>来源与运行信息</summary>
              <div>
                SHA-256　{header.hash}
                {suffix(header)}
              </div>
              {run && (
                <>
                  <div>{why(item)}</div>
                  <div>
                    运行　{item.id} · {prettyTime(run.timestamp)}
                  </div>
                  <div>{headings(p, run.headers)}</div>
                  {run.parent && <div>上次运行　{run.parent}</div>}
                  <div>
                    算法版本 {run.engine} · 复算核对汇总、图点与质控
                  </div>
                </>
              )}
            </details>
          )}
          {draft.dataset && <details>
            <summary>沿用来源设置 · 已排除 {Object.keys(p.excluded).length} 行
              {draft.expected && " · 含预期名单"}</summary>
            {Object.entries(p.excluded).map(([line, text]) => <div key={line}>原行 {line} · {text}</div>)}
            {!run && <p>在映射与质控中筛选「手动排除」，逐条核对后可填写依据恢复。预期名单可在「匹配检查」中编辑。</p>}
          </details>}
          {!!p.restored?.length && <details>
            <summary>重新纳入记录 · {p.restored.length} 次</summary>
            {p.restored.map((entry, i) => <div key={i}>
              原行 {entry.line} · 原排除依据 {entry.previous} · 恢复依据 {entry.reason} · {prettyTime(entry.at)}
            </div>)}
          </details>}
          {run?.checkedAgainst && (
            <div className={run.equal ? "dl-ok" : "dl-flag"}>
              {run.equal
                ? "本机复算与原结果一致"
                : "本机复算有差异，请核对历史版本"}
            </div>
          )}
          {run?.revised && (
            <div className="dl-flag">
              事后调整 · 相对上次运行，映射、单位或纳排规则已更改。
            </div>
          )}
          {restricted && (
            <div className="dl-flag">受限材料，已停用原件和结果导出。</div>
          )}
          {exportContent && !restricted && (
            <div className="dl-flex dl-exclude">
              <span>
                {exportContent.name.endsWith(".svg")
                  ? "图中包含分组、单位、读数和样本量。"
                  : "汇总包含运行 ID、分组、单位、描述统计和已选比较。"}
                请核对分组名。
              </span>
              <button
                className="btn primary"
                type="button"
                disabled={busy}
                onClick={exportNow}
              >
                保存到本机
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => setExportContent(undefined)}
              >
                取消
              </button>
            </div>
          )}
        </section>
      )}
      {draft && (
        <>
          {trace && subset && sheet ? (
            <SourceTable
              sheet={sheet}
              plan={p}
              records={subset}
              back={() => setTrace(undefined)}
            />
          ) : (
            <>
              <div className="dl-flex dl-tabs">
                <button
                  type="button"
                  aria-pressed={tab === "map"}
                  disabled={!sheet}
                  onClick={() => setTab("map")}
                >
                  <TableProperties size={16} />
                  {run ? "原表与纳排" : "映射与质控"}
                </button>
                <button
                  type="button"
                  aria-pressed={tab === "chart"}
                  disabled={!report?.summary.used}
                  onClick={() => setTab("chart")}
                >
                  <BarChart3 size={16} />
                  {run ? "描述结果" : "分布预览"}
                </button>
                {p.id !== -1 && rows && (
                  <button
                    type="button"
                    aria-pressed={match}
                    onClick={() => setMatch(!match)}
                  >
                    <ListChecks size={16} />
                    匹配检查
                  </button>
                )}
              </div>
              {tab === "map" && sheet && !run && (
                <PlanControls sheet={sheet} plan={p} setPlan={plan} />
              )}
              {keyError && !run && (
                <div className="dl-hint">
                  {keyError} {p.value === -1 ? "也可先保存原表。" : ""}
                </div>
              )}
              {match && rows && (
                <MatchPanel
                  records={rows}
                  expected={draft.expected}
                  setExpected={(s) => setDraft({ ...draft, expected: s })}
                  close={() => setMatch(false)}
                  readOnly={!!run}
                />
              )}
              {report && (
                <Totals summary={report.summary} layer={draft.layer} />
              )}
              {report?.summary.comparison && (
                <Estimate
                  value={report.summary.comparison}
                  unit={p.unit}
                  trace={sheet ? setTrace : undefined}
                />
              )}
              {tab === "map" && sheet && (
                <SourceTable
                  sheet={sheet}
                  plan={p}
                  records={rows}
                  onEdit={run ? undefined : plan}
                />
              )}
              {tab === "chart" && report && (
                <Chart
                  summary={report.summary}
                  plan={p}
                  points={report.points}
                  trace={(lines) => {
                    if (!sheet)
                      setError("原件暂不可用，请恢复文件后查看贡献行。");
                    else setTrace(lines);
                  }}
                  onExport={run && !restricted ? exportResult : undefined}
                />
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
