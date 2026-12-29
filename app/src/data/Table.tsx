import { Select } from "../Select";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCcw,
  X,
} from "lucide-react";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  colTitle,
  matchList,
  restoreLine,
  type Plan,
  type Checked,
  type Sheet,
} from "./engine";

type Props = {
  sheet: Sheet;
  plan: Plan;
  records?: Checked[];
  onEdit?: (plan: Plan) => void;
  back?: () => void;
};
const ROWS = 12;
export function SourceTable({ sheet, plan, records, onEdit, back }: Props) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<number>();
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(0);
  const list = useMemo<Checked[]>(() => {
    const q = query.toLowerCase();
    const rows =
      records ||
      sheet.rows.map((r) => ({
        ...r,
        id: "",
        value: null,
        batch: "",
        group: "",
        issue: r.cells.length !== sheet.headers.length ? "列数不符" : "",
        reason: plan.excluded[r.line] || "",
      }));
    return rows.filter(
      (r) =>
        (filter === "all" ||
          (filter === "problem"
            ? !!r.issue
            : filter === "omitted"
              ? !!r.reason
              : !r.reason && !r.issue)) &&
        (!q ||
          r.cells.some((x) => x.toLowerCase().includes(q)) ||
          String(r.line) === q),
    );
  }, [filter, query, records, sheet, plan.excluded]);
  const cols = useMemo<ColumnDef<Checked>[]>(() => {
    const count = sheet.rows.reduce(
      (max, row) => Math.max(row.cells.length, max),
      sheet.headers.length,
    );
    return [
      { id: "line", header: "原行", cell: ({ row }) => row.original.line },
      {
        id: "qc",
        header: "核对",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="dl-qccell">
              {r.issue && <span className="dl-flag">{r.issue}</span>}
              {r.reason && <span className="dl-flag">已排除 · {r.reason}</span>}
              {!r.issue && !r.reason && (records ? "纳入" : "—")}
              {onEdit && records && !r.issue && (
                <button
                  type="button"
                  onClick={() => {
                    setTarget(r.line);
                    setReason("");
                  }}
                >
                  {r.reason ? (
                    <>
                      <RotateCcw size={13} />
                      恢复
                    </>
                  ) : (
                    "排除"
                  )}
                </button>
              )}
            </div>
          );
        },
      },
      ...Array.from({ length: count }, (_, i) => ({
        id: String(i),
        header:
          i >= sheet.headers.length ? "额外列 " + (i + 1) : colTitle(sheet, i),
        cell: ({ row }: { row: { original: Checked } }) => {
          const raw = row.original.cells[i];
          return raw == null ? (
            <span className="dl-flag">缺列</span>
          ) : raw === "" ? (
            <span className="dl-faint">空</span>
          ) : (
            <span className="dl-raw" title={raw}>
              {raw}
            </span>
          );
        },
      })),
    ];
  }, [sheet, plan, onEdit, records]);
  const total = Math.max(1, Math.ceil(list.length / ROWS));
  const current = Math.min(page, total - 1);
  const table = useReactTable({
    data: list,
    columns: cols,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (r) => String(r.line),
    state: { pagination: { pageIndex: current, pageSize: ROWS } },
  });
  const legend = (key: string) => {
    const index = Number(key);
    if (index < 0) return "";
    return index === plan.value
      ? "读数"
      : index === plan.id
        ? "单位 ID"
        : index === plan.group
          ? "分组"
          : index === plan.batch
            ? "批次"
            : "";
  };
  return (
    <section className="dl-block">
      <div className="dl-flex">
        {back && (
          <button type="button" className="btn" onClick={back}>
            <ArrowLeft size={16} />
            返回结果
          </button>
        )}
        <b>
          {back ? "贡献行" : "原表"} · {list.length} 行
        </b>
        <span className="dl-space" />
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
          placeholder="查找原值或行号"
          aria-label="查找原值或行号"
        />
        {records && !back && (
          <label className="dl-inline">
            <Filter size={15} />
            <Select
              aria-label="筛选行"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">全部</option>
              <option value="problem">质控未通过</option>
              <option value="omitted">手动排除</option>
              <option value="used">纳入</option>
            </Select>
          </label>
        )}
        <span className="dl-pagination">
          <button
            type="button"
            className="icon dl-icon"
            disabled={!current}
            onClick={() => setPage(current - 1)}
            aria-label="上一页"
          >
            <ChevronLeft size={16} />
          </button>
          {current + 1} / {total}
          <button
            type="button"
            className="icon dl-icon"
            disabled={current + 1 >= total}
            onClick={() => setPage(current + 1)}
            aria-label="下一页"
          >
            <ChevronRight size={16} />
          </button>
        </span>
      </div>
      {target !== undefined && onEdit && (
        <form
          className="dl-flex dl-exclude"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) {
              onEdit(plan.excluded[target] ? restoreLine(plan, target, reason) : {
                ...plan,
                excluded: { ...plan.excluded, [target]: reason.trim() },
              });
              setTarget(undefined);
            }
          }}
        >
          <label htmlFor="dl-reason">{plan.excluded[target] ? "重新纳入" : "排除"}原行 {target}</label>
          {plan.excluded[target] && <span>原排除依据 {plan.excluded[target]} · 手动排除 {Object.keys(plan.excluded).length} → {Object.keys(plan.excluded).length - 1} 行</span>}
          <input
            id="dl-reason"
            autoFocus
            maxLength={160}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={plan.excluded[target] ? "重新纳入依据" : "排除依据"}
          />
          <button
            type="submit"
            className="btn primary"
            disabled={!reason.trim()}
          >
            {plan.excluded[target] ? "确认重新纳入" : "确认排除"}
          </button>
          <button
            type="button"
            aria-label={plan.excluded[target] ? "取消恢复" : "取消排除"}
            className="icon dl-icon"
            onClick={() => setTarget(undefined)}
          >
            <X size={16} />
          </button>
        </form>
      )}
      <div className="dl-scroll">
        <table>
          <thead>
            {table.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => (
                  <th key={h.id}>
                    {flexRender(h.column.columnDef.header, h.getContext())}
                    {legend(h.id) && <em>{legend(h.id)}</em>}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((c) => (
                  <td
                    key={c.id}
                    className={legend(c.column.id) ? "dl-picked" : ""}
                  >
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="dl-none">无匹配行</div>}
      </div>
    </section>
  );
}

export function MatchPanel({
  records,
  expected,
  setExpected,
  close,
  readOnly = false,
}: {
  records: Checked[];
  expected: string;
  setExpected: (s: string) => void;
  close: () => void;
  readOnly?: boolean;
}) {
  const [missingOnly, setMissingOnly] = useState(false);
  const raw = expected.split(/\r?\n/).filter((s) => s.trim());
  const { matrix, matched, valid, extra } = matchList(raw, records);
  const targets = missingOnly ? matrix.filter((x) => !x.used) : matrix;
  return (
    <section className="dl-block">
      <div className="dl-flex">
        <b>匹配检查</b>
        <span className="dl-faint">
          ID 精确匹配 · 已去重
        </span>
        <span className="dl-space" />
        <button
          type="button"
          className="icon dl-icon"
          aria-label="关闭匹配检查"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>
      <div className="dl-pair">
        <label>
          预期单位清单
          <textarea
            rows={6}
            readOnly={readOnly}
            placeholder={
              readOnly
                ? "本次运行未保存预期清单"
                : "每行填写一个单位 ID，保留大小写、空格和前导零"
            }
            maxLength={300000}
            value={expected}
            onChange={(e) => setExpected(e.target.value)}
          />
        </label>
        <div>
          {matrix.length > 0 ? (
            <>
              <div className="dl-flex">
                <b>
                  已到 {matched} / {matrix.length}
                </b>
                <span>
                  纳入 {valid} / {matrix.length}
                </span>
                <label className="dl-inline">
                  <input
                    type="checkbox"
                    checked={missingOnly}
                    onChange={(e) => setMissingOnly(e.target.checked)}
                  />
                  仅缺项
                </label>
              </div>
              {matrix.length !== raw.length && (
                <span className="dl-flag">
                  清单有 {raw.length - matrix.length} 条重复记录
                </span>
              )}
              <div className="dl-scroll dl-match">
                <table>
                  <thead>
                    <tr>
                      <th>单位 ID</th>
                      <th>已到行</th>
                      <th>纳入行</th>
                      <th>状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {targets.slice(0, 500).map((r) => (
                      <tr key={r.id}>
                        <td className="dl-raw">{r.id}</td>
                        <td>{r.total}</td>
                        <td>{r.used}</td>
                        <td>
                          {r.used ? "已纳入" : r.total ? "无有效读数" : "未到"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {targets.length > 500 && (
                  <span>前 500 行 · 全表汇总</span>
                )}
              </div>
              {extra.length > 0 && (
                <details>
                  <summary>清单外 {extra.length} 个单位</summary>
                  <div className="dl-raw">{extra.join("、")}</div>
                </details>
              )}
            </>
          ) : (
            <p className="dl-faint">
              {readOnly
                ? "可在原数据工作台新增清单。"
                : "填写预期清单后核对已到和有效单位。"}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
