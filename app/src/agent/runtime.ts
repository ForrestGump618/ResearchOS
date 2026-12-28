import { Item } from "../model";
import { specs } from "../commands";
import { localPlan, commands } from "./engine";
import { Call } from "./actions";
import { localChecks } from "../assistant/rules";
export type Profile = {
  name: string;
  endpoint: string;
  protocol: string;
  model: string;
  budget: number;
  effort?: string;
  capabilities?: {id:string;effort?:string[];defaultEffort?:string};
  maxTokens?: number;
  rounds?: number;
  disabled?: boolean;
  slot?: string;
  textOnly?: boolean;
};
let ephemeral: {profile:Profile;secret:string}|undefined
export const temporary=()=>ephemeral?.profile
export function useTemporary(profile?:Profile,secret=""){ephemeral=profile?{profile:{...profile,slot:undefined,disabled:false,name:profile.name+" · 临时"},secret}:undefined}
export const credential = (p: Profile) => ephemeral&&p===ephemeral.profile?ephemeral.secret:(p.slot ? "@vault/" + p.slot : "");
export const profiles = () => read<Profile[]>("agent.profiles3", []);
export function read<T>(k: string, d: T): T {
  try {
    return JSON.parse(localStorage.getItem(k) || "null") ?? d;
  } catch {
    return d;
  }
}
export type Skill = {
  name: string;
  match: string;
  steps: string[];
  version: string;
  disabled?: boolean;
  builtIn?: boolean;
};
export type Port = {
  name: string;
  endpoint: string;
  file?: string;
  tools: {
    name: string;
    description?: string;
    inputSchema: any;
    allow?: boolean;
  }[];
  disabled?: boolean;
};
const builtins: Skill[] = [
  {
    name: "工作区巡检",
    match: "检查工作区",
    steps: ["工作区概览", "今天的冲突", "逾期待办"],
    version: "1",
    builtIn: true,
  },
  {
    name: "项目进展",
    match: "项目简报",
    steps: ["列出待办", "查看排期", "今天的冲突"],
    version: "1",
    builtIn: true,
  },
  {
    name: "数据复核",
    match: "复核分析",
    steps: ["预检分析", "查看缺失"],
    version: "1",
    builtIn: true,
  },
  {
    name: "整理任务",
    match: "梳理任务",
    steps: ["读取", "检查准备", "查看关联"],
    version: "1",
    builtIn: true,
  },
];
const prefix = (ws?: string) => "runtime5." + ws + ".";
export const groupKey = (ws: string | undefined, id: string) => prefix(ws) + id;
export const skills = (ws?: string) =>
  read<Skill[]>(prefix(ws) + "skills", builtins);
export const ports = (ws?: string) => read<Port[]>(prefix(ws) + "ports", []);
export const off = (ws?: string) => read<string[]>(prefix(ws) + "blocked", []);
export const audit = (ws: string | undefined, action: string, info: string) => {
  const k = prefix(ws) + "log";
  localStorage.setItem(
    k,
    JSON.stringify(
      [
        { at: new Date().toLocaleString(), action, info },
        ...read<any[]>(k, []),
      ].slice(0, 200),
    ),
  );
};
export function parseSkill(raw: string): Skill {
  const { name, version, match, steps } = JSON.parse(raw);
  if (
    ![name, version, match].every(
      (v) => typeof v === "string" && v.trim() && v.length < 80,
    ) ||
    !Array.isArray(steps) ||
    !steps.length ||
    steps.length > 16 ||
    steps.some((v) => typeof v !== "string" || !v.trim() || v.length > 400)
  )
    throw Error("请检查技能名称、触发词、版本和步骤");
  return { name, version, match, steps, disabled: true };
}
export function allowed(calls: Call[], ws?: string) {
  const deny = off(ws);
  commands(calls);
  if (calls.some((c) => deny.includes(c.name)))
    throw Error("设置中已停用此工具");
  return calls;
}
export function route(
  raw: string,
  items: Item[],
  target?: Item,
  project?: Item,
  registry: Skill[] = builtins,
  connections: Port[] = [],
) {
  const q = raw
    .trim()
    .replace(/^(麻烦你|请你|请|帮我|能否帮我)\s*/, "")
    .replace(/^帮我/, "")
    .replace(/。$/, "");
  const match = registry.find(
    (s) => !s.disabled && (q === s.match || q.startsWith(s.match + " ")),
  );
  const steps = match ? match.steps : [q];
  const head = steps[0].trim();
  const remote = head.match(
    /^(?:调用\s*)?([^\s]+)\/([a-zA-Z0-9_.-]+)(?:\s+([\s\S]+))?$/,
  );
  if (remote) {
    const port = connections.find((p) => !p.disabled && p.name === remote[1]);
    if (!port || !port.tools.some((t) => t.name === remote[2] && t.allow))
      throw Error("请在设置中启用对应的 MCP 工具");
    const args = JSON.parse(remote[3] || "{}");
    if (!args || typeof args !== "object" || Array.isArray(args))
      throw Error("工具参数应为 JSON 对象");
    return {
      port,
      tool: { name: remote[2], arguments: args },
      after: steps.slice(1),
      skill: match,
    };
  }
  const paper = head.match(
    /^(?:检索文献|文献检索|查文献|搜索文献)[\s：:]+(.+)/,
  );
  if (paper) return { paper: paper[1] };
  if (/^(本地检查|检查准备情况|检查待跟进事项)$/.test(head))
    return { clues: localChecks(items, project) };
  const query = steps
    .map((t) =>
      t.replaceAll("{输入}", () => q.slice(match?.match.length || 0).trim()),
    )
    .join("；");
  try {
    return {
      calls: localPlan(query, items, target || project, project),
      skill: match,
    };
  } catch (e) {
    if (!match && String(e).includes("尚未识别此句")) return { model: true };
    throw e;
  }
}
// External content may populate a note, never a tool name or a new instruction.
export function afterPort(
  steps: string[],
  result: string,
  items: Item[],
  target?: Item,
  project?: Item,
): Call[] {
  if (!steps.length) return [];
  const plan = localPlan(steps.join("；"), items, target || project, project);
  return plan.map((c) =>
    c.name === "record_create" && c.arguments.kind === "note"
      ? { ...c, arguments: { ...c.arguments, body: result.slice(0, 26000) } }
      : c,
  );
}
