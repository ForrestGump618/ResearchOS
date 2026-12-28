import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Bookmark,
  BookOpenCheck,
  Search,
  RefreshCw,
  Orbit,
  ArrowDown,
  CalendarDays,
} from "lucide-react";
import { call } from "./bridge";
import { scope } from "./assistant/rules";
import type { Actions } from "./types";
import type { Item } from "./model";
import type { Paper } from "./Explore";
import { Select } from "./Select";
import { key6, read6, store6 } from "./agent/pulse";

type Row = Record<string, any>;
type Props = {
  a: Actions;
  project?: Item;
  provider: string;
  q: string;
  edit: (s: string) => void;
  details: (h: Paper) => ReactNode;
  analyze: (list: Paper[]) => void;
  existing: (h: Paper) => Item | undefined;
  narrow: boolean;
};
export const categories: Record<string, string> = {
  trial: "关键试验",
  guideline: "临床指南",
  drug_news: "新药",
  conference: "临床会议",
  research: "研究",
  commentary: "解读",
  news: "动态",
  paper: "论文",
  preprint: "预印本",
  repository: "代码",
};
const cache = new Map<string, { at: number; value: Row }>();
const channels = [
  "精选",
  "全部动态",
  "研究方向",
  "热度参考",
  "每日简报",
  "每周周报",
  "收藏",
  "信源",
];
const clinical = [
  "总览",
  "全部证据",
  "热点聚合",
  "关键试验",
  "临床指南",
  "临床会议",
  "新药与解读",
  "学科分类",
  "每周周报",
  "收藏",
  "信源",
];
export function feedPaper(r: Row, ai: boolean): Paper {
  const title = r.title_zh || r.title || r.original_title || "";
  const abstract = [
    r.original_title || r.title,
    r.summary_zh || r.key_finding,
    r.abstract,
  ]
    .filter(
      (s, i, v) => typeof s === "string" && s !== title && v.indexOf(s) === i,
    )
    .join("\n\n");
  return {
    title,
    abstract,
    year: r.published_at?.slice(0, 10) || "",
    journal: r.venue || r.organization || r.source_name || "",
    url:
      r.url ||
      (!ai && r.id
        ? "https://forrestgump618.github.io/clinical-evidence-radar/#/item/" +
          encodeURIComponent(r.id)
        : ""),
    doi: r.doi || "",
    pmid: String(r.pmid || ""),
    authors: Array.isArray(r.authors) ? r.authors.join(", ") : r.authors || "",
    type: r.item_type || "",
  };
}
function group(r: Row) {
  return (
    r.specialty_short || r.specialty_name || r.tags?.[0] || r.topic_id || "其他"
  );
}
const score = (r: Row) => Number(r.score ?? r.editorial_score ?? 0);
export function browse(
  items: Row[],
  page: string,
  front: Row,
  hot: Row,
  weekly: Row,
  stars: string[],
) {
  const lookup = new Map(items.map((r) => [r.id, r]));
  const resolve = (list: Row[]) =>
    list.map((x) => lookup.get(x.id) || x).filter((x) => x.title || x.title_zh);
  if (page === "收藏")
    return stars.map((id) => lookup.get(id)).filter((x): x is Row => !!x);
  if (page === "每周周报")
    return resolve(
      (weekly.report?.sections || []).flatMap((s: Row) => s.items || []),
    );
  if (page === "每日简报") return resolve(front.items || []);
  if (page.includes("热")) return resolve(hot.top_items || []);
  if (page === "精选" || page === "总览") {
    const lead = resolve(front.priorities || front.lead || []);
    const top = items
      .filter((r) => r.featured || (!r.featured && score(r) >= 70))
      .sort((a, b) => score(b) - score(a));
    const ordered = [...lead, ...top, ...items];
    return [...new Map(ordered.map((x) => [x.id, x])).values()].slice(0, 60);
  }
  if (page === "新药与解读")
    return items.filter((x) =>
      ["drug_news", "commentary"].includes(x.item_type),
    );
  if (["关键试验", "临床指南", "临床会议"].includes(page))
    return items.filter((x) => categories[x.item_type] === page);
  return items;
}
export function Discover({
  a,
  project: p,
  provider,
  q,
  edit,
  details,
  analyze,
  existing,
  narrow,
}: Props) {
  const ai = provider === "AI4S",
    nav = ai ? channels : clinical;
  const [page, set] = useState(q ? nav[1] : nav[0]),
    [data, put] = useState<Record<string, Row>>({}),
    [errors, warn] = useState<Record<string, string>>({}),
    [loading, wait] = useState<string[]>([]),
    [reload, refresh] = useState(0);
  const [facet, filter] = useState(""),
    [type, limit] = useState(""),
    [sort, order] = useState(""),
    [active, pick] = useState(""),
    [size, more] = useState(25);
  const saved = key6(a.ws, "favorites." + provider);
  const [stars, bookmark] = useState(() => read6<string>(saved));
  const list = useRef<HTMLDivElement>(null),
    reader = useRef<HTMLDivElement>(null);
  const locked =
    p?.restricted || localStorage.getItem("research.localOnly") === "1";
  const section =
    page === "信源"
      ? "meta"
      : page.includes("热")
        ? "hot"
        : page === "每周周报"
          ? "weekly"
          : page === nav[0] || page === "每日简报"
            ? "front"
            : "index";
  const pending = useRef(new Map<string, Promise<Row>>());
  useEffect(() => {
    let open = true;
    if (locked) return;
    for (const name of new Set(["index", section])) {
      const id = provider + "." + name,
        old = cache.get(id);
      if (old) {
        put((v) => ({ ...v, [name]: old.value }));
        if (Date.now() - old.at < 600000) continue;
      }
      wait((v) => [...v, name]);
      warn((v) => ({ ...v, [name]: "" }));
      let req = pending.current.get(name);
      if (!req) {
        req = call<Row>("explore", {
          scope: scope(p),
          provider,
          query: "",
          page: 0,
          sort: "feed/" + name,
        })
          .then((v) => {
            if (
              !v ||
              typeof v !== "object" ||
              (name === "index" && !Array.isArray(v.items || v.docs))
            )
              throw Error("栏目数据格式已变化");
            cache.set(id, { at: Date.now(), value: v });
            return v;
          })
          .finally(() => pending.current.delete(name));
        pending.current.set(name, req);
      }
      req
        .then((v) => {
          if (open) put((d) => ({ ...d, [name]: v }));
        })
        .catch((e) => {
          if (open) warn((d) => ({ ...d, [name]: String(e) }));
        })
        .finally(() => {
          if (open) wait((v) => v.filter((t) => t !== name));
        });
    }
    return () => {
      open = false;
      wait([]);
    };
  }, [provider, p?.id, p?.rev, locked, section, reload]);
  const all: Row[] = data.index?.items || data.index?.docs || [];
  const grouped = page === "学科分类" || page === "研究方向";
  const material = useMemo(
    () =>
      browse(
        all,
        page,
        data.front || {},
        data.hot || {},
        data.weekly || {},
        stars,
      ),
    [all, page, data, stars],
  );
  const facets = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of material)
      counts.set(group(r), (counts.get(group(r)) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [material]);
  const filtered = useMemo(() => {
    const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const rows = material.filter(
      (r) =>
        (!facet || group(r) === facet) &&
        (!type || type === r.item_type) &&
        (!words.length ||
          words.every((t) =>
            [
              r.title_zh,
              r.summary_zh,
              r.title,
              r.authors,
              r.venue,
              r.organization,
              r.conditions,
              r.interventions,
              r.doi,
              r.tags,
            ]
              .join(" ")
              .toLowerCase()
              .includes(t),
          )),
    );
    if (sort === "date")
      rows.sort((a, b) =>
        String(b.published_at).localeCompare(String(a.published_at)),
      );
    if (sort === "score") rows.sort((a, b) => score(b) - score(a));
    return rows;
  }, [material, q, facet, type, sort]);
  const current =
    filtered.find((t) => t.id === active) || (narrow ? undefined : filtered[0]);
  const reset = () => {
    more(25);
    pick("");
    list.current?.scrollTo(0, 0);
    reader.current?.scrollTo(0, 0);
  };
  function change(t: string) {
    set(t);
    filter("");
    limit("");
    order("");
    edit("");
    reset();
  }
  function toggle(id: string) {
    const next = stars.includes(id)
      ? stars.filter((t) => t !== id)
      : [id, ...stars].slice(0, 2000);
    store6(saved, next);
    bookmark(next);
  }
  const headline =
    page === "每周周报"
      ? data.weekly?.report?.overview
      : page === "每日简报"
        ? data.front?.overview
        : page.includes("热")
          ? data.hot?.methodology
          : "";
  const types = [...new Set(material.map((t) => t.item_type).filter(Boolean))];
  const health: Row[] = data.meta?.source_health || [];
  const error = errors[section] || errors.index;
  const article = current && details(feedPaper(current, ai));
  return (
    <section className="discover71 grow">
      <nav aria-label={provider + "栏目"}>
        {nav.map((t) => (
          <button key={t} aria-current={page === t} onClick={() => change(t)}>
            {t}
          </button>
        ))}
      </nav>
      <div className="bar7 shelf71">
        <label>
          <Search size={16} />
          <input
            aria-label="探索检索词"
            placeholder={ai ? "方向、论文、期刊" : "指南、试验、药物"}
            value={q}
            onChange={(e) => {
              if (page === nav[0] && e.target.value) set(nav[1]);
              edit(e.target.value);
              reset();
            }}
          />
        </label>
        {page !== "信源" && (
          <>
            {!grouped && (
              <Select
                aria-label="领域"
                value={facet}
                onChange={(e) => {
                  filter(e.target.value);
                  reset();
                }}
              >
                <option value="">{ai ? "研究方向" : "全部学科"}</option>
                {facets.map(([k, n]) => (
                  <option key={k} value={k}>
                    {k} · {n}
                  </option>
                ))}
              </Select>
            )}
            {types.length > 1 && (
              <Select
                aria-label="条目类型"
                value={type}
                onChange={(e) => {
                  limit(e.target.value);
                  reset();
                }}
              >
                <option value="">全部类型</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {categories[t] || t}
                  </option>
                ))}
              </Select>
            )}
            <Select
              aria-label="动态排序"
              value={sort}
              onChange={(e) => {
                order(e.target.value);
                reset();
              }}
            >
              <option value="">默认顺序</option>
              <option value="date">最新发表</option>
              <option value="score">{ai ? "编辑评分" : "证据评分"}</option>
            </Select>
            <button
              className="icon"
              aria-label="助手简报"
              title="助手简报"
              disabled={!filtered.length || locked}
              onClick={() =>
                analyze(filtered.slice(0, 4).map((t) => feedPaper(t, ai)))
              }
            >
              <Orbit size={17} />
            </button>
          </>
        )}
        <button
          className="icon"
          aria-label="刷新栏目"
          title="刷新栏目"
          disabled={!!loading.length || locked}
          onClick={() => {
            cache.delete(provider + ".index");
            cache.delete(provider + "." + section);
            refresh((n) => n + 1);
          }}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {locked ? (
        <p>当前范围已关闭外部检索</p>
      ) : (
        <>
          {!!loading.length && (
            <div
              className="searching71"
              role="progressbar"
              aria-label="加载栏目"
            />
          )}
          {error && <div role="alert">{error}</div>}
          {grouped && (
            <div className="topic71">
              {facets.map(([k, n]) => (
                <button
                  key={k}
                  aria-pressed={facet === k}
                  onClick={() => {
                    filter(k === facet ? "" : k);
                    reset();
                  }}
                >
                  {k} <b>{n}</b>
                </button>
              ))}
            </div>
          )}
          {page === "信源" ? (
            <div className="scroll grow sources71">
              <h3>方法与信源 · {health.length}</h3>
              {Object.values(data.meta?.methodology || {})
                .filter((t) => typeof t === "string")
                .map((t, i) => (
                  <p key={i}>{String(t)}</p>
                ))}
              {health
                .filter((t) =>
                  String(t.name).toLowerCase().includes(q.toLowerCase()),
                )
                .map((t, i) => (
                  <div className="bar7" key={i}>
                    <b className="grow">{t.name}</b>
                    <span>{t.level}</span>
                    <span>
                      {(
                        {
                          ok: "正常",
                          degraded: "部分更新",
                          failed: "失败",
                        } as Record<string, string>
                      )[t.status] || t.status}
                    </span>
                  </div>
                ))}
            </div>
          ) : (
            <div className="workspace71 grow">
              <section className="list71">
                <div className="bar7 digest71">
                  <b>{page}</b>
                  <span>{filtered.length} 条</span>
                  <span className="spacer" />
                  <CalendarDays size={14} />
                  {page === "每周周报"
                    ? data.weekly?.week_id
                    : page === "每日简报"
                      ? data.front?.date
                      : all[0]?.published_at?.slice(0, 10)}
                </div>
                <div className="scroll grow results7" ref={list}>
                  {typeof headline === "string" && headline && (
                    <p className="headline71">{headline}</p>
                  )}
                  {!loading.length && !error && !filtered.length && (
                    <div className="welcome7">
                      {page === "收藏" ? "暂无收藏" : "暂无匹配内容"}
                    </div>
                  )}
                  {filtered.slice(0, size).map((t, i) => {
                    const h = feedPaper(t, ai),
                      chosen = t === current;
                    return (
                      <div
                        key={t.id || i}
                        className={"hit7 " + (chosen ? "current71" : "")}
                      >
                        <button
                          className="icon star71"
                          aria-label={
                            stars.includes(t.id) ? "取消收藏" : "收藏条目"
                          }
                          aria-pressed={stars.includes(t.id)}
                          onClick={() => toggle(t.id)}
                        >
                          <Bookmark
                            size={16}
                            fill={
                              stars.includes(t.id) ? "currentColor" : "none"
                            }
                          />
                        </button>
                        <button
                          className="grow hitTitle71"
                          aria-current={chosen}
                          title={h.title}
                          aria-expanded={narrow ? chosen : undefined}
                          onClick={() => {
                            pick(narrow && chosen ? "" : t.id);
                            reader.current?.scrollTo(0, 0);
                          }}
                        >
                          <h3>{h.title}</h3>
                          <small>
                            <span className="kind71">
                              {page.includes("热")
                                ? "#" + (i + 1)
                                : categories[t.item_type] || "动态"}
                            </span>
                            <span className="crop">
                              {[group(t), h.journal || t.source_name]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                            {existing(h) && <BookOpenCheck size={14} />}
                            <time>{h.year}</time>
                            {!!score(t) && (
                              <em>
                                {ai ? "编辑" : "证据"} {score(t).toFixed(0)}
                              </em>
                            )}
                          </small>
                        </button>
                        {chosen && narrow && (
                          <div className="inline71">{article}</div>
                        )}
                      </div>
                    );
                  })}
                  {size < filtered.length && (
                    <button className="btn" onClick={() => more((n) => n + 25)}>
                      <ArrowDown size={16} />
                      更多动态
                    </button>
                  )}
                </div>
              </section>
              {!narrow && (
                <div ref={reader} className="scroll preview71">
                  {article}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
