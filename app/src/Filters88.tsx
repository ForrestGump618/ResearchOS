import { useState } from "react";
import { Check, Filter, BookmarkPlus, X } from "lucide-react";
import { Pop } from "./ui";
import { Select } from "./Select";
import type { Item } from "./model";

export type Rule = { all: string[]; any: string[]; none: string[] };
export const clearTags: Rule = { all: [], any: [], none: [] };
export function matchesTags(t: Item, rule: Rule) {
  const tags = new Set<string>(t.tags || []);
  return (
    rule.all.every((k) => tags.has(k)) &&
    (!rule.any.length || rule.any.some((k) => tags.has(k))) &&
    !rule.none.some((k) => tags.has(k))
  );
}
function viewsFor(key: string) {
  const items: { name: string; rule: Rule }[] = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "[]");
    for (const view of saved)
      if (
        typeof view?.name === "string" &&
        ["all", "any", "none"].every((k) => Array.isArray(view?.rule?.[k]))
      )
        items.push(view);
  } catch {}
  return items;
}
export function LibraryFilters({
  scope,
  id,
  rule,
  change,
}: {
  scope: Item[];
  id: string;
  rule: Rule;
  change: (r: Rule) => void;
}) {
  const key = "ros.tags88." + id;
  const [views, set] = useState(() => viewsFor(key)),
    [mode, choose] = useState<keyof Rule>("all"),
    [name, edit] = useState(""),
    [q, search] = useState("");
  const save = (next: typeof views) => {
    localStorage.setItem(key, JSON.stringify(next));
    set(next);
  };
  const tags = Array.from(
    new Set<string>(
      scope.filter((t) => t.kind === "reference").flatMap((t) => t.tags || []),
    ),
  ).sort((a, b) => a.localeCompare(b, "zh"));
  const used = Object.values(rule).flat();
  if (!tags.length && !views.length && !used.length) return null;
  function toggle(tag: string) {
    const next: Rule = { all: [], any: [], none: [] };
    for (const k of Object.keys(next) as (keyof Rule)[])
      next[k] = rule[k].filter((v) => v !== tag);
    if (!rule[mode].includes(tag)) next[mode].push(tag);
    change(next);
  }
  return (
    <div className="rules88">
      <Pop
        cls="action10"
        title="按标签筛选"
        button={
          <>
            <Filter />
            标签{used.length ? " · " + used.length : ""}
          </>
        }
      >
        {() => (
          <div className="tagEditor88">
            <div className="row10">
              {(["all", "any", "none"] as const).map((k, i) => (
                <button
                  key={k}
                  aria-pressed={mode === k}
                  onClick={() => choose(k)}
                >
                  {["全部包含", "任一包含", "排除"][i]} {rule[k].length || ""}
                </button>
              ))}
            </div>
            <input
              placeholder="查找标签"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <div className="tagOptions88">
              {tags
                .filter((t) =>
                  t.toLocaleLowerCase().includes(q.toLocaleLowerCase()),
                )
                .map((t) => (
                  <button
                    key={t}
                    aria-pressed={rule[mode].includes(t)}
                    onClick={() => toggle(t)}
                  >
                    {rule[mode].includes(t) && <Check />}
                    {t}
                  </button>
                ))}
            </div>
            <form
              className="row10"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim() || !used.length) return;
                save([
                  ...views.filter((v) => v.name !== name.trim()),
                  { name: name.trim(), rule },
                ]);
                edit("");
              }}
            >
              <input
                placeholder="视图名称"
                maxLength={36}
                value={name}
                onChange={(e) => edit(e.target.value)}
              />
              <button
                type="submit"
                disabled={!name.trim() || !used.length}
                title="保存动态视图"
              >
                <BookmarkPlus />
                保存
              </button>
            </form>
          </div>
        )}
      </Pop>
      {views.map((v) => (
        <span key={v.name}>
          <button
            aria-pressed={JSON.stringify(rule) === JSON.stringify(v.rule)}
            onClick={() => change(v.rule)}
          >
            {v.name}
          </button>
          <button
            title={"删除视图 " + v.name}
            onClick={() => save(views.filter((t) => t !== v))}
          >
            <X />
          </button>
        </span>
      ))}
      {Object.entries(rule).map(([k, tags]) =>
        tags.map((t: string) => (
          <button
            key={k + t}
            onClick={() =>
              change({ ...rule, [k]: tags.filter((x: string) => x !== t) })
            }
          >
            {k === "none" ? "排除 " : k === "any" ? "或 " : "含 "}
            {t}
            <X />
          </button>
        )),
      )}
      {!!used.length && <button onClick={() => change(clearTags)}>清除</button>}
    </div>
  );
}
export function WritingFilters({
  value,
  set,
}: {
  value: string[];
  set: (v: string[]) => void;
}) {
  return (
    <div className="rules88">
      {[
        ["全部类型", "论文", "报告", "基金申请", "学位论文", "综述", "其他"],
        ["全部阶段", "起草", "内部审阅", "已投稿", "返修", "录用", "已发表"],
      ].map((opts, i) => (
        <Select
          key={i}
          aria-label={i ? "按写作阶段筛选" : "按稿件类型筛选"}
          value={value[i]}
          onChange={(e) =>
            set(i ? [value[0], e.target.value] : [e.target.value, value[1]])
          }
        >
          {opts.map((v, j) => (
            <option value={j ? v : ""} key={v}>
              {v}
            </option>
          ))}
        </Select>
      ))}
    </div>
  );
}
