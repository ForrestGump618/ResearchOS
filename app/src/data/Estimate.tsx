import type { Comparison } from "./contrast";
import { fmt } from "./engine";
export function Estimate({
  value,
  trace,
  unit,
}: {
  value: Comparison;
  trace?: (rows: number[]) => void;
  unit: string;
}) {
  if ("blocked" in value)
    return <div className="dl-hint">仅描述统计，组间比较未执行 · {value.blocked}</div>;
  const r = value.result,
    lim = Math.max(Math.abs(r.lo), Math.abs(r.hi)) * 1.12;
  const x = (v: number) => 50 + 48 * (v / lim);
  return (
    <section className="estimate">
      <header>
        <b>
          {r.groupB} − {r.groupA}
        </b>
        <small>
          {r.method}　n = {r.nB} / {r.nA}
        </small>
      </header>
      <div className="confidence">
        <div>
          <strong>{fmt(r.delta)}</strong> {unit}
          <p>
            均值差 · 95% CI [{fmt(r.lo)}, {fmt(r.hi)}]
          </p>
        </div>
        <div className="forest">
          <div
            style={{ left: x(r.lo) + "%", width: x(r.hi) - x(r.lo) + "%" }}
          />
          <i style={{ left: x(r.delta) + "%" }} />
          <span>0</span>
        </div>
        <div>
          <b>p {r.p < 1e-12 ? "< 1e−12" : "= " + fmt(r.p)}</b>
          <p>双侧 · df {fmt(r.df)}</p>
        </div>
      </div>
      <footer>
        <small>
          同组同 ID 先取均值
          {r.omitted ? " · " + r.omitted + " 项单侧数据未进入比较" : ""} ·
          未调整协变量或多重比较
        </small>
        {trace && (
          <button className="btn" onClick={() => trace(r.lines)}>
            追溯 {r.lines.length} 行
          </button>
        )}
      </footer>
    </section>
  );
}
