import { useEffect, useRef, useState } from "react";
import { Channel } from "@tauri-apps/api/core";
import { call } from "../bridge";
import { localServer } from "../commands";
import { Item } from "../model";
import { Select } from "../Select";
import { audit, off } from "./runtime";
const basic = new Set([
  "task_list",
  "task_overdue",
  "gantt_list",
  "workspace_overview",
  "project_summary",
  "calendar_list",
  "search",
]);
export function Share({ items, ws }: { items: Item[]; ws: string }) {
  const [id, choose] = useState(""),
    [info, set] = useState<{ key: string; url: string }>(),
    [err, say] = useState("");
  const live = useRef(items);
  live.current = items;
  const active = useRef(false);
  const close = () => {
    active.current = false;
    void call("stop_share").catch(() => {});
    set(undefined);
  };
  useEffect(
    () => () => {
      active.current = false;
      void call("stop_share").catch(() => {});
    },
    [],
  );
  async function start() {
    const channel = new Channel<any>();
    active.current = true;
    channel.onmessage = async ({ id: ticket, request: r }) => {
      if (!active.current) return;
      const deny = off(ws);
      const ok = (name: string) => basic.has(name) && !deny.includes(name);
      const available = live.current.filter(
        (t) =>
          (t.id === id || t.projectId === id) && !t.deleted && !t.restricted,
      );
      let value: any = {
        jsonrpc: "2.0",
        id: r.id,
        error: { code: -32601, message: "未授权" },
      };
      if (
        available.some(
          (t) => t.kind === "project" && !t.archived && t.id === id,
        ) &&
        localStorage.getItem("research.localOnly") !== "1" &&
        (["initialize", "tools/list", "ping"].includes(r.method) ||
          (r.method === "tools/call" && ok(r.params?.name)))
      ) {
        const stop = async () => {
          throw Error("仅限只读工具");
        };
        const server = localServer({
          items: available,
          project: id,
          review: stop,
          read: stop,
        });
        const init = await server({
          jsonrpc: "2.0",
          method: "initialize",
          id: r.id,
        });
        if (r.method === "initialize") {
          value = init;
          value.result.capabilities = { tools: {} };
          value.result.protocolVersion = [
            "2025-06-18",
            "2025-03-26",
            "2025-11-25",
          ].includes(r.params?.protocolVersion)
            ? r.params.protocolVersion
            : "2025-06-18";
        } else if (r.method === "ping")
          value = { jsonrpc: "2.0", id: r.id, result: {} };
        else {
          value = await server(r);
          if (value.result?.tools)
            value.result.tools = value.result.tools.filter((t: any) =>
              ok(t.name),
            );
        }
      }
      audit(
        ws,
        "本机 MCP 访问",
        String(r.params?.name || r.method).slice(0, 80),
      );
      await call("reply_share", { id: ticket, value });
    };
    try {
      const x = await call<{ url: string; key: string }>("start_share", {
        channel,
      });
      if (active.current) set(x);
      else close();
    } catch (e) {
      say(String(e));
    }
  }
  return (
    <details
      className="sharing"
      onToggle={(e) => {
        if (!e.currentTarget.open && active.current) close();
      }}
    >
      <summary>临时开放本机只读服务</summary>
      <small>
        只向持有临时令牌的本机客户端开放所选项目的检索和排期等摘要。关闭此页即停止。请勿分享令牌。
      </small>
      <div className="row">
        <Select
          aria-label="开放项目"
          value={id}
          disabled={!!info}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">选择项目</option>
          {items
            .filter((t) => t.kind === "project" && !t.archived && !t.restricted)
            .map((t) => (
              <option value={t.id} key={t.id}>
                {t.title}
              </option>
            ))}
        </Select>
        {info ? (
          <button className="btn" onClick={close}>
            停止共享
          </button>
        ) : (
          <button className="btn" disabled={!id} onClick={start}>
            开启只读服务
          </button>
        )}
      </div>
      {info && (
        <div className="row">
          <code>{info.url}</code>
          <button
            className="btn"
            onClick={() =>
              navigator.clipboard
                .writeText(info.key)
                .then(() => say("已复制，请使用 Bearer 认证"))
                .catch(() => say("剪贴板不可用"))
            }
          >
            复制令牌
          </button>
          <details>
            <summary>查看令牌</summary>
            <code>{info.key}</code>
          </details>
        </div>
      )}
      {err && <small>{err}</small>}
    </details>
  );
}
