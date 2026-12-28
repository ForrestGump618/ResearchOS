import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { Item, refOf, makeItem } from "../model";
import { storeFile } from "../bridge";
import { Select } from "../Select";
import { Sheet, readSheet } from "./engine";
import { toast } from "sonner";
export function compute8(a: string, b: string, op: string) {
  if (!a.trim() || !b.trim()) return "";
  const x = Number(a),
    y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y) || (op === "÷" && !y))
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
    [log, track] = useState<string[]>([]),
    [busy, lock] = useState(false),
    [calc, toggle] = useState(false);
  const [dirty, mark] = useState(false),
    [warn, confirm] = useState(false);
  function edit(i: number, j: number, value: string) {
    set((old) => {
      const next = old.slice();
      next[i] = [...old[i]];
      next[i][j] = value;
      return next;
    });
    mark(true);
  }
  function add() {
    const title = name.trim();
    if (!title || rows[0].includes(title)) {
      toast.error("请填写不重复的列名");
      return;
    }
    const expression =
      title + " = " + rows[0][left] + " " + op + " " + rows[0][right];
    const next = rows.map((r, i) => [
      ...r,
      i ? compute8(r[left], r[right], op) : title,
    ]);
    const missing = next.slice(1).filter((r) => !r.at(-1)).length;
    set(next);
    mark(true);
    track([...log, expression + " · 空值 " + missing]);
    field("");
    toggle(false);
  }
  async function commit() {
    if (busy) return;
    lock(true);
    try {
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
        body: log.join("\n"),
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
        <button onClick={() => toggle(!calc)}>
          <Plus />
          计算列
        </button>
        <button
          className="btn primary"
          disabled={!dirty || busy}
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
          <button onClick={add}>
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
