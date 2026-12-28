import { it, expect, vi, afterEach, beforeEach } from "vitest";
import { services } from "../src/agent/services";
import { groupKey } from "../src/agent/runtime";
import { prepare } from "../src/agent/engine";
import { collect, selection } from "../src/agent/intake";
import {
  levels,
  settings,
  submittedPlan,
  renderReminder,
} from "../src/agent/dsh";
import { Stream, continuation } from "../src/agent/protocol";
import { key6, sources, brief, withoutLegacy } from "../src/agent/pulse";
import { dateKey, makeItem } from "../src/model";
import { browse } from "../src/Discover";
const send = vi.hoisted(() =>
  vi.fn(async (..._args: unknown[]) => ({ content: ["ok"] })),
);
vi.mock("../src/bridge", async (original) => ({
  ...(await original<object>()),
  call: send,
}));
beforeEach(() => {
  const data = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) || null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
  vi.stubGlobal("window", { dispatchEvent: () => {} });
});
afterEach(() => {
  vi.unstubAllGlobals();
  send.mockClear();
});
it("maps installed DeepSeek efforts and compatible profiles without changing destinations", () => {
  const p = {
    name: "m",
    model: "deepseek-flash",
    budget: 8000,
    effort: "max",
    endpoint: "https://api.deepseek.com/chat/completions",
    protocol: "Chat",
  };
  expect(levels(p)).toEqual(["off", "low", "high", "max"]);
  expect(settings(p).effort).toBe("max");
  expect(settings({ ...p, endpoint: "https://example.org/api" }).effort).toBe(
    "",
  );
  expect(settings({ ...p, protocol: "Gemini" }).effort).toBe("");
});
it("keeps provider continuation out of visible and stored replies", () => {
  const stream = new Stream();
  stream.push(
    "data: " +
      JSON.stringify({
        choices: [
          {
            delta: {
              reasoning_content: "opaque",
              tool_calls: [
                {
                  function: { name: "research_index", arguments: "{}" },
                  id: "tool-1",
                  index: 0,
                },
              ],
            },
            finish_reason: "tool_calls",
          },
        ],
      }) +
      "\n",
  );
  const r = stream.finish();
  expect(JSON.stringify(r)).not.toContain("opaque");
  expect(continuation(r, "Chat", ["{}"])[0]).toHaveProperty(
    "reasoning_content",
    "opaque",
  );
  expect(JSON.stringify(continuation(r, "Ollama", ["{}"]))).not.toContain(
    "opaque",
  );
});
it("DSH plan reader validates events and retains first incomplete step", () => {
  expect(
    submittedPlan({
      type: "tool/call",
      data: { name: "workflow_plan", arguments: "{bad", callId: "a" },
    }),
  ).toBeUndefined();
  const r = renderReminder(
    [
      ...Array(25).fill({ status: "completed", content: "a".repeat(60) }),
      { status: "pending", content: "核对" },
    ],
    250,
  );
  expect(r).toContain("核对");
  expect(r.length).toBeLessThanOrEqual(250);
});
it("folder filters duplicates and config files and previews schema without table rows", async () => {
  const x = new File(["subject,score\nexample001,2"], "a.csv");
  const f = { file: x, path: "old/tables/a.csv" };
  const a = collect(
    [],
    [
      f,
      f,
      { ...f, path: "../a.csv" },
      { file: new File(["1"], "api_key.txt"), path: "api_key.txt" },
    ],
  );
  expect(a.skipped).toBe(3);
  const local = selection(a.data);
  expect(JSON.stringify(await local.preview("F1"))).not.toContain("example001");
  await expect(local.upload("F99")).rejects.toThrow();
});
it("stages project, original, task, linked schedule in the same transaction and guards repeated hashes", async () => {
  const upload = async () => ({
    path: "P/data/x.csv",
    file: { name: "x.csv", hash: "a".repeat(64), size: 22 },
  });
  const ops = [
    { name: "project_create", arguments: { title: "P" } },
    {
      name: "record_create",
      arguments: {
        title: "Data",
        project: "$1",
        projectRev: 0,
        kind: "dataset",
        attachment: "F1",
        folder: "队列",
      },
    },
    {
      name: "record_create",
      arguments: { title: "Task", kind: "task", project: "$1", projectRev: 0 },
    },
    {
      name: "task_slot",
      arguments: {
        title: "Meet",
        id: "$3",
        rev: 0,
        date: "2027-02-11",
        time: "14:00",
        endTime: "15:00",
      },
    },
  ];
  const b = await prepare(
    ops,
    [],
    undefined,
    undefined,
    undefined,
    undefined,
    upload,
  );
  expect(b.changes[1]).toMatchObject({
    tags: ["队列"],
    sourcePath: "P/data/x.csv",
    projectId: b.changes[0].id,
  });
  expect(b.changes[3].parentId).toBe(b.changes[2].id);
  await expect(
    prepare(
      [...ops, ops[1]],
      [],
      undefined,
      undefined,
      undefined,
      undefined,
      upload,
    ),
  ).rejects.toThrow(/同一原件/);
});
it("only approved MCP tools are callable and identical arguments cannot be replayed", async () => {
  const key = groupKey("A", "ports");
  localStorage.setItem(
    key,
    JSON.stringify([
      {
        name: "demo",
        endpoint: "https://example.org/mcp",
        tools: [
          { name: "run", allow: true, inputSchema: { required: ["term"] } },
          { name: "off", allow: false },
        ],
      },
    ]),
  );
  const confirm=vi.fn(async()=>undefined)
  const s = services("A", undefined, [], () => {},undefined,undefined,confirm);
  const op = {
    name: "connector_run",
    arguments: { id: "C1", input: '{"term":"example"}' },
  };
  await expect(services("A",undefined,[],()=>{}).run(op)).rejects.toThrow(/授权/)
  expect(send).not.toHaveBeenCalled()
  await expect(s.run(op)).resolves.toEqual(["ok"]);
  expect(confirm).toHaveBeenCalledTimes(1)
  await expect(s.run(op)).rejects.toThrow(/已发送/);
  await expect(
    s.run({ name: "connector_info", arguments: { id: "C2" } }),
  ).rejects.toThrow();
  localStorage.setItem(key, "[]");
  await expect(s.run(op)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});
it("deferred Dots state only appears at completion and follows a newly created project", async () => {
  const s = services("a", undefined, [], () => {});
  await s.run({ name: "memory_save", arguments: { text: "偏好周报" } });
  await s.run({
    name: "watch_publications",
    arguments: { query: "public keyword", provider: "PubMed" },
  });
  expect(localStorage.getItem(key6("a", "memory"))).toBeNull();
  s.finish("P");
  for (const key of ["memory", "radar"])
    expect(JSON.parse(localStorage.getItem(key6("a", key))!)[0].project).toBe(
      "P",
    );
  expect(sources).not.toContain("AI4S");
});
it("AI4S is removed from existing watch lists and retained in discovery", () => {
  const w = {
    project: "p",
    id: "a",
    query: "x",
    feeds: ["AI4S", "PubMed"],
    daily: true,
    hits: [],
    hidden: [],
    state: ["old", "new"],
  };
  expect(withoutLegacy(w)).toMatchObject({
    feeds: ["PubMed"],
    state: ["new"],
    daily: true,
  });
  expect(withoutLegacy({ ...w, feeds: ["AI4S"] }).daily).toBe(false);
  expect(
    browse(
      [{ id: "c", title: "A" }],
      "热度参考",
      {},
      { top_items: [{ id: "c" }] },
      {},
      [],
    )[0].title,
  ).toBe("A");
});
it("daily brief excludes deleted, archived and completed records", () => {
  const p = { ...makeItem("project", "P"), archived: true };
  const t = { ...makeItem("task", "T", p.id), dueOn: dateKey() };
  expect(brief([p, t]).due).toEqual([]);
  expect(brief([{ ...p, archived: false }, t]).due).toHaveLength(1);
});
it("keeps a permanent preference separate from a dated reminder", async () => {
  const s=services("combined",undefined,[],()=>{})
  await expect(s.run({name:"memory_save",arguments:{text:"先写编号",day:"2027-01-05"}})).rejects.toThrow()
  await expect(s.run({name:"reminder_set",arguments:{text:"核对目录"}})).rejects.toThrow()
  await s.run({name:"memory_save",arguments:{text:"先写编号"}})
  await s.run({name:"reminder_set",arguments:{text:"核对目录",day:"2027-01-05",time:"10:15"}})
  s.finish()
  const records=JSON.parse(localStorage.getItem(key6("combined","memory"))!)
  expect(records).toMatchObject([{include:false,time:"10:15"},{include:true,text:"先写编号"}])
  expect(records[1].day).toBeUndefined()
})
it("disabled dynamic tools stay disabled during the turn", async () => {
  const s = services("s", undefined, [], () => {});
  localStorage.setItem(
    groupKey("s", "blocked"),
    JSON.stringify(["skill_read"]),
  );
  await expect(
    s.run({ name: "skill_read", arguments: { name: "数据复核" } }),
  ).rejects.toThrow();
});

import {
  stagePortfolio,
  decodePortfolio,
  directoryMap,
} from "../src/agent/migration";
import { sourceTools } from "../src/agent/directory";
it("stage a complete linked plan without a model, including task range and event", async () => {
  const plan = directoryMap([
    { path: "Legacy/results/a.csv", file: { name: "a.csv", size: 15 } },
  ]);
  plan.tasks.push({
    title: "Review",
    body: "Reconcile",
    from: "2027-01-05",
    until: "2027-01-07",
    slot: { date: "2027-01-06", time: "10:00", endTime: "11:00" },
    links: [0],
  });
  const staged = await stagePortfolio(
    plan,
    [],
    new AbortController().signal,
    () => {},
  );
  expect(staged.changes).toHaveLength(4);
  const t = staged.changes.find((t) => t.kind === "task")!;
  expect(t.through).toEqual("2027-01-07");
  expect(staged.changes.find((t) => t.kind === "event")?.parentId).toEqual(
    t.id,
  );
  expect(staged.changes.every((t) => t.restricted)).toBe(true);
  plan.tasks[0].links = [10];
  expect(() => decodePortfolio(JSON.stringify(plan))).toThrow();
});
it("directory catalog omits individual filenames until search and accepts files over attachment limits", async () => {
  const rows = [{ path: "2025/figures/large.tif", size: 1024 ** 3, id: "L1" }];
  const d = sourceTools({ token: "test", name: "A", rows, skipped: 0 });
  expect(await d.run("directory_search", {})).toMatchObject({ rows });
  expect(await d.run("directory_search", { query: "*" })).toMatchObject({
    rows,
  });
  expect(await d.run("directory_search", { query: "2025 tif" })).toEqual({
    total: 1,
    rows,
  });
  await expect(d.run("directory_read", { id: "../file" })).rejects.toThrow();
});

import { Inbox } from "../src/agent/inbox";
it("interrupts an active generation and drains new instructions once in user order", async () => {
  const inbox = new Inbox();
  const cancel = vi.fn();
  const active = inbox.next(new Promise(() => {}), cancel);
  inbox.push("暂缓");
  inbox.push("仅记录笔记");
  expect(await active).toBeUndefined();
  expect(cancel).toHaveBeenCalled();
  expect(inbox.take("Responses")).toMatchObject([
    { role: "user", content: expect.stringContaining("暂缓\n仅记录笔记") },
  ]);
  expect(inbox.take("Chat")).toEqual([]);
  expect(inbox.published).toHaveLength(2);
});
it("buffers supplements while tools run, retaining protocol envelope", async () => {
  const inbox = new Inbox();
  inbox.push("增加任务");
  expect(inbox.take("Gemini")[0]).toMatchObject({
    role: "user",
    parts: [{ text: expect.stringContaining("增加任务") }],
  });
  inbox.push("补一个日程");
  expect(inbox.take("Anthropic")[0]).toMatchObject({
    role: "user",
    content: [{ type: "text", text: expect.stringContaining("补一个日程") }],
  });
  expect(() => inbox.push("x".repeat(4001))).toThrow();
});

it("uses the selected catalog entry, handles no thinking, and falls back on stale metadata", () => {
  const a = {
    name: "qa",
    model: "m1",
    endpoint: "https://example.org/v1/chat/completions",
    protocol: "Chat",
    budget: 8000,
    capabilities: {
      id: "m1",
      effort: ["medium", "low", "unknown", "low"],
      defaultEffort: "medium",
    },
  };
  expect(levels(a)).toEqual(["", "medium", "low"]);
  expect(settings(a).effort).toBe("medium");
  expect(settings(a, "").effort).toBe("");
  expect(levels({ ...a, model: "m2" })).toEqual([]);
  expect(settings({ ...a, model: "m2", effort: "medium" }).effort).toBe("");
  expect(
    levels({
      ...a,
      model: "gpt-5.2",
      capabilities: { id: "gpt-5.2", effort: [] },
    }),
  ).toEqual([]);
  expect(levels({ ...a, model: "gpt-5.2" })).toContain("xhigh");
  expect(levels({ ...a, model: "gpt-oss:20b", protocol: "Ollama" })).toEqual([
    "",
    "low",
    "medium",
    "high",
  ]);
});
