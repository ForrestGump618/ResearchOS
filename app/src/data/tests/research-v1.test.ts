import { describe, expect, it } from "vitest";
import { labAction } from "../../agent/lab";
import { entries, freeze, reviewPaper, type Link } from "../../evidence/record";
import { makeItem, refOf, type Item } from "../../model";
import { runFacts, runInputWarning, isResearchResult } from "../../results";
import { compactStatus, recordState } from "../../ResourceTable";
import { csv8, editsFor, recalculate } from "../Derived8";
import {
  emptyPlan, exportSummary, groupLabel, inheritLab, matchList, readSheet,
  restoreLine, review, suggestedMissingIDs, type Plan,
} from "../engine";
import { queryInput } from "../queryInput";

const encode = (s: string) => new TextEncoder().encode(s);
const table = (rows: string) => "patient_id,group,TIL_pct,batch\n" + rows;
const base: Plan = { ...emptyPlan, id: 0, group: 1, value: 2, batch: 3, unit: "%", test: true, design: "paired" };
const evaluate = (rows: string, plan: Partial<Plan> = {}) =>
  review(readSheet(encode(table(rows)), "data.csv"), { ...base, ...plan });
const pairs = "P1,A,10,X\nP1,B,80,Y\nP2,A,20,X\nP2,B,91,Y\nP3,A,25,X\nP3,B,97,Y";
const exclusions = "P1,A,10,X\nP2,A,11,X\nP3,A,12,X\nP4,B,30,X\nP5,B,31,X\nP6,B,32,X\nP7,B,-1000,X";

describe("1.0 研究数据口径", () => {
  it.each(["", "\nP4,A,21,Y"])("D01 批次仅检查完整配对的贡献行 %s", (singleton) => {
    const { summary } = evaluate(pairs + singleton);
    expect(summary.paired).toBe(3);
    expect(summary.comparison).toEqual({ blocked: expect.stringContaining("完全混杂") });
    expect(summary.stats.map((s) => s.n)).toEqual([singleton ? 4 : 3, 3]);
    const output = exportSummary(summary, base, "case");
    expect(output).toContain("完整配对数");
    expect(output).toContain("完全混杂");
    expect(output).not.toContain("0.000066");
    const item = { ...makeItem("run"), run: { summary, dataset: { id: "v", title: "原件", rev: 2 } } };
    expect(runFacts(item)).toContain("完整配对 3 对");
    expect(runFacts(item)).toContain("组间比较未执行");
    expect(runFacts(item)).toContain("原件 v2");
    expect(runInputWarning(item, [{ ...makeItem("dataset"), id: "v", rev: 3 }])).toContain("v3");
  });

  it("D01 真实批次重叠有效，单侧空批次不进入推断", () => {
    const { summary } = evaluate(pairs.replace("80,Y", "80,X") + "\nP4,A,21,");
    expect(summary.comparison).toMatchObject({ result: {
      nA: 3, nB: 3, omitted: 1, delta: 71, lines: [2, 3, 4, 5, 6, 7],
    } });
  });

  it("D02 数据复用继承排除与名单，恢复要求依据并保留历史", async () => {
    const source = { name: "study.csv", size: 165, hash: "verified" };
    const plan: Plan = { ...base, design: "independent", excluded: { 8: "坏值" } };
    const lab = { source, plan, expected: "P1\nP7", layer: "清洗表" };
    const inherited = inheritLab(lab);
    expect(inherited.expected).toBe(lab.expected);
    expect(inherited.plan).not.toBe(plan);
    expect(evaluate(exclusions, inherited.plan).summary).toMatchObject({
      used: 6, comparison: { result: { delta: 20 } },
    });
    expect(() => restoreLine(inherited.plan, 8, " ")).toThrow(/依据/);
    const next = restoreLine(inherited.plan, 8, "原始值已确认");
    expect(next.restored?.[0]).toMatchObject({ line: 8, previous: "坏值", reason: "原始值已确认" });
    expect(evaluate(exclusions, next).summary).toMatchObject({
      used: 7, comparison: { result: { delta: -237.75 } },
    });
    expect(plan.excluded[8]).toBe("坏值");
    const origin = { ...makeItem("dataset", "试验", "p"), rev: 2, files: [source], lab };
    const response = await labAction({ name: "analysis_configure", arguments: {
      valueColumn: "TIL_pct", unitColumn: "patient_id", groupColumn: "group",
      batchColumn: "batch", unit: "%", test: "比较", design: "independent",
    } }, origin, [origin], [origin], async () => encode(table(exclusions)));
    expect(response.rows?.[0].lab).toMatchObject({
      plan: { excluded: { 8: "坏值" } }, expected: "P1\nP7", dataset: { rev: 2, id: origin.id },
    });
  });

  it("D03 空 ID 排除后按有效记录报告三对", () => {
    const { summary } = evaluate("P1,A,10,X\nP1,B,15,X\nP2,A,20,X\nP2,B,27,X\nP3,A,22,X\nP3,B,28,X\n,B,29,X");
    expect(summary).toMatchObject({ paired: 3, invalid: 1, used: 6, comparison: {
      result: { nA: 3, nB: 3, lines: [2, 3, 4, 5, 6, 7] },
    } });
    expect(summary.warnings.join()).not.toContain("暂停配对");
  });

  it("D04 同名冲突阻断比较，显式去空白后仍保留原值", () => {
    const rows = "P1,A,10,X\nP2,A,11,X\nP3,A ,70,X\nP4,A ,72,X";
    const independent: Partial<Plan> = { design: "independent" };
    expect(evaluate(rows, independent).summary.comparison).toHaveProperty("blocked");
    const merged = evaluate(rows, { ...independent, trimGroups: true });
    expect(merged.summary.stats).toHaveLength(1);
    expect(merged.records[2].cells[1]).toBe("A ");
    expect(groupLabel(merged.records[2].cells[1])).toBe("A␣");
    const contrast = "P1,A ,10,X\nP2,A ,11,X\nP3,B,70,X\nP4,B,72,X";
    for (const referenceGroup of ["A", "A "]) {
      expect(evaluate(contrast, { ...independent, referenceGroup }).summary.comparison)
        .toMatchObject({ result: { groupA: "A ", delta: 60.5 } });
    }
  });

  it("D05 待确认的 NA 不产生伪配对，可明确声明合法", () => {
    const rows = "P1,A,10,X\nP1,B,15,X\nNA,A,30,X\nNA,B,37,X";
    const pending = evaluate(rows);
    expect(pending.summary).toMatchObject({ paired: 1, invalid: 2 });
    expect(pending.summary.comparison).toHaveProperty("blocked");
    expect(matchList(["P1", "NA"], pending.records).matched).toBe(1);
    expect(evaluate(rows, { missingIdCodes: suggestedMissingIDs }).summary.paired).toBe(1);
    expect(evaluate(rows, { missingIdCodes: "" }).summary.comparison)
      .toMatchObject({ result: { nA: 2, nB: 2 } });
    expect(evaluate(rows.replaceAll("NA,", ","), { missingIdCodes: "" }).summary.paired).toBe(1);
  });

  it("D06 编辑依赖列会重算整条公式链，保留原值和原行", () => {
    const sheet = readSheet(encode("x,y\n10,20"), "raw.csv");
    const formulas = [
      { column: 2, left: 0, right: 1, op: "+" },
      { column: 3, left: 2, right: 1, op: "÷" },
    ];
    const updated = recalculate(["40", "20", "30", "1.5"], formulas);
    const rows = [["x", "y", "total", "ratio"], updated];
    expect(readSheet(encode(csv8(rows)), "copy.csv").rows[0].cells).toEqual(["40", "20", "60", "3"]);
    expect(editsFor(sheet, rows)).toEqual([{ line: 2, column: 1, before: "10", after: "40" }]);
    expect(recalculate(["NA", "0"], formulas).slice(2)).toEqual(["", ""]);
  });
});

describe("D07 冻结证据", () => {
  const file = { name: "data.csv", size: 42, hash: "a".repeat(64) };
  const table = { ...makeItem("dataset", "源表", "p"), rev: 3, files: [file] };
  const note = { ...makeItem("note", "结果", "p"), rev: 1, origin: refOf(table),
    querySnapshot: { hash: file.hash, output: { rows: [[2]] }, sql: "SELECT COUNT(*) FROM cohort" } };
  const link: Link = { ...refOf(note), key: "cite1", direction: "support" };
  const paper = { ...makeItem("paper", "正文", "p"), rev: 1, body: "研究结果", evidence: [link] };
  async function snapshot(inputs: Item[]) {
    const all = [note, paper, ...inputs];
    return freeze(paper, all, await entries(paper, all, async () => []));
  }
  it("保留文件指纹和版本，原表缺失、移出、变更时仍能读笔记", async () => {
    const good = await snapshot([table]);
    expect(good.archive.resources[0].files).toEqual([file]);
    expect(good.archive.notes).toEqual([]);
    for (const inputs of [[], [{ ...table, deleted: true }], [{ ...table, projectId: "other" }], [{ ...table, files: [] }]]) {
      const frozen = await snapshot(inputs);
      expect(frozen.archive.resources[0]).toMatchObject({ missing: false, queryInput: {
        id: table.id, rev: 3, hash: file.hash, missing: true,
      } });
      expect(frozen.archive.notes.join()).toContain("复算条件不足");
      expect(queryInput(note, inputs).problem).toBeTruthy();
    }
    expect(reviewPaper(paper, [note, { ...table, rev: 4 }]).join()).toContain("v4");
    expect(good.archive.resources[0].queryInput.missing).toBe(false);
  });
  it("链接文件只保存必要描述，不含本机路径或读取令牌", async () => {
    const source = { ...table, files: [], sourceLocal: { ...file, path: "privatePath", grant: "privateGrant" } };
    const frozen = await snapshot([source]);
    expect(JSON.stringify(frozen.archive)).not.toMatch(/privatePath|privateGrant/);
    expect(queryInput(note, [{ ...source, missing10: true }]).problem).toBeTruthy();
  });
  it("U03/U04/U07 三路登记保持独立的执行、复算和审核状态", async () => {
    for (const origin of ["用户上传", "内置智能体", "外部智能体"]) {
      const external = { ...makeItem("external", "报告", "p"), rev: 1,
        trace: { origin, status: "已登记", replay: "未独立复算", review: "待科研审核", inputs: [] } };
      expect(isResearchResult(external)).toBe(true);
      expect(recordState(external)).toBe("已登记");
      expect(compactStatus(external)).toBe(origin + " · 已登记 · 未独立复算 · 待科研审核");
      const citation = { ...paper, evidence: [{ ...link, ...refOf(external) }] };
      const saved = await entries(citation, [external], async () => []);
      expect(saved[0].runFacts).toContain("待科研审核");
      expect(saved[0].runFacts).not.toContain("已冻结");
    }
  });
});
