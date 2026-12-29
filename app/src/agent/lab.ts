import { resultScope11 } from "./workspace11";
import {countConflict,checkAggregates} from "./counts";
import {replayQuery,readOriginal11,tables11} from "../data/replay81";
import {call as desktop} from "../bridge";
import { Item, makeItem, refOf, frozen } from "../model";
import {
  emptyPlan,
  inheritLab,
  readSheet,
  validate,
  review,
  numeric,
  fmt,
  Plan,
} from "../data/engine";
import { testText } from "../data/contrast";
import { restricted } from "../evidence/record";
import type { Call, Change } from "./actions";
const id = ["id", "rev"];
export const labTools: Record<string, [string, string[], string[]]> = {
  cohort_replay:["从分析笔记按原文件和保存的 SQL 只读复算，核对返回值。传笔记 id 和 rev",id,[]],
  cohort_query:["只读 SQLite 分析。表 cohort，列为原始字段名，类型 TEXT，缺失 NULL，先查 table_dictionary。支持 WITH、聚合、分组、窗口。最多100行",id.concat("sql"),["hash"]],
  cohort_save:["用原数据集 id、rev 运行 SQL，表 cohort。body 写目的与局限。关联批次时传 batchId，勿用批次替代数据集。只调用一次，返回 output 与 staged 后直接汇报",id.concat(["sql","title","body"]),["hash","batchId"]],
  table_dictionary: ["核对表格字段与有效值", id, ["hash"]],
  analysis_configure: [
    "从表格创建分析映射",
    id.concat("valueColumn"),
    [
      "hash",
      "title",
      "unitColumn",
      "groupColumn","referenceGroup",
      "batchColumn",
      "unit",
      "design",
      "test",
    ],
  ],
  analysis_review: ["预检分析分母与组间比较", id, []],
  analysis_report: ["从冻结结果生成分析笔记，id 为 run 而非 analysis", id, ["title"]],
  analysis_list: ["列出历次分析运行", id, []],
  analysis_rows: ["查看冻结结果的贡献行，id 为 run 的 id", id.concat("identifier"), []],
};
export const labReads = [
  "table_dictionary","cohort_query","cohort_replay",
  "analysis_review",
  "analysis_list",
  "analysis_rows",
];
export async function labAction(
  c: Call,
  x: Item,
  items: Item[],
  all: Item[],
  read: (hash: string) => Promise<Uint8Array>,
): Promise<Change> {
  const n = c.name,
    v = c.arguments;
  if (n==="cohort_replay") return {data:await replayQuery(x,items,read)};
  if (n === "analysis_list")
    return {
      data: items
        .filter((t) => t.kind === "run" && t.analysisId === x.id)
        .map((t) => ({ ...refOf(t), time: t.run?.timestamp, body: t.body })),
    };
  if (n === "analysis_rows" && x.kind === "run" && x.run) {
    const points = x.run.points.filter((p: any) => p.id === v.identifier);
    if (!points.length) throw Error("未匹配到此单位编号，请核对大小写与前导零");
    return {
      data: { file: x.run.source.name, hash: x.run.source.hash, points },
    };
  }
  if (n === "analysis_report" && x.kind === "run" && x.run) {
    const r = x.run,
      s = r.summary;
    const body = [
      "## " + x.title,
      r.source.name + " · " + r.source.hash,
      "引擎 " + r.engine + " · " + r.timestamp,
      "有效 " +
        s.used +
        " / " +
        s.total +
        " 行 · 质控剔除 " +
        s.invalid +
        " · 手动排除 " +
        s.excluded,
      "读数 " +
        r.headers[r.plan.value] +
        " · " +
        (r.plan.unit || "单位待核对") +
        " · " +
        (r.headers[r.plan.id]
          ? "按 " + r.headers[r.plan.id] + " 汇总"
          : "按行统计"),
      ...s.stats.map(
        (t: any) =>
          t.group +
          " · " +
          (t.n == null ? t.rows + " 行" : "n = " + t.n) +
          " · 均值 " +
          fmt(t.mean) +
          " · SD " +
          fmt(t.sd) +
          " · 中位数 " +
          fmt(t.median),
      ),
      testText(s.comparison),
      ...s.warnings.map((t: string) => "核对 · " + t),
    ]
      .filter(Boolean)
      .join("\n\n");
    return {
      rows: [
        {
          ...makeItem("note", v.title || x.title + " · 分析笔记", x.projectId),
          body,
          origin: refOf(x),
          restricted: restricted(x, all),
        },
      ],
    };
  }
  if (n === "analysis_review" && x.lab && !frozen(x)) {
    const { source, plan } = x.lab;
    if (!x.files?.some((f) => f.hash === source.hash))
      throw Error("源文件已变化");
    const { summary: s } = review(
      readSheet(await read(source.hash), source.name),
      plan,
    );
    return {
      data: {
        有效行: s.used,
        总行数: s.total,
        独立单位: s.units,
        完整配对: s.paired,
        排除: s.excluded,
        质控: s.invalid,
        提示: s.warnings,
        比较: testText(s.comparison),
        分组: s.stats.slice(0, 15),
      },
    };
  }
  if (!["table_dictionary","analysis_configure","cohort_query","cohort_save"].includes(n))
    throw Error("请选择相应的分析或冻结运行");
  const list = (n==="analysis_configure"?x.files:tables11(x))?.filter(
    (t) => /\.(csv|tsv)$/i.test(t.name) && (!v.hash || t.hash === v.hash),
  );
  if (list?.length !== 1) throw Error("请指定唯一的 CSV 或 TSV 附件");
  const source = list[0],
    sheet = readSheet(await readOriginal11(x,source,read), source.name);
  if(n==="cohort_query"||n==="cohort_save"){
    if(sheet.headers.some(h=>!h.trim()))throw Error("请先补全列名")
    const output=await desktop<{columns:string[],rows:unknown[][],inputRows:number}>("analyze_table",{headers:sheet.headers,rows:sheet.rows.map(t=>t.cells),sql:v.sql})
    checkAggregates(v.sql,output)
    if(n==="cohort_query")return {data:output}
    if(countConflict(v.body,output))throw Error("正文人数与结果表不符，请区分行数与人数，只在正文保留查询核实的分组人数")
    const body=[v.body,"来源 "+x.title+" · v"+Math.max(1,x.rev)+" · "+source.name+" · "+source.hash,"输入 "+output.inputRows+" 行","~~~sql",v.sql,"~~~","| "+output.columns.join(" | ")+" |","|"+output.columns.map(()=>"---").join("|")+"|",...output.rows.map(r=>"| "+r.map(t=>String(t??"缺失").replace(/[|\r\n]/g," ")).join(" | ")+" |")].join("\n")
    return {rows:[{...makeItem("note",v.title,x.projectId),tags:["分析结果"],body,origin:refOf(x),...resultScope11(x,v.batchId,items),querySnapshot:{sql:v.sql,hash:source.hash,output},restricted:restricted(x,all)}]}
  }
  if (n === "table_dictionary") {
    return {
      data: sheet.headers.map((name, i) => {
        const col = sheet.rows.map((r) => (r.cells[i] || "").trim()),
          ok = col.filter((s) => !/^$|^(na|nan|n\/a|null)$/i.test(s));
        return {
          列: i + 1,
          字段: name,
          缺失: col.length - ok.length,
          可用数值: ok.filter((s) => numeric(s).value !== null).length,
          唯一值: new Set(ok).size,
        };
      }),
    };
  }
  const column = (s?: string) => {
    if (!s) return -1;
    const names = sheet.headers
      .map((t, i) => (t.trim() === s.trim() ? i : -1))
      .filter((i) => i >= 0);
    if (/^#\d+$/.test(s) && +s.slice(1) > 0) return +s.slice(1) - 1;
    if (names.length !== 1)
      throw Error("找不到唯一列「" + s + "」，可用 #1 等列号");
    return names[0];
  };
  const design = v.design || "unknown";
  if (
    !["unknown", "independent", "paired"].includes(design) ||
    (v.test && !["比较", "仅描述"].includes(v.test))
  )
    throw Error("请核对设计和统计方法");
  const base = x.lab?.source?.hash === source.hash && x.lab.plan ? inheritLab(x.lab) : undefined;
  const plan: Plan = {
    ...emptyPlan,
    excluded: base?.plan.excluded || {},
    restored: base?.plan.restored,
    missingIdCodes: base?.plan.id === column(v.unitColumn) ? base.plan.missingIdCodes : undefined,
    trimGroups: base?.plan.group === column(v.groupColumn) ? base.plan.trimGroups : undefined,
    value: column(v.valueColumn),
    id: column(v.unitColumn),
    group: column(v.groupColumn),referenceGroup:v.referenceGroup,
    batch: column(v.batchColumn),
    unit: v.unit || "",
    design,
    test: v.test === "比较",
  };
  const err = validate(sheet, plan);
  if (err) throw Error(err);
  const { summary: s } = review(sheet, plan);
  if (!s.used) throw Error("没有有效读数，请重新核对列映射");
  return {
    rows: [
      {
        ...makeItem("analysis", v.title || x.title + " · 分析", x.projectId),
        origin: refOf(x),
        restricted: restricted(x, all),
        files: [source],
        lab: { source, plan, layer: base?.layer || "来源待核对",
          expected: plan.id === base?.plan.id ? base.expected : "",
          dataset: { id: x.id, rev: x.rev, title: x.title } },
        body:
          "来源 " +
          source.name +
          " · " +
          v.valueColumn +
          " · 有效 " +
          s.used +
          " / " +
          s.total +
          " 行\n" +
          testText(s.comparison),
      },
    ],
  };
}
