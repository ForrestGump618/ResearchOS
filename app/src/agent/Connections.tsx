import { labels as extraTitles } from "./services";
import { levels, settings, effortLabels } from "./dsh";
import {
  modelAddress,
  diagnose,
  deepSeek,
  needsDeepSeekSetup,
} from "./address";
import { Share } from "./Share";
import { useState } from "react";
import {
  Trash2,
  ChevronRight,
  ArrowLeft,
  Check,
  Cpu,
  Cable,
  Blocks,
  Brain,
  Timer,
  ShieldCheck,
  History,
  Eye,
  EyeOff,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { call } from "../bridge";
import { Select } from "../Select";
import { PROBE, scope } from "../assistant/rules";
import { specs } from "../commands";
import {
  Profile,
  credential,
  temporary,
  useTemporary,
  profiles,
  groupKey,
  skills,
  ports,
  off,
  parseSkill,
  read,
  Port,
  audit,
} from "./runtime";
import { Item } from "../model";
const catalog = {
  ...Object.fromEntries(
    Object.entries(specs).map(([name, [title]]) => [name, title]),
  ),
  ...extraTitles,
};
const empty: Profile = {
  name: "",
  endpoint: "",
  protocol: "Chat",
  model: "",
  budget: 8000,
};
function Providers({ ws }: { ws: string }) {
  const [reveal, revealKey] = useState(false);
  const [list, set] = useState(profiles),
    [p, edit] = useState<Profile>(empty),
    [key, secret] = useState(""),
    [msg, say] = useState(""),
    [loading, wait] = useState(false),
    [choices, models] = useState<NonNullable<Profile["capabilities"]>[]>([]),
    [selected, select] = useState<Profile>();
  function update(rows: Profile[]) {
    localStorage.setItem("agent.profiles3", JSON.stringify(rows));
    set(rows);
  }
  const fresh = (t?: Profile) => {
    revealKey(false);
    select(t);
    edit(t || empty);
    secret("");
    models([]);
    say("");
  };
  const mismatch = needsDeepSeekSetup(p.endpoint, p.protocol);
  async function chooseModel(id: string) {
    const caps = choices.find((t) => t.id === id);
    const next = { ...p, model: id, effort: undefined, capabilities: caps };
    edit(next);
    say("");
    if (
      !id ||
      p.protocol !== "Ollama" ||
      localStorage.getItem("research.localOnly") === "1"
    )
      return;
    wait(true);
    try {
      const address = modelAddress(p.endpoint, p.protocol);
      const auth =
        key.trim().replace(/^Bearer\\s+/i, "") ||
        (selected?.endpoint === address ? credential(p) : "");
      const info = await call<Profile["capabilities"]>("ollama_model", {
        address,
        key: auth,
        model: id,
      });
      if (info?.id === id) edit({ ...next, capabilities: info });
    } catch {
      say("未取得此模型的推理选项，将使用模型默认值");
    } finally {
      wait(false);
    }
  }
  async function work(mode: string) {
    wait(true);
    say("");
    try {
      const resolved = modelAddress(p.endpoint, p.protocol);
      const same = selected && resolved === selected.endpoint;
      const token = key.trim().replace(/^Bearer\s+/i, "");
      const auth = token || (same ? credential(p) : "");
      if (mode === "list") {
        const rows = await call<NonNullable<Profile["capabilities"]>[]>(
          "model_list",
          { address: resolved, protocol: p.protocol, key: auth },
        );
        if (!rows.length) throw Error("该连接未返回可用模型");
        models(rows);
        const current = rows.find((t) => t.id === p.model.trim());
        if (current && p.protocol !== "Ollama") {
          const next = { ...p, capabilities: current };
          edit({
            ...next,
            effort: levels(next).includes(p.effort ?? "")
              ? p.effort
              : undefined,
          });
        }
        say("");
        return;
      }
      if (mismatch)
        throw Error(
          "请选 Chat，并填写 https://api.deepseek.com/chat/completions",
        );
      if (!p.model.trim()) throw Error("请填写模型 ID");
      if (resolved === deepSeek.endpoint && !auth)
        throw Error("请填写 DeepSeek API Key");
      if (mode === "temporary") {
        if (!token) throw Error("请填写本次使用的密钥");
        useTemporary(
          {
            ...p,
            name: p.name.trim() || p.protocol,
            endpoint: resolved,
            model: p.model.trim(),
          },
          token,
        );
        fresh();
        say("仅在本次打开期间使用");
        return;
      }
      if (mode === "test") {
        const text = await call<string>("ask_model", {
          input: {
            endpoint: resolved,
            protocol: p.protocol,
            model: p.model.trim(),
            key: auth,
            text: PROBE,
            ...settings(p),
          },
          scope: scope(),
        });
        say(text ? "连接正常" : "连接无内容");
        audit(ws, "连接测试", p.name);
        return;
      }
      if (
        list.some(
          (t) =>
            t !== selected &&
            t.name === (p.name.trim() || p.protocol + " · " + p.model.trim()),
        )
      )
        throw Error("请使用不同的名称");
      const slot = token
        ? (same && p.slot) || crypto.randomUUID()
        : same
          ? p.slot
          : undefined;
      if (slot && token)
        await call("credential", { slot, endpoint: resolved, secret: token });
      const t = {
        ...p,
        slot,
        name: p.name.trim() || p.protocol + " · " + p.model.trim(),
        endpoint: resolved,
        model: p.model.trim(),
      };
      update(
        selected ? list.map((v) => (v === selected ? t : v)) : [...list, t],
      );
      fresh();
      say("已保存连接");
      if (selected?.slot && selected.slot !== slot)
        await call("credential", {
          slot: selected.slot,
          endpoint: selected.endpoint,
          secret: "",
        });
    } catch (e) {
      say(diagnose(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="leafSection provider71">
      <div className="savedProviders71">
        {temporary() && (
          <div className="row settingLine">
            <span className="grow">{temporary()?.name}</span>
            <button
              onClick={() => {
                useTemporary();
                fresh();
                say("临时连接已清除");
              }}
            >
              结束临时连接
            </button>
          </div>
        )}
        {list.map((t, i) => (
          <div className="row settingLine" key={t.name}>
            <button className="grow crop" onClick={() => fresh(t)}>
              {t.name} · {t.model}
            </button>
            <button
              disabled={loading}
              onClick={() => {
                update([t, ...list.filter((v) => v !== t)]);
                fresh();
              }}
            >
              {i === 0 ? "默认" : "设为默认"}
            </button>
            <button
              disabled={loading}
              onClick={() => {
                update(
                  list.map((v) =>
                    v === t ? { ...v, disabled: !v.disabled } : v,
                  ),
                );
                fresh();
              }}
            >
              {t.disabled ? "启用" : "停用"}
            </button>
            <button
              disabled={loading}
              aria-label={"删除 " + t.name}
              onClick={async () => {
                try {
                  if (t.slot)
                    await call("credential", {
                      slot: t.slot,
                      endpoint: t.endpoint,
                      secret: "",
                    });
                  update(list.filter((v) => v !== t));
                  fresh();
                } catch (e) {
                  say(String(e));
                }
              }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <div className="row providerTitle71">
        <h3 className="grow">{selected ? "编辑连接" : "新增连接"}</h3>
      </div>
      <div className="prefFields configFields71">
        <div className="configRow71">
          <label htmlFor="provider-name">连接名称</label>
          <input
            id="provider-name"
            disabled={loading}
            placeholder="连接名称"
            value={p.name}
            onChange={(e) => edit({ ...p, name: e.target.value })}
          />
        </div>
        <div className="configRow71">
          <span>协议</span>
          <Select
            disabled={loading}
            aria-label="模型协议"
            value={p.protocol}
            onChange={(e) => {
              models([]);
              say("");
              edit({
                ...p,
                capabilities: undefined,
                effort: undefined,
                protocol: e.target.value,
              });
            }}
          >
            {["Chat", "Ollama", "Anthropic", "Responses", "Gemini"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </div>
        <div className="configRow71">
          <label htmlFor="provider-endpoint">服务地址</label>
          <input
            disabled={loading}
            id="provider-endpoint"
            spellCheck={false}
            aria-label="完整对话接口"
            placeholder="服务地址"
            value={p.endpoint}
            onChange={(e) => {
              models([]);
              say("");
              edit({
                ...p,
                capabilities: undefined,
                effort: undefined,
                endpoint: e.target.value,
              });
            }}
          />
        </div>
        <div className="configRow71">
          <label htmlFor="provider-key">API Key</label>
          <div className="configEntry71">
            <input
              disabled={loading}
              id="provider-key"
              type={reveal ? "text" : "password"}
              spellCheck={false}
              autoComplete="off"
              aria-label="API Key"
              value={key}
              onChange={(e) => {
                secret(e.target.value);
                models([]);
                say("");
                if (p.capabilities)
                  edit({ ...p, capabilities: undefined, effort: undefined });
              }}
              placeholder={
                p.slot && p.endpoint.trim() === selected?.endpoint
                  ? "已存至系统凭据 · 留空保留"
                  : p.endpoint.trim() === deepSeek.endpoint || mismatch
                    ? "API Key"
                    : "API Key（可选）"
              }
            />
            <button
              type="button"
              className="icon"
              title={reveal ? "隐藏密钥" : "显示密钥"}
              aria-label={reveal ? "隐藏密钥" : "显示密钥"}
              aria-pressed={reveal}
              disabled={!key}
              onClick={() => revealKey(!reveal)}
            >
              {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <div className="configRow71">
          <label htmlFor="provider-model">模型 ID</label>
          <div className="configEntry71">
            <input
              id="provider-model"
              spellCheck={false}
              disabled={loading}
              aria-label="模型 ID"
              placeholder="模型 ID"
              value={p.model}
              onChange={(e) => {
                const model = e.target.value;
                say("");
                edit({
                  ...p,
                  model,
                  effort: undefined,
                  capabilities: choices.find((c) => c.id === model.trim()),
                });
              }}
            />
            <button
              className="btn"
              aria-label="获取模型列表"
              title="获取模型列表"
              disabled={
                loading || localStorage.getItem("research.localOnly") === "1"
              }
              onClick={() => work("list")}
            >
              <RefreshCw size={14} />
              {choices.length ? "刷新" : "获取模型列表"}
            </button>
          </div>
        </div>
        {choices.length > 0 && (
          <div className="configRow71">
            <span>可用模型</span>
            <Select
              aria-label="可用模型"
              disabled={loading}
              value={choices.some((c) => c.id === p.model) ? p.model : ""}
              onChange={(e) => void chooseModel(e.target.value)}
            >
              <option value="" disabled>
                选择模型 · {choices.length}
              </option>
              {choices.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      {levels(p).length > 0 && (
        <div className="effort71">
          <span>推理等级</span>
          <div role="group" aria-label="推理等级">
            {levels(p).map((id) => (
              <button
                key={id}
                disabled={loading}
                aria-pressed={settings(p).effort === id}
                onClick={() => edit({ ...p, effort: id })}
              >
                {effortLabels[id]}
              </button>
            ))}
          </div>
        </div>
      )}
      <details className="configMore71">
        <summary>
          高级参数
          <ChevronDown size={16} />
        </summary>
        <label className="row">
          输出上限
          <Select
            aria-label="输出上限"
            value={String(p.maxTokens || 0)}
            onChange={(e) =>
              edit({ ...p, maxTokens: +e.target.value || undefined })
            }
          >
            {[0, 2048, 4096, 8192, 16384, 32768, 65536].map((v) => (
              <option key={v} value={v}>
                {v ? v + " tokens" : "模型默认"}
              </option>
            ))}
          </Select>
        </label>
        <label className="row">
          执行轮数
          <Select
            aria-label="执行轮数"
            value={String(p.rounds || 24)}
            onChange={(e) => edit({ ...p, rounds: +e.target.value })}
          >
            {[6, 10, 16, 24, 40].map((v) => (
              <option key={v} value={v}>
                {v} 轮
              </option>
            ))}
          </Select>
        </label>
        <label className="row">
          输入字数上限
          <Select
            value={String(p.budget)}
            onChange={(e) => edit({ ...p, budget: +e.target.value })}
          >
            {[1000, 4000, 8000, 10000].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </label>
        <label className="row">
          <input
            type="checkbox" role="switch"
            checked={!!p.textOnly}
            onChange={(e) => edit({ ...p, textOnly: e.target.checked })}
          />
          仅文本 · 关闭流式和工具调用
        </label>
      </details>
      <div className="row configFoot71">
        <small className="grow" role="status">
          {loading ? "请稍候…" : msg}
        </small>
        {!selected && (
          <button
            className="btn"
            disabled={loading}
            onClick={() => work("temporary")}
          >
            仅本次
          </button>
        )}
        {selected && <button onClick={() => fresh()}>取消编辑</button>}
        <button
          className="btn"
          disabled={
            loading || localStorage.getItem("research.localOnly") === "1"
          }
          onClick={() => work("test")}
        >
          测试连接
        </button>
        <button
          className="btn primary"
          disabled={loading}
          onClick={() => work("save")}
        >
          保存配置
        </button>
      </div>
    </div>
  );
}
export const sections = [
  "模型与供应商",
  "MCP 连接",
  "科研技能",
  "上下文与记忆",
  "本机自动化",
  "权限与隐私",
  "使用记录",
];
export function Connections({
  ws,
  items,
  section,
  set,
}: {
  ws: string;
  items: Item[];
  section: string;
  set: (s: string) => void;
}) {
  const [ss, S] = useState(() => skills(ws)),
    [ps, P] = useState(() => ports(ws)),
    [blocked, B] = useState(() => off(ws));
  const [msg, say] = useState(""),
    [endpoint, url] = useState(""),
    [file, path] = useState(""),
    [name, label] = useState(""),
    [busy, lock] = useState(false);
  const [local, stay] = useState(
      localStorage.getItem("research.localOnly") === "1",
    ),
    [memory, save] = useState(read(groupKey(ws, "history"), false));
  const write = (k: string, v: any) =>
    localStorage.setItem(groupKey(ws, k), JSON.stringify(v));
  const savePorts = (next: Port[]) => {
    write("ports", next);
    P(next);
  };
  const saveSkills = (next: typeof ss) => {
    write("skills", next);
    S(next);
  };
  async function discover() {
    if (!/^[^\s/]{1,60}$/.test(name) || !endpoint)
      return say("请填入不含空格、斜杠的名称和有效端点");
    lock(true);
    try {
      const res = await call<{ tools: Port["tools"] }>("mcp_request", {
        address: endpoint,
        scope: scope(),
        tool: null,
      });
      if (
        !Array.isArray(res.tools) ||
        res.tools.some((t) => typeof t?.name !== "string" || !t.inputSchema)
      )
        throw Error("工具清单无效");
      savePorts([
        ...ps.filter((t) => t.name !== name),
        {
          name,
          endpoint,
          file,
          tools: res.tools.slice(0, 100).map((t) => ({
            name: t.name,
            description: t.description?.slice(0, 500),
            inputSchema: t.inputSchema,
            allow: false,
          })),
        },
      ]);
      say("已发现工具，勾选后可在对话中调用");
      audit(ws, "发现 MCP 工具", name);
      label("");
      url("");
      path("");
    } catch (e) {
      say(String(e));
    } finally {
      lock(false);
    }
  }
  if (!section)
    return (
      <div className="settingIndex">
        <h3 className="settingsTitle71">智能体</h3>
        {sections.map((s, i) => {
          const Icon = [Cpu, Cable, Blocks, Brain, Timer, ShieldCheck, History][
            i
          ];
          const primary = temporary() || profiles().find((t) => !t.disabled);
          const hint = [
            primary?.model || "添加连接",
            ps.length ? ps.length + " 个连接" : "",
            ss.length ? ss.length + " 项技能" : "",
            "",
            "",
            "",
            "",
          ][i];
          return (
            <button key={s} aria-label={s} onClick={() => set(s)}>
              <Icon size={18} strokeWidth={1.65} />
              <span>{s}</span>
              {hint && <small className="crop">{hint}</small>}
              <ChevronRight size={16} />
            </button>
          );
        })}
      </div>
    );
  return (
    <div className="leafSection" key={section}>
      <button
        className="leafBack"
        onClick={() => {
          set("");
          say("");
        }}
      >
        <ArrowLeft size={16} />
        {section}
      </button>
      {section === sections[0] && <Providers ws={ws} />}
      {section === sections[1] && (
        <>
          {!local && <Share ws={ws} items={items} />}
          {ps.map((p) => (
            <details key={p.name}>
              <summary>
                {p.name} · {p.tools.length} 项工具
                {p.disabled ? " · 已停用" : ""}
              </summary>
              <div className="row">
                <small className="grow">{p.file || p.endpoint}</small>
                <button
                  onClick={() =>
                    savePorts(
                      ps.map((t) =>
                        p === t ? { ...t, disabled: !p.disabled } : t,
                      ),
                    )
                  }
                >
                  {p.disabled ? "启用" : "停用"}
                </button>
                <button onClick={() => savePorts(ps.filter((t) => t !== p))}>
                  删除
                </button>
              </div>
              {p.tools.map((t) => (
                <div key={t.name}>
                  <label className="row">
                    <input
                      type="checkbox" role="switch"
                      checked={!!t.allow}
                      onChange={() =>
                        savePorts(
                          ps.map((x) =>
                            x !== p
                              ? x
                              : {
                                  ...p,
                                  tools: p.tools.map((v) =>
                                    v === t ? { ...v, allow: !v.allow } : v,
                                  ),
                                },
                          ),
                        )
                      }
                    />
                    {p.name}/{t.name}
                  </label>
                  <code>{JSON.stringify(t.inputSchema)}</code>
                </div>
              ))}
            </details>
          ))}
          <input
            placeholder="服务名称"
            value={name}
            onChange={(e) => label(e.target.value)}
          />
          <input
            placeholder="Streamable HTTP 端点"
            value={file || endpoint}
            onChange={(e) => {
              path("");
              url(e.target.value);
            }}
          />
          <small>
            仅选择可信的独立程序。发现与调用会以当前用户权限启动，重启后需重新选择。重新发现同名服务会重置授权。
          </small>
          <div className="row">
            <button
              className="btn"
              onClick={async () => {
                try {
                  const f = await call<any>("select_stdio");
                  if (f) {
                    url(f.endpoint);
                    path(f.file);
                  }
                } catch (e) {
                  say(String(e));
                }
              }}
            >
              选择 stdio 程序
            </button>
            <span className="spacer" />
            <button
              className="btn primary"
              disabled={busy || local}
              onClick={discover}
            >
              连接并发现工具
            </button>
          </div>
        </>
      )}
      {section === sections[2] && (
        <>
          {ss.map((s) => (
            <div key={s.name} className="row settingLine">
              <details className="grow">
                <summary>
                  {s.name} · {s.match}
                </summary>
                <small>
                  v{s.version}　{s.steps.join(" → ")}
                </small>
              </details>
              <small>{s.builtIn ? "内置" : "导入"}</small>
              <button
                onClick={() =>
                  saveSkills(
                    ss.map((t) =>
                      t === s ? { ...t, disabled: !s.disabled } : t,
                    ),
                  )
                }
              >
                {s.disabled ? "启用" : "停用"}
              </button>
              {!s.builtIn && (
                <button onClick={() => saveSkills(ss.filter((t) => t !== s))}>
                  删除
                </button>
              )}
            </div>
          ))}
          <label className="btn picker">
            导入技能
            <input
              hidden
              type="file"
              accept=".json"
              onChange={async (e) => {
                try {
                  const f = e.target.files?.[0];
                  if (!f || f.size > 24000)
                    throw Error("请选择小于 24 KB 的 JSON");
                  const v = parseSkill(await f.text());
                  if (ss.some((t) => t.builtIn && t.name === v.name))
                    throw Error("请使用新的名称");
                  saveSkills([...ss.filter((t) => t.name !== v.name), v]);
                  say("导入后默认停用，请核对步骤");
                } catch (e) {
                  say(String(e));
                }
              }}
            />
          </label>
          <small>同名导入会更新技能，执行前需确认。</small>
        </>
      )}
      {section === sections[3] && (
        <>
          <label className="row">
            <input
              type="checkbox" role="switch"
              checked={memory}
              onChange={() => {
                write("history", !memory);
                save(!memory);
              }}
            />
            在这台设备保存最近 20 个会话
          </label>
          <small>按项目保存 · 关闭后仅本次可见</small>
          <button
            className="btn"
            onClick={() => {
              Object.keys(localStorage)
                .filter((k) => k.startsWith(groupKey(ws, "chat.")))
                .forEach((k) => localStorage.removeItem(k));
              window.dispatchEvent(new CustomEvent("research:clear8",{detail:groupKey(ws,"chat.")}));say("对话已清理");
            }}
          >
            清除本工作区对话
          </button>
        </>
      )}
      {section === sections[5] && (
        <>
          <label className="row">
            <input
              type="checkbox" role="switch"
              checked={local}
              onChange={() => {
                stay(!local);
                localStorage.setItem("research.localOnly", local ? "0" : "1");
              }}
            />
            仅在本机处理 · 关闭外发与 MCP 连接
          </label>
          <small>
            受限项目始终禁止外发。模型请求、工具回传和写入分别确认。独立程序拥有本机用户权限。
          </small>
          <details>
            <summary>
              本工作区智能体工具 ·{" "}
              {Object.keys(catalog).filter((k) => !blocked.includes(k)).length}{" "}
              项启用
            </summary>
            {Object.entries(catalog).map(([k, title]) => (
              <label className="row" key={k}>
                <input
                  type="checkbox" role="switch"
                  checked={!blocked.includes(k)}
                  onChange={() => {
                    const next = blocked.includes(k)
                      ? blocked.filter((v) => v !== k)
                      : [...blocked, k];
                    write("blocked", next);
                    B(next);
                  }}
                />
                {title}
              </label>
            ))}
          </details>
        </>
      )}
      {section === sections[6] && (
        <>
          {read<any[]>(groupKey(ws, "log"), []).map((v, i) => (
            <div className="row settingLine" key={i}>
              <span className="grow">{v.action}</span>
              <small>
                {v.info} · {v.at}
              </small>
            </div>
          ))}
          <small>
            保留最近 200 次调用摘要。已保存的变更可在操作历史中撤销。
          </small>
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
