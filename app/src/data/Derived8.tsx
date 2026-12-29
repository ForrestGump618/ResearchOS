import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { Item, refOf, makeItem } from "../model";
import { storeFile } from "../bridge";
import { Select } from "../Select";
import { Sheet, readSheet, numeric } from "./engine";
import { toast } from "sonner";
export function compute8(a: string, b: string, op: string) {
  if (!a.trim() || !b.trim()) return "";
  const x = numeric(a).value,
    y = numeric(b).value;
  if (x === null || y === null || (op === "÷" && !y))
    return "";
  const value =
    op === "+"
      ? x + y
      : op === "−"
        ? x - y
        : op === "×"
          ? x * y
          : op === "÷"
            ? x / y
            : (x + y) / 2;
  return Number.isFinite(value) ? String(value) : "";
}
export type Formula = { column: number; left: number; right: number; op: string };

// Formulas can only reference earlier columns, so one forward pass covers chains.
export function recalculate(row: string[], formulas: Formula[]) {
  const values = row.slice();
  for (const { column, left, right, op } of formulas)
    values[column] = compute8(values[left], values[right], op);
  return values;
}
export function editsFor(sheet: Sheet, rows: string[][]) {
  return sheet.rows.flatMap((source, i) => source.cells.flatMap((before, j) =>
    rows[i + 1][j] === before ? [] : [
      { line: source.line, column: j + 1, before, after: rows[i + 1][j] },
    ],
  ));
}
export function csv8(data: string[][]) {
  return data
    .map((row) => row.map((c) => '"' + c.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
}
export function Derived8({
  source,
  sheet,
  hash,
  save,
  close,
  open,
}: {
  source: Item;
  sheet: Sheet;
  hash: string;
  save: (x: Item[], msg?: string) => Promise<void>;
  close: () => void;
  open: (x: Item) => void;
}) {
  const [rows, set] = useState(() => [
      sheet.headers,
      ...sheet.rows.map((t) => t.cells),
    ]),
    [page, go] = useState(0);
  const [left, a] = useState(0),
    [right, b] = useState(Math.min(1, sheet.headers.length - 1)),
    [op, operator] = useState("−"),
    [name, field] = useState(""),
    [formulas, track] = useState<Formula[]>([]),
    [reason, setReason] = useState(""),
    [busy, lock] = useState(false),
    [calc, toggle] = useState(false);
  const [dirty, mark] = useState(false),
    [warn, confirm] = useState(false);
  const changes = editsFor(sheet, rows);
  const log = formulas.map(({ column, left, right, op }) =>
    rows[0][column] + " = " + rows[0][left] + " " + op + " " + rows[0][right] +
    " · 空值 " + rows.slice(1).filter((r) => !r[column]).length);
  function edit(i: number, j: number, value: string) {
    if (busy || j >= sheet.headers.length) return;
    set((old) => {
      const next = old.slice();
      next[i] = [...old[i]];
      next[i][j] = value;
      next[i] = recalculate(next[i], formulas);
      return next;
    });
    mark(true);
  }
  function add() {
    const title = name.trim();
    if (!title || rows[0].some((v) => v.trim() === title)) {
      toast.error("请填写不重复的列名");
      return;
    }
    const next = rows.map((r, i) => [
      ...r,
      i ? compute8(r[left], r[right], op) : title,
    ]);
    set(next);
    mark(true);
    track([...formulas, { column: rows[0].length, left, right, op }]);
    field("");
    toggle(false);
  }
  async function commit() {
    if (busy) return;
    lock(true);
    try {
      if (changes.length && !reason.trim()) throw Error("请填写修改依据");
      for (const row of rows.slice(1)) {
        const expected = recalculate(row, formulas);
        if (formulas.some((f) => row[f.column] !== expected[f.column]))
          throw Error("计算列与公式不符，请重新生成");
      }
      const file = new File([csv8(rows)], "derived.csv", { type: "text/csv" });
      const parsed = readSheet(
        new Uint8Array(await file.arrayBuffer()),
        file.name,
      );
      if (
        parsed.rows.length !== rows.length - 1 ||
        parsed.headers.length !== rows[0].length ||
        parsed.notices.length
      )
        throw Error("请核对列名、空行和行数");
      const next = {
        ...makeItem("dataset", source.title + " · 派生表", source.projectId),
        files: [await storeFile(file)],
        origin: refOf(source),
        sourceHash8: hash,
        body: [...log, ...(changes.length ? ["手动修改 " + changes.length + " 处 · " + reason.trim()] : [])].join("\n"),
        derivation: { formulas, changes, reason: reason.trim() },
        restricted: source.restricted,
      };
      await save([next], "已另存派生表");
      open(next);
    } catch (e) {
      toast.error(String(e));
    } finally {
      lock(false);
    }
  }
  const choice = (value: number, set: (n: number) => void, title: string) => (
    <Select
      aria-label={title}
      value={String(value)}
      onChange={(e) => set(Number(e.target.value))}
    >
      {rows[0].map((h, j) => (
        <option key={j} value={j}>
          {h}
        </option>
      ))}
    </Select>
  );
  return (
    <div className="derive8 stack8">
      <div className="bar8">
        <strong>编辑副本</strong>
        <span className="spacer" />
        <button disabled={busy} onClick={() => toggle(!calc)}>
          <Plus />
          计算列
        </button>
        <button
          className="btn primary"
          disabled={!dirty || busy || (!!changes.length && !reason.trim())}
          onClick={() => void commit()}
        >
          另存数据集
        </button>
        <button
          aria-label="返回分析"
          disabled={busy}
          onClick={() => (dirty ? confirm(true) : close())}
        >
          <X />
        </button>
      </div>
      {!!changes.length && <label className="bar8">修改 {changes.length} 处
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="填写本次修改依据" required maxLength={200} disabled={busy} />
      </label>}
      {!!formulas.length && <details>
        <summary>计算列只读 · 自动更新</summary>
        <div>原值变化时自动重算。非数值或除数为零时留空。</div>
      </details>}
      {warn && (
        <div className="bar8">
          放弃本次编辑？<button onClick={() => confirm(false)}>继续编辑</button>
          <button onClick={close}>放弃</button>
        </div>
      )}
      {calc && (
        <div className="bar8">
          <input
            placeholder="新列名"
            value={name}
            onChange={(e) => field(e.target.value)}
          />
          {choice(left, a, "左列")}
          <Select
            aria-label="计算"
            value={op}
            onChange={(e) => operator(e.target.value)}
          >
            {["+", "−", "×", "÷", "均值"].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
          {choice(right, b, "右列")}
          <button disabled={busy} onClick={add}>
            <Check />
            生成
          </button>
        </div>
      )}
      <div className="scroll8">
        <table>
          <thead>
            <tr>
              <th>原行</th>
              {rows[0].map((h, j) => (
                <th key={j}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 40 + 1, page * 40 + 41).map((r, i) => (
              <tr key={i}>
                <th>{sheet.rows[page * 40 + i].line}</th>
                {r.map((c, j) => (
                  <td key={j}>
                    <input
                      aria-label={
                        rows[0][j] +
                        " 第" +
                        sheet.rows[page * 40 + i].line +
                        "行"
                      }
                      value={c}
                      readOnly={j >= sheet.headers.length || busy}
                      onChange={(e) =>
                        edit(page * 40 + i + 1, j, e.target.value)
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bar8">
        {log.at(-1)}
        <span className="spacer" />
        <button disabled={!page} onClick={() => go(page - 1)}>
          <ChevronLeft />
        </button>
        {page + 1} / {Math.ceil((rows.length - 1) / 40)}
        <button
          disabled={(page + 1) * 40 >= rows.length - 1}
          onClick={() => go(page + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
