import { it, expect, vi, afterEach } from "vitest";
import { makeItem, dateKey } from "../src/model";
import { modelAddress, diagnose, needsDeepSeekSetup, deepSeek } from "../src/agent/address";
import { prepare, localPlan } from "../src/agent/engine";
import { scheduleRows, sourceUrl, addTags } from "../src/relations";
import {
  mergeHits,
  scan,
  remember,
  key6,
  pendingMemo,
  store6,
  read6,
  fenced,
  Watch,
} from "../src/agent/pulse";
import { stamp } from "../src/agent/scheduler";
import { related } from "../src/tasks";
function storage() {
  const m = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => m.get(k),
    setItem: (k: string, v: string) => m.set(k, v),
    removeItem: (k: string) => m.delete(k),
  });
  vi.stubGlobal("window", { dispatchEvent: () => {} });
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it.each([
  ["https://api.deepseek.com", "Responses"],
  ["https://host.test/proxy/v1/", "Chat"],
  ["http://localhost:11434", "Ollama"],
  ["https://host.test/v1", "Anthropic"],
  ["https://host.test/models/demo:generateContent", "Gemini"],
  ["https://host.test/route", "Chat"],
])("按原地址发送 %s %s", (s, p) => {
  expect(modelAddress("  " + s + " ", p)).toBe(s);
  for (const protocol of ["Responses","Chat","Ollama","Anthropic","Gemini"])
    expect(modelAddress(s, protocol)).toBe(s);
  const stream = "https://host.test/run:streamGenerateContent?alt=sse";
  expect(modelAddress(stream, "Gemini")).toBe(stream);
  expect(() => modelAddress(stream, "Chat")).toThrow();
});
it("拒绝非本机 HTTP、内嵌口令与查询参数", () => {
  for (const v of [
    "https://user:pass@provider.test",
    "https://host.test/?token=x",
    "http://host.test",
    "file://a",
    "https://",
    "host.test",
    "https:///bad",
  ])
    expect(() => modelAddress(v, "Chat")).toThrow();
  expect(needsDeepSeekSetup("https://api.deepseek.com", "Responses")).toBe(true);
  expect(needsDeepSeekSetup("https://api.deepseek.com/v1/responses", "Responses")).toBe(true);
  expect(needsDeepSeekSetup(deepSeek.endpoint, deepSeek.protocol)).toBe(false);
  expect(needsDeepSeekSetup("https://api.deepseek.com.example.com", "Responses")).toBe(false);
  expect(needsDeepSeekSetup("http://localhost:8080", "Responses")).toBe(false);
  expect(diagnose("HTTP 401")).toContain("密钥");
});
it("讨论、跟进、标签、子日程、在线原件", async () => {
  const ops = localPlan(
    "新建讨论 工作例会；跟进任务：整理资料；添加标签：重点；安排日程：2027-01-15 09:00-10:00 资料核对；关联文件：数据说明 https://example.org/input",
    [],
  );
  const b = await prepare(ops, []);
  const [m, t, e, f] = b.changes;
  expect(b.changes).toHaveLength(4);
  expect(t.tags).toEqual(["重点"]);
  expect(t.discussionId).toBe(m.id);
  expect(e.parentId).toBe(t.id);
  expect(e.time).toBe("09:00");
  expect(f.sourceRefs[0].id).toBe(t.id);
  expect(related(t, b.changes)).toHaveLength(3);
});
it("手动日程生成归属，跨项目拒绝，旧日程不强制写入", () => {
  const e = { ...makeItem("event", "资料复核", "p"), date: dateKey() };
  const [slot, t] = scheduleRows([e], []);
  expect(slot.parentId).toBe(t.id);
  expect(t.kind).toBe("task");
  expect(() => scheduleRows([slot], [{ ...t, projectId: "q" }])).toThrow();
  expect(scheduleRows([{ ...e, rev: 2 }], [])).toHaveLength(1);
});
it("随手记与标签", async () => {
  const b = await prepare(
    localPlan("新建随手记 新想法；添加标签：写作；查标签 写作", []),
    [],
  );
  expect(b.changes[0].kind).toBe("idea");
  expect(b.steps[2].ids).toContain(b.changes[0].id);
  expect(addTags(["A"], "a， #会议,会议")).toEqual(["A", "会议"]);
  for (const s of [
    "file:///etc/test",
    "javascript:test",
    "https://host.test/?access_token=secret",
  ])
    expect(() => sourceUrl(s)).toThrow();
});
it("合并来源，保留不同 DOI 的同题版本", () => {
  const a = {
    id: "a",
    title: "Title",
    source: "A",
    type: "paper",
    via: ["A"],
    doi: "10.1/B",
  };
  const out = mergeHits(
    [a],
    [
      { ...a, doi: "10.1/b", via: ["B"] },
      { ...a, doi: "10.1/c" },
    ],
  );
  expect(out).toHaveLength(2);
  expect(out[0].via).toEqual(["B", "A"]);
});
it("T33 一源超时、一源无新增，保留旧候选", async () => {
  storage();
  const w: Watch = {
    id: "x",
    query: "stats",
    feeds: ["Europe PMC", "Crossref"],
    daily: true,
    hits: [{ title: "A", id: "x", type: "paper", source: "Y", via: ["Y"] }],
    hidden: [],
  };
  const result = await scan(w, undefined, (async (_: any, p: any) => {
    if (!p.provider) throw Error("timeout");
    return { rows: [] };
  }) as any);
  expect(result.state[0]).toContain("失败");
  expect(result.state[1]).toContain("新增 0");
  expect(result.hits).toHaveLength(1);
  localStorage.setItem("research.localOnly", "1");
  await expect(scan(w)).rejects.toThrow();
});
it("T35 忽略后重新读取及版本关注", () => {
  storage();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2027, 0, 4, 9, 0));
  const key = key6("a", "memory");
  remember("a", { text: "检查", day: dateKey() });
  const [m] = read6<any>(key);
  expect(pendingMemo(m, [])).toBe(true);
  store6(key, [{ ...m, read: true }]);
  expect(pendingMemo(read6<any>(key)[0], [])).toBe(false);
  expect(read6(key6("b", "memory"))).toEqual([]);
  const t = makeItem("task", "A");
  expect(pendingMemo({ ...m, read: true, target: t.id, rev: 1 }, [t])).toBe(
    true,
  );
});
it("重复领取不重入，过期锁可恢复且旧结果不得覆盖", async () => {
  storage();
  let committed = 0;
  const work = async () => () => {
    committed++;
  };
  await fenced("k", async () => {
    expect(await fenced("k", work)).toBe(false);
    localStorage.setItem("k", JSON.stringify({ id: "expired", until: 0 }));
    expect(await fenced("k", work)).toBe(true);
    return () => {
      committed++;
    };
  });
  expect(committed).toBe(1);
});
it("截止日与日程归属变化触发", () => {
  const t = { ...makeItem("task", "A"), dueOn: dateKey() };
  expect(stamp({ when: "任务截止" } as any, [t])).toContain(t.id);
  expect(stamp({ when: "任务截止" } as any, [{ ...t, status: "done" }])).toBe(
    "",
  );
  const e = makeItem("event", "A");
  expect(stamp({ when: "日程变化" } as any, [e])).not.toEqual(
    stamp({ when: "日程变化" } as any, [{ ...e, parentId: t.id }]),
  );
});
