import { useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Table2 } from "lucide-react";
import {
  fmt,
  groupLabel,
  statCells,
  statisticNames,
  type Plan,
  type Point,
  type Summary,
} from "./engine";

type Props = {
  plan: Plan;
  summary: Summary;
  points: Point[];
  trace: (lines: number[]) => void;
  onExport?: (svg?: string) => void;
};
const palettes = ["#171717", "#444444", "#676767", "#909090"];
const colorNames = ["墨黑", "深灰", "石灰", "浅灰"];
const GROUPS = 6;
const short = (s: string, n: number) =>
  Array.from(s).length > n
    ? Array.from(s)
        .slice(0, n - 1)
        .join("") + "…"
    : s;
const textColor = "#343434";

/** The plot uses the same immutable point set as the exported table. Visual
 * jitter spreads repeated values vertically and never moves x. */
export function Chart({ plan, summary, points, trace, onExport }: Props) {
  const [page, setPage] = useState(0);
  const [color, setColor] = useState(palettes[0]);
  const [hover, setHover] = useState<Point>();
  const svg = useRef<SVGSVGElement>(null);
  const groups = useMemo(() => {
    const byGroup = new Map<string, Point[]>();
    for (const pt of points) {
      if (!byGroup.has(pt.group)) byGroup.set(pt.group, []);
      byGroup.get(pt.group)!.push(pt);
    }
    return byGroup;
  }, [points]);
  const total = Math.ceil(summary.stats.length / GROUPS);
  const current = Math.min(Math.max(0, total - 1), page);
  const stats = summary.stats.slice(current * GROUPS, (current + 1) * GROUPS);
  const min = Math.min(...summary.stats.map((x) => x.min)),
    max = Math.max(...summary.stats.map((x) => x.max));
  const height = stats.length * 74 + 94;
  const x = (v: number) =>
    max === min ? 427 : 155 + ((v - min) / (max - min)) * 541;
  const ticks =
    max === min
      ? [min]
      : [0, 0.25, 0.5, 0.75, 1].map((t) => min + t * (max - min));
  const axis = (v: number) =>
    new Set(ticks.map(fmt)).size === ticks.length ? fmt(v) : String(v);
  const label = plan.id === -1 ? "观测值" : "单位均值";
  const open = (group: string) =>
    trace(groups.get(group)!.flatMap((p) => p.lines));
  function saveSVG() {
    if (!svg.current || !onExport) return;
    const clone = svg.current.cloneNode(true) as SVGSVGElement;
    for (const el of clone.querySelectorAll("title")) el.remove();
    for (const el of clone.querySelectorAll("[tabindex],[role]")) {
      el.removeAttribute("aria-label");
      el.removeAttribute("role");
      el.removeAttribute("tabindex");
    }
    onExport(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        new XMLSerializer().serializeToString(clone),
    );
  }
  if (!summary.stats.length) return <p>没有符合纳入条件的读数。</p>;
  const graphOK =
    points.length <= 3000 && new Set(ticks.map(fmt)).size === ticks.length;
  return (
    <section className="dl-block">
      <div className="dl-flex">
        <b>{label}分布</b>
        <span>{plan.unit.trim() || "单位未知"}</span>
        {graphOK && (
          <div className="dl-palette">
            <span>图色 · {colorNames[palettes.indexOf(color)]}</span>
            {palettes.map((c, i) => (
              <button
                key={c}
                type="button"
                aria-label={"图色" + colorNames[i]}
                aria-pressed={color === c}
                className="dl-swatch"
                onClick={() => setColor(c)}
              ><span style={{ background: c }} /></button>
            ))}
          </div>
        )}
        <span className="dl-space" />
        {total > 1 && (
          <span className="dl-pagination">
            <button
              type="button"
              className="icon dl-icon"
              disabled={!current}
              onClick={() => {
                setPage(current - 1);
                setHover(undefined);
              }}
              aria-label="上页分组"
            >
              <ChevronLeft size={16} />
            </button>
            {current + 1} / {total}
            <button
              type="button"
              className="icon dl-icon"
              disabled={current + 1 >= total}
              onClick={() => {
                setPage(current + 1);
                setHover(undefined);
              }}
              aria-label="下页分组"
            >
              <ChevronRight size={16} />
            </button>
          </span>
        )}
        {onExport && (
          <>
            {graphOK && (
              <button type="button" className="btn" onClick={saveSVG}>
                <Download size={16} />
                本页 SVG
              </button>
            )}
            <button type="button" className="btn" onClick={() => onExport()}>
              <Table2 size={16} />
              汇总 CSV
            </button>
          </>
        )}
      </div>
      {graphOK ? (
        <>
          <div className="dl-scroll dl-graph">
            <svg
              ref={svg}
              width="755"
              height={height}
              viewBox={"0 0 755 " + height}
              fontFamily="Arial, sans-serif"
              fontSize={14}
              fill={textColor}
              role="group"
              aria-label={label + "分布，选择图点或分组回查来源"}
            >
              <rect width="755" height={height} fill="white" />
              <text x={12} y={24}>
                {label} ({short(plan.unit.trim() || "单位未知", 24)})
              </text>
              <circle cx={452} cy={19} r={4} fill={color} />
              <text x={464} y={24}>
                {label}
              </text>
              <path d="M 545 10 V 27" stroke={textColor} strokeWidth={2.5} />
              <text x={555} y={24}>
                组均值
              </text>
              <text x={735} y={24} textAnchor="end">
                纳入 {summary.used} / {summary.total} 行
              </text>
              {ticks.map((v) => (
                <g key={v}>
                  <line
                    x1={x(v)}
                    x2={x(v)}
                    y1={39}
                    y2={height - 42}
                    stroke="#dcdcdc"
                    strokeDasharray="2 4"
                  />
                  <text x={x(v)} y={height - 17} textAnchor="middle">
                    {axis(v)}
                  </text>
                </g>
              ))}
              {stats.map((s, i) => {
                const y = i * 74 + 71;
                const pts = groups.get(s.group)!;
                return (
                  <g key={s.group}>
                    <text x={12} y={y - 4}>
                      {short(groupLabel(s.group), 9)}
                    </text>
                    <text x={12} y={y + 15} fill="#656565" fontSize="13">
                      {s.n == null ? s.rows + " 行" : "n = " + s.n}
                    </text>
                    <line x1={155} x2={696} y1={y} y2={y} stroke="#ededed" />
                    {pts.map((pt, j) => {
                      const text =
                        groupLabel(pt.group) +
                        " · " +
                        (pt.id || "原行 " + pt.lines[0]) +
                        " · " +
                        fmt(pt.value);
                      return (
                        <circle
                          key={pt.lines[0]}
                          cx={x(pt.value)}
                          cy={
                            y +
                            (pts.length === 1 ? 0 : (((j * 5) % 9) - 4) * 4.1)
                          }
                          r={pts.length > 100 ? 3 : 5}
                          fill={color}
                          stroke="white"
                          strokeWidth=".75"
                          fillOpacity=".78"
                          role="button"
                          tabIndex={0}
                          aria-label={text + "，查看贡献行"}
                          onFocus={() => setHover(pt)}
                          onBlur={() => setHover(undefined)}
                          onMouseEnter={() => setHover(pt)}
                          onMouseLeave={() => setHover(undefined)}
                          onClick={() => trace(pt.lines)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              trace(pt.lines);
                            }
                          }}
                        >
                          <title>{text}</title>
                        </circle>
                      );
                    })}
                    <line
                      x1={x(s.mean)}
                      x2={x(s.mean)}
                      y1={y - 23}
                      y2={y + 23}
                      stroke={textColor}
                      strokeWidth="2.4"
                      pointerEvents="none"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="dl-hint">
            {hover ? (
              <>
                {groupLabel(hover.group)} · {hover.id && <>单位 {hover.id} · </>}
                {fmt(hover.value)} {plan.unit} · {hover.lines.length} 条贡献行
              </>
            ) : (
              "点选读数或分组追溯原行"
            )}
          </div>
        </>
      ) : (
        <p className="dl-faint">
          {points.length > 3000 ? "超过 3,000 个图点" : "坐标显示精度不足"}
          ，以完整统计表呈现。
        </p>
      )}
      <div className="dl-scroll">
        <table className="dl-stats">
          <thead>
            <tr>
              {statisticNames.map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.group}>
                {statCells(s).map((v, i) => (
                  <td key={i} title={v === null ? "未定义" : String(v)}>
                    {typeof v === "string" ? (
                      <button type="button" onClick={() => open(s.group)}>
                        {groupLabel(v)}
                      </button>
                    ) : (
                      fmt(v)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>{summary.comparison && "result" in summary.comparison
          ? "分组描述 · 统计口径"
          : "仅描述统计 · 统计口径"}</summary>
        <div>均值与中位数基于{label}。样本标准差在少于两项时留空。
          {summary.comparison && "result" in summary.comparison
            ? "推断结果与实际纳入数见组间比较。"
            : "未做推断检验。"}
        </div>
      </details>
    </section>
  );
}
