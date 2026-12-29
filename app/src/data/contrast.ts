import type { Plan, Point, Checked } from "./engine";

export type Contrast = {
  version: "two-means-1.0";
  method: string;
  groupA: string;
  groupB: string;
  nA: number;
  nB: number;
  omitted: number;
  delta: number;
  lo: number;
  hi: number;
  se: number;
  t: number;
  df: number;
  p: number;
  lines: number[];
};
export type Comparison = { result: Contrast } | { blocked: string };
const mean = (v: number[]) => v.reduce((m, x, i) => m + (x - m) / (i + 1), 0);
const variance = (v: number[]) => {
  const m = mean(v);
  return v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1);
};
// Positive arguments only. log Gamma via Lanczos and regularized incomplete beta via Lentz.
function lg(z: number) {
  const coeff = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.50734327868691, -0.13857109526572012,
    9.984369578019572e-6, 1.5056327351493116e-7,
  ];
  let a = 0.9999999999998099;
  for (let i = 0; i < coeff.length; i++) a += coeff[i] / (z + i);
  return (
    0.9189385332046727 + (z - 0.5) * Math.log(z + 6.5) - (z + 6.5) + Math.log(a)
  );
}
function fraction(a: number, b: number, x: number) {
  const nz = (v: number) => (Math.abs(v) < 1e-280 ? 1e-280 : v);
  let c = 1,
    d = 1 / nz(1 - ((a + b) * x) / (a + 1)),
    h = d;
  for (let i = 1; i < 400; i++) {
    const j = 2 * i;
    const step = (y: number) => {
      d = 1 / nz(1 + y * d);
      c = nz(1 + y / c);
      h *= d * c;
      return d * c;
    };
    step((i * (b - i) * x) / ((a + j - 1) * (a + j)));
    const change = step((-(a + i) * (a + b + i) * x) / ((a + j) * (a + j + 1)));
    if (Math.abs(1 - change) < 1e-13) return h;
  }
  return NaN;
}
export function twoTail(t: number, df: number) {
  const a = df / 2,
    b = 0.5,
    x = df / (df + t * t);
  if (x === 0 || x === 1) return x;
  const k = Math.exp(
    lg(a + b) - lg(a) - lg(b) + a * Math.log(x) + b * Math.log1p(-x),
  );
  const p =
    x < (a + 1) / (a + b + 2)
      ? (k * fraction(a, b, x)) / a
      : 1 - (k * fraction(b, a, 1 - x)) / b;
  return Math.min(1, Math.max(0, p));
}
export function compare(
  points: Point[],
  plan: Plan,
  records: Checked[],
): Comparison {
  const groups = Array.from(new Set(points.map((x) => x.group))).sort();
  if (new Set(groups.map((g) => g.trim())).size !== groups.length)
    return { blocked: "组名仅首尾空白不同，请确认合并或更正原表。" };
  const reference = plan.referenceGroup?.trim();
  if (reference && !groups.some((g) => g.trim() === reference))
    return { blocked: "参照组未纳入，请重新选择。" };
  if (reference && groups[1]?.trim() === reference) groups.reverse();
  if (
    plan.id < 0 ||
    plan.group < 0 ||
    groups.length !== 2 ||
    !["independent", "paired"].includes(plan.design)
  )
    return { blocked: "请选择单位 ID、两个有效组，并明确独立或配对设计。" };
  if (!plan.unit.trim())
    return { blocked: "请填写读数量纲，无量纲数据可填「无量纲」。" };
  const [groupA, groupB] = groups,
    paired = plan.design === "paired";
  const x = points.filter((p) => p.group === groupA),
    y = points.filter((p) => p.group === groupB);
  const byId = new Map(y.map((p) => [p.id, p])),
    pairs = x.filter((p) => byId.has(p.id));
  if (!paired && pairs.length)
    return { blocked: "独立组共享单位 ID，请核对设计。" };
  const lines = (paired ? pairs.flatMap((r) => [r, byId.get(r.id)!]) : points)
    .flatMap((r) => r.lines)
    .sort((a, b) => a - b);
  if (plan.batch >= 0) {
    // A singleton can contribute to the descriptive table, never the paired test.
    const contributing = new Set(lines);
    const batches = new Map<string, Set<string>>();
    for (const r of records) {
      if (!contributing.has(r.line)) continue;
      if (!r.batch.trim()) return { blocked: "有效记录包含空批次，请先核对。" };
      if (!batches.has(r.batch)) batches.set(r.batch, new Set());
      batches.get(r.batch)!.add(r.group);
    }
    if (
      batches.size > 1 &&
      Array.from(batches.values()).every((x) => x.size === 1)
    )
      return { blocked: "组别与批次完全混杂，暂停比较。" };
  }
  if (paired ? pairs.length < 2 : Math.min(x.length, y.length) < 2)
    return { blocked: "至少需要两对完整单位或每组两个独立单位。" };
  const a = x.map((p) => p.value),
    b = y.map((p) => p.value),
    d = pairs.map((p) => byId.get(p.id)!.value - p.value);
  const av = variance(a) / a.length,
    bv = variance(b) / b.length;
  const delta = paired ? mean(d) : mean(b) - mean(a),
    se = paired ? Math.sqrt(variance(d) / d.length) : Math.sqrt(av + bv);
  if (!(se > 0 && Number.isFinite(se)))
    return { blocked: "标准误为零或超出范围，保留分组描述。" };
  const w = av / (av + bv);
  const df = paired
    ? d.length - 1
    : 1 / ((w * w) / (a.length - 1) + (1 - w) ** 2 / (b.length - 1));
  const t = delta / se,
    p = twoTail(t, df);
  let low = 0,
    high = 16;
  for (let i = 0; i < 53; i++) {
    const mid = (low + high) / 2;
    if (twoTail(mid, df) > 0.05) low = mid;
    else high = mid;
  }
  if (
    ![p, df, t, delta, high].every(Number.isFinite) ||
    Math.abs(twoTail(high, df) - 0.05) > 1e-7
  )
    return { blocked: "数值未收敛，请核对输入。" };
  return {
    result: {
      // Cohort eligibility is versioned by ENGINE. The t statistics are unchanged.
      version: "two-means-1.0",
      method: paired ? "配对 t 检验" : "Welch t 检验",
      groupA,
      groupB,
      nA: paired ? d.length : a.length,
      nB: paired ? d.length : b.length,
      omitted: paired ? points.length - 2 * d.length : 0,
      delta,
      lo: delta - high * se,
      hi: delta + high * se,
      se,
      t,
      df,
      p,
      lines,
    },
  };
}
export function testText(c?: Comparison) {
  if (!c) return "";
  if ("blocked" in c) return "仅描述统计，组间比较未执行 · " + c.blocked;
  const r = c.result,
    f = (n: number) => Number(n.toPrecision(5));
  return (
    r.method +
    " · " +
    r.groupB +
    " − " +
    r.groupA +
    " · n = " +
    r.nB +
    " / " +
    r.nA +
    " · 均值差 " +
    f(r.delta) +
    " · 95% CI [" +
    f(r.lo) +
    ", " +
    f(r.hi) +
    "] · 双侧 p " +
    (r.p < 1e-12 ? "< 1e-12" : "= " + f(r.p)) +
    (r.omitted ? " · 剔除单侧 " + r.omitted + " 项" : "")
  );
}
