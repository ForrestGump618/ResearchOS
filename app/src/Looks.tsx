import { useEffect, useState } from "react";
const themes: Record<string, string[]> = {
  雾白: ["#445761", "#fafbfc", "#e6eaed"],
  云霞: ["#525872", "#fffdff", "#eceafa"],
  银灰: ["#32383f", "#ffffff", "#f0f1f3"],
  岩雾: ["#486b73", "#ffffff", "#f0f1ef"],
  暖白: ["#795f4b", "#fffefa", "#f5f1ea"],
  石墨: ["#464655", "#fbfbfc", "#e9e9ed"],
  森林: ["#476856", "#fcfefb", "#ecf2ed"],
  海盐: ["#416981", "#fcfdff", "#edf3f7"],
  暮紫: ["#665b7b", "#fffefe", "#f2eff6"],
};
const defaults = {
  name: "雾白",
  paint: themes.雾白,
  mode: "浅色",
  size: 15,
  compact: false,
  still: false,
  solid: false,
  contrast: false,
  font: "系统",
};
const load = (): typeof defaults =>
  JSON.parse(localStorage.getItem("appearance2") || "null") || defaults;
function apply(v: typeof defaults) {
  const r = document.documentElement,
    s = r.style;
  r.dataset.dark = String(
    v.mode === "深色" ||
      (v.mode === "跟随系统" &&
        matchMedia("(prefers-color-scheme:dark)").matches),
  );
  r.dataset.tone = v.name;
  r.dataset.still = String(v.still);
  r.dataset.solid = String(v.solid);
  r.dataset.contrast = String(v.contrast);
  ["accent", "surface", "rail"].forEach((n, i) =>
    s.setProperty("--" + n, v.paint[i]),
  );
  s.setProperty("--row", v.compact ? "34px" : "40px");
  s.setProperty("--bodySize", v.size + "px");
  s.setProperty(
    "--face",
    v.font === "系统"
      ? "Inter,system-ui"
      : v.font === "衬线"
        ? "Georgia, Songti SC, SimSun"
        : "Consolas, monospace",
  );
}
apply(load());
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", () =>
  apply(load()),
);
export function Looks({ end }: { end: () => void }) {
  const [v, edit] = useState(load);
  useEffect(() => {
    apply(v);
    return () => apply(load());
  }, [v]);
  const patch = (x: Partial<typeof v>) => edit({ ...v, ...x });
  function group(k: "mode" | "font", items: string[]) {
    return (
      <div className="switch">
        {items.map((m) => (
          <button
            key={m}
            className={m === v[k] ? "active" : ""}
            onClick={() => patch({ [k]: m })}
          >
            {m}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="scroll looks">
      <div className="row">
        {group("mode", ["跟随系统", "浅色", "深色"])}
        <span className="spacer" />
        {group("font", ["系统", "衬线", "等宽"])}
      </div>
      <div className="row scheme">
        {Object.entries(themes).map(([name, paint]) => (
          <button
            className={v.name === name ? "hot" : ""}
            key={name}
            onClick={() => patch({ name, paint })}
          >
            <i style={{ background: paint[0] }} />
            {name}
          </button>
        ))}
      </div>
      <div className="row">
        {["强调色", "内容背景", "侧栏"].map((title, i) => (
          <label key={title}>
            {title}
            <input
              aria-label={title}
              key={v.name + i}
              defaultValue={v.paint[i]}
              maxLength={7}
              onChange={(e) => {
                const s = e.target.value;
                if (/^#[\da-f]{6}$/i.test(s))
                  patch({ paint: v.paint.map((p, j) => (i === j ? s : p)) });
              }}
            />
          </label>
        ))}
      </div>
      <label className="row">
        正文字号{" "}
        <input
          type="range"
          min={13}
          max={22}
          value={v.size}
          onChange={(e) => patch({ size: Number(e.target.value) })}
        />
        {v.size}px
      </label>
      <div className="row">
        {(["compact", "still", "solid", "contrast"] as const).map((k, i) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={v[k]}
              onChange={(e) => patch({ [k]: e.target.checked })}
            />
            {["紧凑行距", "减少动态", "关闭透明度", "高对比度"][i]}
          </label>
        ))}
      </div>
      <p style={{ fontSize: v.size, fontFamily: "var(--face)" }}>
        观察、记录与下一步计划
      </p>
      <div className="row">
        <button className="btn" onClick={() => edit(defaults)}>
          恢复默认
        </button>
        <span className="spacer" />
        <button className="btn" onClick={end}>
          取消
        </button>
        <button
          className="btn primary"
          onClick={() => {
            localStorage.setItem("appearance2", JSON.stringify(v));
            end();
          }}
        >
          保存外观
        </button>
      </div>
    </div>
  );
}
