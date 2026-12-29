import { compare, Comparison } from "./contrast";
import Papa from "papaparse";

/** Fixed algorithm. Raw field values never become HTML, code, formulas or object keys. */
export const ENGINE = "descriptive-1.1";
export const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 20000;
export type SourceRow = { line: number; cells: string[] };
export type Sheet = { headers: string[]; rows: SourceRow[]; notices: string[] };

export function readSheet(bytes: Uint8Array, name: string): Sheet {
  if (bytes.length > MAX_BYTES)
    throw new Error("表格超过 2 MiB，请分表或仅登记原件。");
  if (!/\.(csv|tsv)$/i.test(name)) throw new Error("请选择 CSV 或 TSV 文件。");
  let raw: string;
  try {
    raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("编码无效，请另存为 UTF-8。");
  }
  if (raw.includes("\0"))
    throw new Error("检测到二进制内容，请另存为 UTF-8 表格。");
  const rows: SourceRow[] = [];
  let last = 0,
    line = 1,
    blanks = 0;
  raw = raw.replace(/\r\n?/g, "\n");
  Papa.parse<string[]>(raw, {
    delimiter: /\.tsv$/i.test(name) ? "\t" : ",",
    newline: "\n",
    dynamicTyping: false,
    step: ({ data, errors, meta }) => {
      if (errors.length)
        throw new Error("第 " + line + " 行引号不完整，请检查原件。");
      const fragment = raw.slice(last, meta.cursor);
      last = meta.cursor;
      if (data.length > 128) throw new Error("单表最多 128 列，请精简后导入。");
      if (data.length === 1 && !data[0] && fragment.trim() === "") {
        if (fragment) blanks++;
      } else rows.push({ line, cells: data });
      if (
        rows.length > MAX_ROWS + 1 ||
        rows.length * (rows[0]?.cells.length || 1) > 300000
      )
        throw new Error("单表限 20,000 行、30 万个单元格，请分表后再导入。");
      for (const c of fragment) if (c === "\n") line++;
    },
  });
  const headers = rows.shift()?.cells;
  if (!headers || !rows.length) throw new Error("需要首行列名和至少一行数据。");
  const notices: string[] = [];
  if (blanks) notices.push("跳过 " + blanks + " 个空行，保留原行号。");
  if (
    headers.some((x) => !x.trim()) ||
    new Set(headers.map((x) => x.trim())).size !== headers.length
  )
    notices.push("表头有空白或重名，请按列号核对。");
  return { headers, rows, notices };
}

export type Plan = {
  trimGroups?: boolean;
  /** Missing means unconfirmed. An empty string explicitly accepts literal IDs. */
  missingIdCodes?: string;
  restored?: { line: number; previous: string; reason: string; at: string }[];
  referenceGroup?:string;
  test?: boolean;
  value: number;
  id: number;
  group: number;
  batch: number;
  unit: string;
  design: "unknown" | "paired" | "independent";
  excluded: Record<string, string>;
};
export const suggestedMissingIDs = "NA,N/A,NAN,NULL,MISSING,缺失,未知";
export function missingIDs(p: Plan) {
  return new Set((p.missingIdCodes ?? suggestedMissingIDs)
    .split(/[,，;；\n]/).map((v) => v.trim().toUpperCase()).filter(Boolean));
}
export const groupValue = (raw: string, p: Plan) => p.trimGroups ? raw.trim() : raw;
export const groupLabel = (s: string) => s.replace(/^\s+|\s+$/gu, (space) => "␣".repeat(space.length));

export function inheritLab(lab: { plan: Plan; expected?: string; layer?: string }) {
  return {
    plan: structuredClone({ ...lab.plan, excluded: lab.plan.excluded || {} }),
    expected: lab.expected ?? "",
    layer: lab.layer || "来源待核对",
  };
}

export function restoreLine(plan: Plan, line: number, reason: string): Plan {
  const previous = plan.excluded[line];
  if (!previous || !reason.trim()) throw Error("请核对排除记录并填写重新纳入依据");
  const excluded = { ...plan.excluded };
  delete excluded[line];
  return { ...plan, excluded, restored: [
    ...(plan.restored || []), { line, previous, reason: reason.trim(), at: new Date().toISOString() },
  ] };
}
export const emptyPlan: Plan = {
  value: -1,
  id: -1,
  group: -1,
  batch: -1,
  unit: "",
  design: "unknown",
  excluded: {},
};
export const colTitle = (sheet: Sheet, i: number) =>
  i + 1 + " · " + (sheet.headers[i]?.trim() || "未命名");
export function validate(sheet: Sheet, p: Plan) {
  if (p.value === -1) return "请先指定数值列。";
  const columns = [p.value, p.id, p.group, p.batch].filter((i) => i !== -1);
  if (
    columns.some(
      (i) => !Number.isInteger(i) || i < 0 || i >= sheet.headers.length,
    )
  )
    return "列名已变化，请重新核对。";
  if (new Set(columns).size !== columns.length)
    return "数值、独立单位、分组与批次请分别选列。";
  return "";
}

export function numeric(raw: string): { value: number | null; issue: string } {
  const s = raw.trim();
  if (!s) return { value: null, issue: "空白" };
  if (/^(?:n\/?a|nan|null|missing|缺失)$/i.test(s))
    return { value: null, issue: "缺失标记" };
  if (/^(?:nd|undetermined|not detected|未检出)$/i.test(s))
    return { value: null, issue: "未检出" };
  if (/^[<>≤≥]|^(?:blq|bloq|bql|低于定量限)/i.test(s))
    return { value: null, issue: "限值标记" };
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s))
    return { value: null, issue: "非纯数值" };
  const value = Number(s);
  if (
    !Number.isFinite(value) ||
    Math.abs(value) > 1e145 ||
    (value === 0 && /[1-9]/.test(s.split(/e/i)[0]))
  )
    return { value: null, issue: "超出计算范围" };
  return { value, issue: "" };
}
export type Checked = SourceRow & {
  value: number | null;
  group: string;
  id: string;
  batch: string;
  issue: string;
  reason: string;
};
export type Stat = {
  group: string;
  rows: number;
  n: number | null;
  mean: number;
  sd: number | null;
  median: number;
  min: number;
  max: number;
};
export type Summary = {
  comparison?: Comparison;
  stats: Stat[];
  total: number;
  used: number;
  units: number | null;
  excluded: number;
  invalid: number;
  warnings: string[];
  paired: number | null;
};
export type Point = {
  value: number;
  group: string;
  id: string;
  lines: number[];
};
export type Review = { records: Checked[]; points: Point[]; summary: Summary };
function average(xs: number[]) {
  // Neumaier summation avoids losing a small value between large terms.
  let sum = 0,
    carry = 0;
  for (const x of xs) {
    const next = sum + x;
    carry += Math.abs(sum) >= Math.abs(x) ? sum - next + x : x - next + sum;
    sum = next;
  }
  return (sum + carry) / xs.length;
}

/** For unconfirmed units use observations only. With ID, average repeats inside
 * each (ID,group) before equal-weight description. Do not fit any model. */
export function review(sheet: Sheet, p: Plan): Review {
  const error = validate(sheet, p);
  if (error) throw new Error(error);
  const warnings = [...sheet.notices];
  const missingCodes = missingIDs(p);
  let pendingIds = 0;
  const units = new Map<string, Set<string>>();
  const batches = new Map<string, Set<string>>();
  const groups = new Map<string, Map<string, Checked[]>>();
  let missingBatch = 0,
    missingIds = 0,
    excluded = 0,
    invalid = 0;
  const records: Checked[] = sheet.rows.map(({ line, cells }) => {
    const id = cells[p.id] ?? "";
    const group = p.group === -1 ? "全部" : groupValue(cells[p.group] ?? "", p);
    const batch = cells[p.batch] ?? "";
    const measure = numeric(cells[p.value] ?? "");
    const reason = p.excluded[line] || "";
    const issues: string[] = [];
    if (cells.length !== sheet.headers.length) issues.push("列数不符");
    if (measure.issue) issues.push(measure.issue);
    if (!group.trim()) issues.push("未分组");
    const marker = missingCodes.has(id.trim().toUpperCase());
    if (p.id !== -1 && (!id.trim() || marker)) {
      if (!reason && marker && p.missingIdCodes === undefined) pendingIds++;
      issues.push("单位 ID 缺失");
      missingIds++;
    }
    const record = {
      line,
      cells,
      id,
      group,
      batch,
      ...measure,
      issue: issues.join("、"),
      reason,
    };
    if (reason) excluded++;
    else if (issues.length) invalid++;
    else {
      if (p.batch !== -1) {
        if (!batch.trim()) missingBatch++;
        else {
          if (!batches.has(batch)) batches.set(batch, new Set());
          batches.get(batch)!.add(group);
        }
      }
      if (p.id !== -1) {
        if (!units.has(id)) units.set(id, new Set());
        units.get(id)!.add(group);
      }
      const key = p.id === -1 ? String(line) : id;
      if (!groups.has(group)) groups.set(group, new Map());
      const map = groups.get(group)!;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(record);
    }
    return record;
  });
  const points: Point[] = [],
    stats: Stat[] = [];
  for (const [group, map] of groups) {
    const values: number[] = [];
    let rows = 0;
    for (const contributors of map.values()) {
      const value = average(contributors.map((x) => x.value!));
      rows += contributors.length;
      values.push(value);
      points.push({
        value,
        group,
        id: contributors[0].id,
        lines: contributors.map((x) => x.line),
      });
    }
    const n = values.length;
    const mean = average(values);
    values.sort((a, b) => a - b);
    stats.push({
      group,
      rows,
      n: p.id === -1 ? null : n,
      mean,
      sd:
        n <= 1
          ? null
          : Math.sqrt(
              values.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1),
            ),
      median: (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2,
      min: values[0],
      max: values[n - 1],
    });
  }
  let paired: number | null = null;
  const used = records.length - excluded - invalid;
  if (!p.unit.trim()) warnings.push("量纲未知，请核对各行单位是否一致。");
  if (p.id === -1) warnings.push("独立单位未确认，仅按观测行描述。");
  if (missingIds) warnings.push(missingIds + " 行缺少单位 ID，未纳入。");
  if (pendingIds) warnings.push(pendingIds + " 行含疑似缺失编码，暂不纳入，请确认单位 ID 规则。");
  if (new Set([...groups.keys()].map((s) => s.trim())).size < groups.size)
    warnings.push("组名仅首尾空白不同，当前分开描述，请核对映射。");
  if (used > points.length)
    warnings.push("同组同 ID 含重复观测，先按 ID 取均值。请核对层级和时间点。");
  if (missingBatch)
    warnings.push(missingBatch + " 条有效记录缺少批次，混杂检查不完整。");
  if (
    groups.size > 1 &&
    batches.size > 1 &&
    !missingBatch &&
    [...batches.values()].every((set) => set.size === 1)
  )
    warnings.push("分组与批次完全混杂，不能分离两者的效应。");
  const overlap = [...units.values()].filter((set) => set.size > 1).length;
  if (p.design === "paired") {
    if (p.id === -1 || groups.size !== 2)
      warnings.push("配对身份不完整或有效组数不等于 2，暂停配对判断。");
    else {
      paired = overlap;
      if (paired < units.size)
        warnings.push(
          units.size - paired + " 个单位只有单侧有效值，分组描述保留单侧。",
        );
    }
  } else if (p.design === "independent" && overlap)
    warnings.push(overlap + " 个单位跨组，与独立分组冲突。");
  else if (p.design === "unknown" && groups.size > 1)
    warnings.push("配对关系未知，仅做分组描述。");
  return {
    records,
    points,
    summary: {
      stats,
      ...(p.test ? { comparison: pendingIds
        ? { blocked: "请先确认单位 ID 缺失编码，避免将不同个体误配。" }
        : compare(points, p, records) } : {}),
      total: records.length,
      used,
      units: p.id === -1 ? null : units.size,
      excluded,
      invalid,
      warnings,
      paired,
    },
  };
}

/** Exact identifiers only. Do not equate case, leading zeroes or similar names. */
export function matchList(expected: string[], rows: Checked[]) {
  const seen = new Map<string, { total: number; used: number }>();
  for (const row of rows) {
    if (!row.id.trim() || row.issue.includes("单位 ID 缺失")) continue;
    let count = seen.get(row.id);
    if (!count) {
      count = { total: 0, used: 0 };
      seen.set(row.id, count);
    }
    count.total++;
    if (!row.issue && !row.reason) count.used++;
  }
  const keys = new Set(expected.filter((x) => x.trim().length > 0));
  const matrix = [...keys].map((id) => ({
    id,
    total: seen.get(id)?.total || 0,
    used: seen.get(id)?.used || 0,
  }));
  const extra = [...seen.keys()].filter((id) => !keys.has(id));
  return {
    matrix,
    extra,
    matched: matrix.filter((x) => x.total > 0).length,
    valid: matrix.filter((x) => x.used > 0).length,
  };
}

export const statisticNames = [
  "分组",
  "纳入行",
  "单位数",
  "均值",
  "样本标准差",
  "中位数",
  "最小值",
  "最大值",
];
export const statCells = (s: Stat) => [
  s.group,
  s.rows,
  s.n,
  s.mean,
  s.sd,
  s.median,
  s.min,
  s.max,
];
function safeField(s: string) {
  return /^[\s\uFEFF]*[=+@\-\uFF1D\uFF0B\uFF0D\uFF20]/.test(s) ||
    /^[\t\r\n]/.test(s)
    ? "'" + s
    : s;
}
export function exportSummary(s: Summary, plan: Plan, runId: string) {
  const test = s.comparison;
  const r = test && "result" in test ? test.result : undefined;
  const cols = test
    ? [
        "比较",
        "差值方向",
        "均值差",
        "下限 95%",
        "上限 95%",
        "双侧 p",
        "自由度",
        "比较 nB",
        "比较 nA",
        "单侧未纳入",
      ]
    : [];
  const extra = r
    ? [
        r.method,
        r.groupB + " − " + r.groupA,
        r.delta,
        r.lo,
        r.hi,
        r.p,
        r.df,
        r.nB,
        r.nA,
        r.omitted,
      ]
    : test && "blocked" in test
      ? [test.blocked, "", "", "", "", "", "", "", "", ""]
      : [];
  const label = plan.id === -1 ? "按行" : "按组内单位均值";
  return (
    "\uFEFF" +
    Papa.unparse(
      [
        ["运行", "单位", "口径", ...statisticNames, ...cols, "完整配对数", "纳入行数", "质控剔除行", "手动排除行"],
        ...s.stats.map((row) =>
          [
            runId,
            plan.unit.trim() || "未知",
            label,
            ...statCells(row),
            ...extra,
            s.paired, s.used, s.invalid, s.excluded,
          ].map((x) => (typeof x === "string" ? safeField(x) : x)),
        ),
      ],
      { quotes: true, newline: "\r\n" },
    )
  );
}

// Number formatting belongs exclusively to the view. Values remain unrounded on disk.
export const fmt = (v: number | null) =>
  v === null ? "—" : String(Number(v.toPrecision(6)));
