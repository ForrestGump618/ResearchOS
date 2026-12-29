type Output = { columns: string[]; rows: unknown[][]; inputRows: number };

// This is an upper bound, not an assumption that each group contains distinct people.
// Never replace a claimed denominator with a sum across potentially overlapping groups.
export function countConflict(text: string, output: Output) {
  const { columns, rows } = output;
  if (!rows.length) return false;
  const clean = columns.map((s) => s.toLowerCase().trim());
  const total = clean.findIndex((s) =>
    /^(?:n_total|total_n|纳入总人数|有效总人数|总人数|纳入人数)$/.test(s),
  );
  const groups = clean.flatMap((s, i) =>
    /^(?:n_[a-z0-9]+|[a-z0-9]+_n|[a-z0-9]+组人数)$/.test(s) &&
    !/(?:total|all|missing|excluded|rows|raw|input)/.test(s)
      ? [i]
      : [],
  );
  const n = clean.findIndex((s) =>
    /^(?:n|n_people|人数|有效人数|n_subjects|n_patients|n_unique)$/.test(s),
  );
  const counts =
    rows.length === 1 && groups.length >= 2
      ? groups.map((i) => rows[0][i])
      : n >= 0
        ? rows.map((r) => r[n])
        : [];
  const exact =
    total >= 0 && rows.every((r) => r[total] === rows[0][total])
      ? rows[0][total]
      : undefined;
  const valid = (v: unknown): v is number =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
  if (!valid(exact) && (!counts.length || !counts.every(valid))) return false;
  const max = counts.reduce<number>((a, b) => a + Number(b), 0);
  const conflicts = (value: number) =>
    valid(exact) ? value !== exact : value > max;
  const narrative = text
    .replace(/```[^]*?```|~~~[^]*?~~~|`[^`\n]+`/g, "")
    .replace(/\*\*/g, "");
  // Bind explicit group claims to their own output cells. A and B can overlap,
  // so these cells alone never establish the exact total.
  const byGroup = new Map<string, number>();
  const label = clean.findIndex((s) => /^(?:group|arm|分组|组别)$/.test(s));
  if (label >= 0 && n >= 0) {
    for (const row of rows) {
      const key = String(row[label]).toLowerCase().replace(/组$/, "");
      const v = row[n];
      if (byGroup.has(key)) byGroup.set(key, NaN);
      else if (valid(v)) byGroup.set(key, v);
    }
  } else if (rows.length === 1) {
    for (const i of groups) {
      const key = clean[i].replace(/^n_|_n$|组人数$/g, "");
      const v = rows[0][i];
      if (valid(v)) byGroup.set(key, v);
    }
  }
  for (const m of narrative.matchAll(
    /([a-z0-9_+-]+)\s*组\s*(?:[：:，,（(]\s*)?(?:纳入|共计?|[nN]\s*[=＝:：])?\s*(\d+)\s*(名|人|例)?/gi,
  )) {
    const expected = byGroup.get(m[1].toLowerCase());
    if (
      (m[3] || /n\s*[=＝:：]/i.test(m[0])) &&
      valid(expected) &&
      Number(m[2]) !== expected
    )
      return true;
  }
  // Bare N denotes the population only at sentence start, not after a group
  // label, exclusion reason or a subgroup qualifier.
  for (const match of narrative.matchAll(
    /(?:^|[。；;!！?？\n]|总样本量|分析总体|总人数)\s*[(（]?\s*(?:n(?:_total)?|total_n)\s*[=＝:：]\s*(\d+)(?!\d|\.\d)/gi,
  ))
    if (conflicts(Number(match[1]))) return true;
  for (const match of narrative.matchAll(
    /(?:剩余?|纳入|有效|最终|合计|共计|共|分析了|可分析|总人数)(?:为|有|计|了|共|纳入|分析|总人数|人数|样本量|患者|病人|受试者|参与者|研究对象|[=＝:：，,\s])*(\d+)\s*(?:名|人|例|(?<=[0-9])(?=[。；;，,\n]|$))/g,
  )) {
    const before =
      narrative
        .slice(Math.max(0, (match.index ?? 0) - 18), match.index)
        .split(/[。；;，,\n]/)
        .at(-1) || "";
    if (
      /(?:其中|原始|排除|缺失|未纳入|入组时|[A-Za-z0-9_+-]+组|亚组|对照组|实验组|治疗组|干预组)/.test(
        before,
      ) ||
      (before.endsWith("未") && match[0].startsWith("纳入"))
    )
      continue;
    if (!/(?:名|人|例)$/.test(match[0]) && !/人数|样本量/.test(match[0]))
      continue;
    if (
      /^(?:共|合计)/.test(match[0]) &&
      /(?:排除|缺失|未纳入|只有|其中|原始|入组)/.test(
        narrative.slice(
          Math.max(0, (match.index || 0) - 10),
          (match.index || 0) + match[0].length + 25,
        ),
      )
    )
      continue;
    const value = Number(match[1]);
    if (conflicts(value)) return true;
  }
  return false;
}

export function outputOnly(output: Output) {
  const cell = (s: unknown) =>
    String(s ?? "缺失")
      .replace(/[\\`*|<>_[\]]/g, "\\$&")
      .replace(/[\r\n]/g, " ");
  const line = (r: unknown[]) => "| " + r.map(cell).join(" | ") + " |";
  return [
    "总人数还需核对。查询返回的结果如下。",
    "",
    line(output.columns),
    line(output.columns.map(() => "---")),
    ...output.rows.map(line),
  ].join("\n");
}

// Catch a bare sum exposed as a mean. Leave ratios and other expressions alone.
export function checkAggregates(sql: string, output: Output) {
  const plain = sql.replace(/'(?:''|[^'])*'|--[^\n]*|\/\*[\s\S]*?\*\//g, " ");
  const sums = /(?:\bselect\s+|,)\s*sum\s*\(/gi;
  for (let m = sums.exec(plain); m; m = sums.exec(plain)) {
    let depth = 1,
      i = sums.lastIndex;
    for (; i < plain.length && depth; i++) {
      if (plain[i] === "(") depth++;
      if (plain[i] === ")") depth--;
    }
    const alias = /^\s+(?:as\s+)?["\x60\[]?([\w\u4e00-\u9fff]+)/i.exec(
      plain.slice(i),
    )?.[1];
    if (
      alias &&
      /^(?:mean|avg|average)(?:_|$)|_(?:mean|avg|average)$|均值|平均/i.test(
        alias,
      ) &&
      output.columns.includes(alias)
    )
      throw Error(
        alias +
          " 标成均值，但表达式直接求和。请核对分母并按要求重算各组平均值。",
      );
  }
}
