import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { makeItem } from "../src/model";
import type { Actions } from "../src/types";
import { Inbox } from "../src/agent/inbox";
import { researchGraph } from "../src/agent/graph";
import { key6, read6, type Memo } from "../src/agent/pulse";
import { groupKey } from "../src/agent/runtime";
import { useConversation } from "../src/agent/Conversation";
import { useContext8 } from "../src/agent/context8";
import { countConflict } from "../src/agent/counts";
import { requestedService } from "../src/agent/intent9";
import { services } from "../src/agent/services";
import { attachDeskFocus } from "../src/agent/focus";
import { chunks, ExternalReview } from "../src/agent/review8";
import { Answer } from "../src/agent/Answer";

it("外发审批逐项显示服务、地址、操作和全部参数，仅收起序列化原文", () => {
  const message = ["资料库", "search", "https://qa.invalid", JSON.stringify({query: "样本数", limit: 8})].join("\n");
  const html = renderToStaticMarkup(<ExternalReview message={message} />);
  const visible = html.split("<details")[0];
  for (const part of ["资料库", "search", "https://qa.invalid", "样本数", "8"])
    expect(visible).toContain(part);
  expect(html).toContain("原始参数");
});
it("回复保留正文，折叠代码与原始协议", () => {
  const payload = JSON.stringify([{type:"text",text:"可用 2 项"}]);
  const html = renderToStaticMarkup(<Answer text={payload} />);
  expect(html.split("<details")[0]).toContain("可用 2 项");
  expect(html.split("<details")[0]).not.toContain("type");
  expect(html).toContain("原始响应");
  const code = renderToStaticMarkup(<Answer text={"已核对\n\n~~~js\nconst n=2\n~~~"} />);
  expect(code.split("<details")[0]).toContain("已核对");
  expect(code.split("<details")[0]).not.toContain("const n");
  expect(code).toContain("查看代码");
});

it("审阅追加正文时空行跟随新增段落，逐段决定仍可重建原文", () => {
  const before = "原文";
  const after = before + "\n\n新增一\n\n新增二";
  const pieces = chunks(before, after);
  expect(pieces.filter((p) => !p.fixed)).toHaveLength(2);
  expect(pieces.map((p) => p.before).join("")).toBe(before);
  expect(pieces.map((p) => p.after).join("")).toBe(after);
  expect(pieces.map((p) => p.after.includes("新增一") ? p.before : p.after).join("")).toBe("原文\n\n新增二");
});

const bridge = vi.hoisted(() =>
  vi.fn<(name: string, args: any) => Promise<any>>(),
);
vi.mock("../src/bridge", async (source) => ({
  ...(await source<object>()),
  call: bridge,
}));
vi.mock("@tauri-apps/api/core", async (source) => ({
  ...(await source<object>()),
  Channel: class {},
}));
const ws = "synthetic-workspace";
const profile = {
  name: "QA",
  endpoint: "https://qa.invalid",
  model: "fixture",
  protocol: "Chat",
  budget: 40000,
};
const memo = ["memory_save", { text: "组会使用中文" }] as const;
const read = ["activity_review", {}] as const;
const write = [
  "record_create",
  { title: "QA", kind: "note", body: "text" },
] as const;
const stopText = "不要保存，撤销本轮修改，仅回答";
const memory = () => read6<Memo>(key6(ws, "memory")).map((x) => x.text);
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  bridge.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

type Call = readonly [string, Record<string, unknown>];
type Reply = string | Call[] | (() => void);
function model(script: Reply[]) {
  const offered: string[][] = [];
  const sent: string[] = [];
  let i = 0;
  bridge.mockImplementation(async (name, args) => {
    if (name === "cancel_agent") return;
    if (name === "mcp_request") return { content: ["receipt"] };
    if (name !== "stream_agent" && name !== "ask_model") throw Error(name);
    const x = script[i++];
    sent.push(JSON.stringify(args.request ?? args.input));
    offered.push((args.request?.tools ?? []).map((t: any) => t.function.name));
    if (typeof x === "function") {
      queueMicrotask(x);
      await new Promise((resolve) => setTimeout(resolve, 4));
      return name === "ask_model" ? "迟到的答复" : 0;
    }
    if (name === "ask_model") return x;
    const delta =
      typeof x === "string"
        ? { content: x }
        : {
            tool_calls: x.map(([name, params], index) => ({
              index,
              id: "call_" + i + "_" + index,
              type: "function",
              function: { name, arguments: JSON.stringify(params) },
            })),
          };
    args.output.onmessage(
      JSON.stringify({
        choices: [
          {
            delta,
            finish_reason: typeof x === "string" ? "stop" : "tool_calls",
          },
        ],
      }) + "\n",
    );
    return 1;
  });
  return { offered, sent };
}

async function run(
  inbox: Inbox,
  request9: string,
  extra: Partial<Parameters<typeof researchGraph>[0]> = {},
) {
  return researchGraph({
    ws,
    input: { ...profile, text: request9, key: "" },
    inbox,
    items: [],
    request9,
    mode8: "执行",
    follow: [],
    loop: true,
    signal: new AbortController().signal,
    show: () => {},
    log: () => {},
    ...extra,
  });
}

describe("AG2–AG4 · 以工作流实际提交内容为准", () => {
  it("撤销插话即使只收到文字确认，也清空普通记录和延迟偏好", async () => {
    const inbox = new Inbox();
    const { offered } = model([
      [memo, write],
      () => inbox.push(stopText),
      "好的，仅回答",
    ]);
    const g = await run(inbox, "请新建笔记，并请记住组会使用中文");
    expect(offered[0]).toContain("record_create");
    expect(offered[2]).not.toContain("record_create");
    expect(offered[2]).not.toContain("memory_save");
    expect(g.merged.changes).toEqual([]);
    expect(g.finish()).toBe(0);
    expect(memory()).toEqual([]);
  });
  it("插话后收到越权的写动作时拒绝执行", async () => {
    const inbox = new Inbox();
    model([() => inbox.push(stopText), [write], "完成"]);
    await expect(run(inbox, "请新建笔记")).rejects.toThrow("当前模式未开放");
  });
  it("正常补充不清空已暂存的工作", async () => {
    const inbox = new Inbox();
    model([[write], () => inbox.push("标题沿用原文"), "完成"]);
    const g = await run(inbox, "请新建笔记");
    expect(g.merged.changes.map((t) => t.title)).toEqual(["QA"]);
  });
  it("失败工具组回滚，仅保留先前已成功的独立组", async () => {
    const { sent } = model([
      [["memory_save", { text: "原偏好" }]],
      [memo, ["reminder_set", { text: "组会", day: "2027-02-30" }]],
      [read],
      "仅完成查询",
    ]);
    const g = await run(
      new Inbox(),
      "请记住原偏好和组会使用中文，并提醒我开会",
    );
    expect(sent[2].match(/请核对记忆和日期/g)).toHaveLength(2);
    g.finish();
    expect(memory()).toEqual(["原偏好"]);
  });
  it("写入偏好与本地动作混合失败，随后纯查询仍无残留", async () => {
    model([
      [memo, ["document_read", { id: "missing", rev: 4 }]],
      [read],
      "只完成查询",
    ]);
    const g = await run(new Inbox(), "请记住组会使用中文，再读取文稿");
    g.finish();
    expect(memory()).toEqual([]);
  });
  it("失败组恢复先前已接受的计划与进度", async () => {
    const logs: string[] = [];
    const plan1 = "# 第一版\n- [ ] 查看资料";
    const plan2 = "# 第二版\n- [ ] 无效计划";
    model([
      [["workflow_plan", { plan: plan1 }]],
      [
        ["workflow_plan", { plan: plan2 }],
        ["reminder_set", { text: "开会", day: "2027-02-30" }],
      ],
      [read],
      "完成查询",
    ]);
    const g = await run(new Inbox(), "请列计划并提醒我开会", {
      plan: (s) => logs.push(s),
    });
    expect(logs.at(-1)).toContain("第一版");
    expect(logs).toContainEqual(expect.stringContaining("第二版"));
    expect(g.finish()).toBe(0);
  });
  it("相同撤销要求作为首轮或后续指令，都收回相同的写工具", async () => {
    const before = model(["只读"]);
    await run(new Inbox(), stopText);
    const inbox = new Inbox();
    const during = model([[write], () => inbox.push(stopText), "只读"]);
    const g = await run(inbox, "新建笔记");
    for (const tool of ["record_create", "memory_save", "workflow_reset"]) {
      expect(before.offered[0]).not.toContain(tool);
      expect(during.offered.at(-1)).not.toContain(tool);
    }
    expect(g.merged.changes).toEqual([]);
  });
  it("重置后以相同参数重试一次，读回恰好一个偏好", async () => {
    const inbox = new Inbox();
    model([
      [memo],
      () => inbox.push("清空暂存，再按原要求记住组会使用中文"),
      [["workflow_reset", {}]],
      [memo],
      "完成",
    ]);
    const g = await run(inbox, "请记住组会使用中文");
    expect(g.finish()).toBe(1);
    expect(g.finish()).toBe(0);
    expect(memory()).toEqual(["组会使用中文"]);
  });
  it("重置时不重发已生效的外部调用", async () => {
    store.set(
      groupKey(ws, "ports"),
      JSON.stringify([
        {
          name: "qa",
          endpoint: "https://qa.invalid",
          tools: [{ name: "test", allow: true, inputSchema: {} }],
        },
      ]),
    );
    const inbox = new Inbox(),
      invoke: Call = ["connector_run", { id: "C1", input: "{}" }];
    model([
      [invoke],
      () => inbox.push("重置后核对外部调用"),
      [["workflow_reset", {}]],
      [invoke],
      "完成",
    ]);
    await run(inbox, "调用外部工具", { permit8: async () => {} });
    expect(bridge.mock.calls.filter(([n]) => n === "mcp_request")).toHaveLength(
      1,
    );
  });
  it("读取回执为空时不报告成功", async () => {
    const s = services(ws, undefined, [], () => {});
    await s.run({ name: memo[0], arguments: memo[1] });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    expect(() => s.finish()).toThrow("读回");
  });
  it("同次提交中追踪未能读回，恢复之前的偏好与追踪", async () => {
    const s = services(ws, undefined, [], () => {});
    await s.run({ name: memo[0], arguments: memo[1] });
    await s.run({
      name: "watch_publications",
      arguments: { provider: "PubMed", query: "QA" },
    });
    store.set(key6(ws, "memory"), JSON.stringify([{ text: "原偏好" }]));
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (k !== key6(ws, "radar")) store.set(k, v);
      },
    });
    expect(() => s.finish()).toThrow("追踪未能读回");
    expect(memory()).toEqual(["原偏好"]);
    expect(store.has(key6(ws, "radar"))).toBe(false);
  });
});

type Options = {
  mode?: "only" | "plain";
  files?: number;
  restricted?: boolean;
  absent?: boolean;
  textOnly?: boolean;
  target?: boolean;
  outline?: string;
  linked?: boolean;
};
function hooks(opts: Options = {}) {
  let ctx!: ReturnType<typeof useContext8>,
    chat!: ReturnType<typeof useConversation>;
  const project = {
    ...makeItem("project", "PROJECT_TITLE"),
    body: "NEVER_INCLUDE",
    restricted: opts.restricted,
    rev: 1,
  };
  if (opts.linked) Object.assign(project, { studio: { id: "qa-linked" } });
  const note = {
    ...makeItem("note", "CURRENT_NOTE", project.id),
    body: "VISIBLE_NOTE",
    rev: 1,
  };
  const target = opts.target ? note : undefined;
  const a = {
    items: [project, note],
    projects: [project],
    ws: crypto.randomUUID(),
    screen8: "项目",
    route10: vi.fn(),
  } as unknown as Actions;
  if (opts.outline)
    a.items.push({
      ...makeItem("dataset", "提纲", project.id),
      tags: [opts.outline],
    });
  if (!opts.absent)
    store.set(
      "agent.profiles3",
      JSON.stringify([{ ...profile, textOnly: opts.textOnly }]),
    );
  const draft = vi.fn(),
    fail = vi.fn();
  const q = "请核对本次资料";
  let first = true;
  function App() {
    ctx = useContext8(
      a,
      project,
      target,
      undefined,
      q,
      draft,
      () => {},
      false,
      "执行",
    );
    chat = useConversation(
      "执行",
      ctx,
      {} as any,
      a,
      project,
      target,
      undefined,
      q,
      draft,
      async () => {},
      fail,
      async () => "ok",
      () => {},
      () => {},
      () => {},
    );
    if (first) {
      first = false;
      const options = (ctx.buttons.props as any).children[1].props.children(
        () => {},
      ).props.children;
      if (opts.mode === "plain") options[0].props.onClick();
      if (opts.mode === "only") options[1][1].props.onClick();
      if (opts.files)
        void chat.paste(
          Array.from(
            { length: opts.files },
            (_, i) => new File(["a,b\n1,2\n"], "TEST_" + i + ".csv"),
          ),
        );
    }
    return null;
  }
  renderToStaticMarkup(<App />);
  return {
    ctx,
    chat,
    fail,
    draft,
    q,
    a,
    project,
    note,
    shelf: renderToStaticMarkup(chat.attachment),
  };
}

describe("AG1、AG5、AG6、U08、W02 · 真实 React 事件及模拟原生接口", () => {
  it("仅引用且引用数为零，项目名、ID 和正文不进入模型输入，项目正文工具读取失败", async () => {
    const { chat, ctx, project } = hooks({ mode: "only" });
    expect(ctx.visible).toEqual([]);
    const { sent } = model([
      [["document_read", { id: project.id, rev: 1 }]],
      "无可用资料",
    ]);
    await chat.run();
    expect(sent).toHaveLength(2);
    expect(sent[0]).not.toContain(project.id);
    expect(sent.join("")).not.toMatch(/PROJECT_TITLE|NEVER_INCLUDE/);
    expect(sent[1]).toContain("error");
  });
  it("仅引用仍可读取显式选中记录，父项目只用于权限判断", async () => {
    const { chat, ctx, note } = hooks({ mode: "only", target: true });
    expect(ctx.visible).toEqual([note]);
    const { sent } = model([
      [["document_read", { id: note.id, rev: 1 }]],
      "核验完成",
    ]);
    await chat.run();
    expect(sent[1]).toContain("VISIBLE_NOTE");
    expect(sent[1]).not.toContain("NEVER_INCLUDE");
  });
  it("无上下文时阻断带附件发送，并保留切换范围操作", async () => {
    const { chat, shelf } = hooks({ mode: "plain", files: 1 });
    expect(shelf).toContain("TEST_0.csv");
    expect(shelf).toContain("切到仅引用");
    await chat.run();
    expect(bridge).not.toHaveBeenCalled();
  });
  it("81 份附件只标为摘要，明确数量并保留逐件索引入口", () => {
    const { shelf } = hooks({ files: 81 });
    expect(shelf).toContain("仅生成目录摘要");
    expect(shelf).toContain("81");
    expect(shelf).toContain("目录摘要.md");
    expect(shelf).toContain("逐件索引项目目录");
    expect(shelf).not.toContain("目录已索引");
  });
  it("项目限制与未配置模型提示不同，发送前显示可用操作", () => {
    const absent = hooks({ absent: true });
    expect(absent.chat.unavailable).toBe(true);
    expect(absent.shelf).toContain("连接模型");
    const restricted = hooks({ restricted: true });
    expect(restricted.chat.unavailable).toBe(true);
    expect(restricted.shelf).toContain("项目限制外发");
    expect(restricted.shelf).toContain("查看本地资料");
    expect(renderToStaticMarkup(restricted.chat.dialog)).not.toContain(
      "安排这周",
    );
  });
  it.each(["原件索引", "目录摘要"])(
    "旧目录提纲 %s 拿到正确的补齐入口，项目范围保持",
    (outline) => {
      const { shelf, chat, project } = hooks({ outline, restricted: true });
      expect(shelf).toContain("尚未逐件关联原件");
      expect(shelf).toContain("项目限制外发");
      const handler = vi.fn();
      window.addEventListener("ros:studio", handler);
      const attachment = chat.attachment.props as any;
      attachment.children[1].props.children[1].props.onClick();
      expect(handler.mock.calls[0][0].detail).toEqual({
        mode: "folder",
        pid: project.id,
      });
    },
  );
  it("原有加号菜单按目录关联状态显示动作，每个动作绑定当前范围", () => {
    const first = hooks();
    const base = renderToStaticMarkup(first.chat.folderMenu(() => {}));
    expect(base).toContain("从目录建项目");
    expect(base).not.toMatch(/处理项目文件|运行代码|整理目录/);
    const { chat, project, shelf } = hooks({
      linked: true,
      outline: "目录摘要",
    });
    expect(shelf).not.toContain("尚未逐件关联原件");
    const dismiss = vi.fn();
    const menu = chat.folderMenu(dismiss);
    const handler = vi.fn();
    window.addEventListener("ros:studio", handler);
    const [folder, actions] = (menu.props as any).children;
    for (const entry of [folder, ...actions.props.children])
      entry.props.onClick();
    expect(handler.mock.calls.map(([event]) => event.detail)).toEqual(
      ["folder", "organize", "run", "agent"].map((mode) => ({
        mode,
        pid: project.id,
      })),
    );
    expect(dismiss).toHaveBeenCalledTimes(4);
  });
  it.each([{}, { mode: "plain" } as Options, { textOnly: true }])(
    "停止后终止同一请求，丢弃迟到回复并恢复原文 %j",
    async (opts) => {
      const { chat, q, draft, a, project } = hooks(opts);
      model([() => chat.cancel()]);
      await chat.run();
      const calls = bridge.mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[1][0]).toBe("cancel_agent");
      expect(calls[1][1].job).toBe(calls[0][1].request?.job ?? calls[0][1].job);
      expect(draft).toHaveBeenLastCalledWith(q);
      expect(store.has(groupKey(a.ws, "chat." + project.id) + ".list8")).toBe(
        false,
      );
    },
  );
});

describe("AG7、AG8 · 提醒意图与分析报告人数核验", () => {
  it.each(["并", "同时", "另外", "以及", "顺便", "并且"])(
    "识别连接词 %s",
    (word) => {
      expect(
        requestedService(
          "reminder_set",
          "请记住组会使用中文，" + word + "提醒我明天开会",
        ),
      ).toBe(true);
      expect(
        requestedService(
          "reminder_set",
          "请记住组会使用中文，" + word + "不要提醒我明天开会",
        ),
      ).toBe(false);
    },
  );
  const data = {
    columns: ["n_total", "n_a", "n_b"],
    rows: [[2, 1, 1]],
    inputRows: 4,
  };
  it.each([
    "最终纳入患者3例",
    "纳入总人数为3人",
    "n = 3",
    "N = 3.",
    "最终纳入 3 例患者",
    "A组 n=2",
    "B组共2人",
  ])("错误分母 %s", (text) => {
    expect(countConflict(text, data)).toBe(true);
  });
  it.each([
    "原始共4人，排除1人，最终纳入2人",
    "最终纳入患者2例",
    "纳入总人数为2人",
    "n = 2",
    "A组 n=1",
    "B组共1人",
    "纳入2例，其中男性1例，共1例合并症",
  ])("正确或其他分母 %s", (text) => {
    expect(countConflict(text, data)).toBe(false);
  });
});

it("U05 · 非模态侧栏只在显式展开时聚焦，收起返回原启动控件", () => {
  class ElementStub {
    hidden = false;
    isConnected = true;
    contains = () => false;
    closest = () => null;
    focus = vi.fn();
  }
  const opener = new ElementStub(),
    input = new ElementStub(),
    dock = new ElementStub();
  const panel = {
    isConnected: true,
    closest: () => dock,
    querySelector: () => input,
  } as unknown as HTMLElement;
  let notify!: () => void;
  vi.stubGlobal("HTMLElement", ElementStub);
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(fn: () => void) {
        notify = fn;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("document", { activeElement: opener, body: {} });
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => {
    fn();
    return 1;
  });
  const cleanup = attachDeskFocus(panel);
  expect(input.focus).toHaveBeenCalledTimes(1);
  dock.hidden = true;
  notify();
  expect(opener.focus).toHaveBeenCalledTimes(1);
  cleanup?.();
});
