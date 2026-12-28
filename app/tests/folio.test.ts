import { describe, it, expect } from "vitest";
import { schedule, segments, span } from "../src/timeline";
import { makeItem } from "../src/model";
import { localPlan, prepare } from "../src/agent/engine";
import { pdfAction, findPages } from "../src/pdfTools";
const row = {
  ...makeItem("task", "汇总"),
  date: "2026-12-30",
  through: "2027-01-03",
  rev: 1,
};
describe("甘特排期", () => {
  it("跨年裁切，保留完整原日期", () => {
    const visible = segments([row], "2027-01-01", 2);
    expect(visible[0]).toMatchObject({
      cutLeft: true,
      cutRight: true,
      l: 0,
      r: 2,
      start: "2026-12-30",
      end: "2027-01-03",
    });
    expect(segments([row], "2027-01-04", 3)).toHaveLength(0);
    expect(span({ ...row, deleted: true })).toBeUndefined();
  });
  it("未排期对象可以排期，锁定、已完成或倒置日期被拦截", () => {
    const empty = makeItem("task", "a");
    expect(schedule(empty, "2026-01-02", "2026-01-02", []).date).toBe(
      "2026-01-02",
    );
    for (const x of [
      { ...row, fixed: true },
      { ...row, status: "done" as const },
      { ...row, plan: { started: "2026" } },
    ])
      expect(() => schedule(x, "2027-01-01", "2027-01-04", [x])).toThrow();
    expect(() => schedule(row, "2027-02-29", "2027-03-04", [row])).toThrow();
    expect(() => schedule(row, "2027-01-08", "2027-01-04", [row])).toThrow();
  });
  it("创建后排期并查看，预览不修改库", async () => {
    const q = localPlan(
      "新建任务 复核；排期 它 2027-01-01 至 2027-01-06；查看排期",
      [],
    );
    const b = await prepare(q, []);
    expect(b.changes).toHaveLength(1);
    expect(b.changes[0].through).toBe("2027-01-06");
    expect(b.steps[2].info).toContain("2027-01-06");
  });
  it("范围和日期过滤", async () => {
    const p = makeItem("project", "A"),
      other = { ...row, projectId: p.id, id: "2" };
    const b = await prepare(localPlan("查看排期", []), [row, p, other], p);
    expect(b.steps[0].result.匹配).toBe(1);
    expect(() =>
      localPlan("排期 汇总 2027-01-31 至 2027-01-01", [row]),
    ).toThrow();
  });
});
const x = {
  ...makeItem("reference", "r"),
  rev: 1,
  files: [{ name: "sample.pdf", size: 22, hash: "orig" }],
  annotations: [
    { page: 2, kind: "highlight", quote: "note", hash: "orig" },
    { page: 3, quote: "other", hash: "h" },
  ],
};
describe("PDF 操作", () => {
  it("汇编按附件隔离，保留版本与权限", async () => {
    const b = await pdfAction(
      { name: "pdf_summary", arguments: {} },
      { ...x, restricted: true },
      [],
      async () => {
        throw Error();
      },
    );
    expect(b.rows![0].origin).toMatchObject({ rev: 1, hash: "orig" });
    expect(b.rows![0].body).not.toContain("other");
    expect(b.rows![0].restricted).toBe(true);
  });
  it("附件不唯一或摘要失效不读取原件", async () => {
    await expect(
      pdfAction(
        { name: "pdf_read", arguments: { hash: "nope", page: 2 } },
        x,
        [],
        async () => {
          throw Error();
        },
      ),
    ).rejects.toThrow("唯一");
    expect(() => localPlan("读取 r 第0页", [x])).toThrow();
  });
  it("跨空白、不区分大小写、按页命中计数，支持取消", async () => {
    const d = {
      numPages: 3,
      getPage: async (n: number) => ({
        getTextContent: async () => ({
          items: [{ str: n === 2 ? "Ab c abc" : "zero" }],
        }),
      }),
    } as any;
    const result = await findPages(d, "abc");
    expect(result.hits).toEqual([{ page: 2, count: 2, excerpt: "Ab c abc" }]);
    await expect(findPages(d, "abc", AbortSignal.abort())).rejects.toThrow();
  });
});
