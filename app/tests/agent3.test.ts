import { describe, it, expect } from "vitest";
import {
  commands,
  prepare,
  valid,
  localPlan,
  NeedChoice,
  defs,
} from "../src/agent/engine";
import { Stream, continuation } from "../src/agent/protocol";
import { makeItem } from "../src/model";
import { emptyPlan } from "../src/data/engine";
import { bibliography } from "../src/imports";
const make = (kind: string, title: string, p?: string) => ({
  ...makeItem(kind, title, p),
  rev: 1,
});
const p = make("project", "专题"),
  note = { ...make("note", "纪要", p.id), body: "整理图表" },
  task = make("task", "整理图表", p.id),
  other = make("task", "整理图表");
const db = [p, note, task, other];
const act = (name: string, v: any) => ({ name, arguments: v });
const ref = (x: { id: string; rev: number }) => ({ id: x.id, rev: x.rev });
describe("工作台", () => {
  it("96 个工具均有严格字段定义", () => {
    const names = new Set(defs.map((d) => d.function.name));
    expect(names.size).toBe(96);
    expect(names.has("project_review")).toBe(true);
    expect(names.size).toBe(defs.length);
    expect(names.has("project_forecast")).toBe(true);
    expect(names.has("task_estimate")).toBe(true);
    expect(
      defs.every((d) => d.function.parameters.additionalProperties === false),
    ).toBe(true);
  });
  it("批量新建不污染原始对象", async () => {
    const b = await prepare(
      localPlan("新建任务 核对；新建记录 说明", db),
      db,
      p,
    );
    expect(b.changes.map((t) => t.kind)).toEqual(["task", "note"]);
    expect(b.changes.every((t) => t.projectId === p.id)).toBe(true);
    expect(db).toHaveLength(4);
  });
  it("同名跨项目必须先选，项目内可解析", async () => {
    expect(() => localPlan("完成任务 整理图表", db)).toThrow(NeedChoice);
    const b = await prepare(
      localPlan("完成任务 整理图表", db, undefined, p),
      db,
      p,
    );
    expect(b.changes[0]).toMatchObject({ id: task.id, status: "done" });
    await expect(
      prepare([act("record_read", ref(other))], db, p),
    ).rejects.toThrow();
  });
  it("双写同一记录只生成一个版本，审批有时效", async () => {
    const b = await prepare(
      localPlan("纪要改名为周会；追加：本周汇总", db),
      db,
      p,
    );
    expect(b.changes).toHaveLength(1);
    expect(b.changes[0]).toMatchObject({
      title: "周会",
      body: "整理图表\n\n本周汇总",
    });
    expect(note.title).toBe("纪要");
    expect(() => valid(b, [p, { ...note, rev: 2 }])).toThrow(/来源/);
    expect(() => valid({ ...b, at: 1 }, db)).toThrow(/过期/);
  });
  it("拒绝权限标志与越界步骤", () => {
    for (const bad of [
      act("task_complete", { ...ref(task), approved: true }),
      act("exec", {}),
      act("record_create", { kind: "task", title: "X", path: "file" }),
      act("reference_add", { title: 4 }),
    ])
      expect(() => commands([bad])).toThrow();
    expect(() =>
      commands(Array(33).fill(act("workspace_overview", {}))),
    ).toThrow();
  });
  it("取消即停止", async () => {
    const c = new AbortController();
    c.abort();
    await expect(
      prepare([act("workspace_overview", {})], db, p, c.signal),
    ).rejects.toThrow();
  });
  it("排程、空档、重复和重复抑制", async () => {
    const row = {
      ...make("meeting", "小组会"),
      date: "2026-12-25",
      time: "11:00",
      endTime: "12:00",
      lead: 10,
    };
    const b = await prepare(
      [
        act("calendar_free", { date: row.date }),
        act("calendar_repeat", { ...ref(row), count: 2 }),
      ],
      [row],
    );
    expect(b.steps[0].result.windows).toEqual(["09:00–11:00", "12:00–18:00"]);
    expect(b.changes.map((t) => t.date)).toEqual(["2027-01-01", "2027-01-08"]);
    await expect(
      prepare([b.steps[1].call], [row, ...b.changes]),
    ).rejects.toThrow();
  });
  it("引用已有版本并阻止越项目来源", async () => {
    const paper = make("paper", "稿件", p.id);
    const cmd = act("evidence_link", {
      ...ref(paper),
      source: note.id,
      sourceRev: 1,
    });
    const b = await prepare([cmd], [...db, paper], p);
    expect(b.changes[0].evidence[0].id).toBe(note.id);
    expect(b.expected[note.id]).toBe(1);
    await expect(
      prepare(
        [
          act("evidence_link", {
            ...ref(paper),
            source: other.id,
            sourceRev: 1,
          }),
        ],
        [...db, paper],
      ),
    ).rejects.toThrow();
  });
  it("保存的映射运行后冻结，复算前后核对结果", async () => {
    const source = { name: "data.csv", hash: "1".repeat(64), size: 16 };
    const a = {
      ...make("analysis", "测试"),
      files: [source],
      lab: { source, plan: { ...emptyPlan, value: 1, id: 0 } },
    };
    const read = async () =>
      new TextEncoder().encode("id,x\n001,0\n002,3\n003,NA");
    const b = await prepare(
      [act("analysis_run", ref(a))],
      [a],
      undefined,
      undefined,
      undefined,
      read,
    );
    const run: import("../src/model").Item = { ...b.changes[0], rev: 1 };
    expect(run.run.summary.used).toBe(2);
    const b2 = await prepare(
      [act("analysis_replay", ref(run))],
      [a, run],
      undefined,
      undefined,
      undefined,
      read,
    );
    expect(b2.changes[0].run.equal).toBe(true);
    expect(b2.changes[0].id).not.toBe(run.id);
    await expect(
      prepare([act("record_rename", { ...ref(run), title: "X" })], [a, run]),
    ).rejects.toThrow();
  });
  it("RIS 与基础 BibTeX 重复 DOI 跳过", () => {
    const r = bibliography(
      "TY  - JOUR\nTI  - Title\nDO  - 10.100/ABC\nER  -\n@article{a,\ntitle = {B},\ndoi = {10.100/abc},\n}\n",
      [],
    );
    expect(r.result.length).toBe(1);
    expect(r.skipped).toBe(1);
  });
  it("T31 同题不同 DOI 的预印本和期刊版分别保留", () => {
    const entry = (id:string) => "TY  - JOUR\nTI  - Review\nDO  - 10.100/"+id+"\nER  -\n";
    const before = bibliography(entry("draft"), []).result;
    const after = bibliography(entry("journal"), before).result;
    expect(after).toHaveLength(1);
    expect(before[0].id).not.toBe(after[0].id);
    expect(before[0].doi).not.toBe(after[0].doi);
  });
});
describe("模型流", () => {
  it("Chat 参数跨分片并配对编号", () => {
    const stream = new Stream();
    for (const [index, part] of ['{"que', 'ry":"纪要"}'].entries()) {
      const obj = {
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: index ? undefined : "t1",
                  function: { name: index ? "" : "search", arguments: part },
                },
              ],
            },
          },
        ],
      };
      for (const c of "data: " + JSON.stringify(obj) + "\r\n\r\n")
        stream.push(c);
    }
    stream.push("data: [DONE]\n");
    const r = stream.finish();
    expect(r.calls).toEqual([act("search", { query: "纪要" })]);
    expect(continuation(r, "Chat", ["[]"])[1]).toMatchObject({
      tool_call_id: "t1",
    });
  });
  it("Ollama 原生返回及编号限制", () => {
    const s = new Stream();
    s.push(
      JSON.stringify({
        message: { tool_calls: [{ function: act("task_list", {}) }] },
        done: true,
      }),
    );
    const r = s.finish();
    expect(continuation(r, "Ollama", ["[]"])[1]).toMatchObject({
      tool_name: "task_list",
    });
    expect(() => continuation(r, "Chat", ["[]"])).toThrow();
  });
  it("断流、截断和不支持的动作不生成计划", () => {
    const s = new Stream();
    s.push('data: {"choices":[{"delta":{"content":"未完成"}}]}\n');
    expect(() => s.finish()).toThrow();
    expect(() =>
      s.push('data: {"choices":[{"finish_reason":"length"}]}\n'),
    ).toThrow();
    const b = new Stream();
    b.push(
      JSON.stringify({
        message: { tool_calls: [{ function: act("arbitrary", {}) }] },
        done: true,
      }),
    );
    expect(() => b.finish()).toThrow();
  });
});
