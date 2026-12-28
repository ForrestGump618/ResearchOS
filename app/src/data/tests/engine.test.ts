import { describe, it, expect } from "vitest";
import {
  emptyPlan,
  readSheet,
  review,
  matchList,
  exportSummary,
  numeric,
  validate,
  MAX_BYTES,
} from "../engine";

const parse = (s: string, n = "input.csv") =>
  readSheet(new TextEncoder().encode(s), n);
const plan = { ...emptyPlan, value: 2, id: 0, group: 1, unit: "A" };
describe("raw import", () => {
  it("keeps BOM, quoted separators, multiline record positions and blank lines distinct", () => {
    const sheet = parse(
      '\uFEFFid,g,y,note\r\n00,A,0,"a,\r\nb"\r\n\r\n01,A,NA,x\r\n',
    );
    expect(sheet.headers[0]).toBe("id");
    expect(sheet.rows.map((r) => r.line)).toEqual([2, 5]);
    expect(sheet.rows[0].cells).toEqual(["00", "A", "0", "a,\nb"]);
    expect(sheet.notices.length).toBe(1);
  });
  it("rejects malformed quotes, binary, unsupported size and encoding", () => {
    expect(() => parse('a,b\n"abc,1')).toThrow(/引号/);
    expect(() => parse("a,b\nx,\0")).toThrow(/二进制/);
    expect(() => readSheet(new Uint8Array(MAX_BYTES + 1), "bad.csv")).toThrow(
      /2 MiB/,
    );
    expect(() => readSheet(Uint8Array.from([255, 254]), "bad.csv")).toThrow(
      /UTF-8/,
    );
    expect(() => parse("a,b\nx,2", "bad.xlsx")).toThrow(/CSV/);
  });
  it("preserves duplicate headers and row widths for manual review", () => {
    const sheet = parse("id\tg\tg\nA\t1\t2\nB\t2\nC\t3\t4\t5", "t.tsv");
    const r = review(sheet, plan);
    expect(sheet.notices[0]).toContain("重名");
    expect(r.summary.used).toBe(1);
    expect(r.records[2].cells[3]).toBe("5");
    expect(r.records[2].issue).toContain("列数");
    expect(validate(sheet, { ...plan, group: 2 })).toContain("分别选列");
  });
  it("treats formulas and HTML as literal values and neutralizes spreadsheet prefixes on export", () => {
    const sheet = parse(
      "id,g,y\n__proto__,=TEST(),-2\nB,<b>x</b>,=1+1\nC, +CMD,1\nD,@abc,-1",
    );
    const { summary, records } = review(sheet, plan);
    expect(records[1].issue).toContain("非纯数值");
    const csv = exportSummary(summary, plan, "id");
    expect(csv).toContain("'=TEST()");
    expect(csv).toContain("' +CMD");
    expect(csv).toContain("'@abc");
    expect(csv).toContain('"-2"');
  });
  it("keeps true zero apart from missing, censored and undetected measurements", () => {
    expect(
      ["0", "", "ND", "<2", "NA", "0x10", "8e-1", "1e-400"].map(
        (x) => numeric(x).value,
      ),
    ).toEqual([0, null, null, null, null, null, 0.8, null]);
    expect(
      new Set(["", "ND", "<2", "NA", "0x10"].map((x) => numeric(x).issue)).size,
    ).toBe(5);
  });
});

describe("T06 T18 T19 T53 · descriptive safeguards", () => {
  it("counts independent units instead of rows and gives each unit equal weight", () => {
    const sheet = parse(
      "id,g,y,side\n001,X,1,L\n001,X,3,R\n002,X,8,L\n003,Y,7,L",
    );
    const { summary, points } = review(sheet, plan);
    expect(summary.units).toBe(3);
    expect(summary.stats[0]).toMatchObject({
      rows: 3,
      n: 2,
      mean: 5,
      median: 5,
      min: 2,
      max: 8,
    });
    expect(summary.stats[0].sd).toBeCloseTo(Math.sqrt(18), 10);
    expect(summary.stats[1].sd).toBeNull();
    expect(points[0]).toEqual({
      group: "X",
      id: "001",
      value: 2,
      lines: [2, 3],
    });
    expect(review(sheet, { ...plan, id: -1 }).summary.stats[0]).toMatchObject({
      n: null,
      mean: 4,
    });
  });
  it("identifies complete confounding, repeated cross-group IDs and incomplete pairs", () => {
    const sheet = parse("id,g,y,batch\nA,X,1,a\nA,Y,2,b\nB,X,5,c\nB,Y,ND,d");
    const paired = review(sheet, { ...plan, batch: 3, design: "paired" });
    expect(paired.summary).toMatchObject({
      paired: 1,
      used: 3,
      units: 2,
      invalid: 1,
    });
    expect(paired.summary.warnings.join("")).toContain("完全混杂");
    expect(paired.summary.warnings.join("")).toContain("单侧");
    expect(
      review(sheet, { ...plan, design: "independent" }).summary.warnings.join(
        "",
      ),
    ).toContain("跨组");
    expect(
      review(sheet, { ...plan, id: -1, design: "paired" }).summary.paired,
    ).toBeNull();
    expect(review(sheet, plan).summary.warnings.join("")).toContain(
      "配对关系未知",
    );
  });
  it("requires exact matching and separates arrival, evaluability and denominator", () => {
    const { records } = review(
      parse("id,g,y\nAA,X,0\nAa,Y,2\n01,Y,ND\n1,Y,3"),
      plan,
    );
    const m = matchList(["AA", "AA", "01", "aa", "1 "], records);
    expect(m).toMatchObject({ matched: 2, valid: 1, extra: ["Aa", "1"] });
    expect(m.matrix.length).toBe(4);
    expect(matchList([], records).matrix).toEqual([]);
  });
  it("retains reasons and the prior input for historical replays", () => {
    const sheet = parse("id,g,y\nA,X,1\nB,X,3\nC,X,-1");
    const first = review(sheet, plan);
    const next = review(sheet, { ...plan, excluded: { 3: "manual check" } });
    expect(next.summary).toMatchObject({ used: 2, excluded: 1 });
    expect(next.records[1]).toMatchObject({ value: 3, reason: "manual check" });
    expect(next.summary.stats[0].mean).toBe(0);
    expect(review(sheet, plan)).toEqual(first);
    expect(first.summary.stats[0].mean).toBe(1);
  });
});
