import { Channel } from "@tauri-apps/api/core";
import { call } from "../bridge";
import { commands, defs } from "./engine";
import type { Call } from "./actions";
type Frame = { signature?: string; id: string; name: string; raw: string };
const replay=new WeakMap<object,string>()
export class Stream {
  private providerState=''
  text = "";
  done = false;
  private parts = new Map<number, Frame>();
  private buffer = "";
  private block = false;
  private dialect = "";
  private frame(i: number) {
    const p = this.parts.get(i);
    if (!p) throw Error("工具参数缺少对应请求");
    return p;
  }
  private decode(e: any) {
    const type = String(e.type || "");
    if (type.startsWith("response.")) {
      this.dialect = "Responses";
      const i = e.output_index;
      if (type === "response.output_text.delta") this.text += e.delta;
      if (
        type === "response.output_item.added" &&
        e.item?.type === "function_call"
      )
        this.parts.set(i, {
          id: e.item.call_id,
          name: e.item.name,
          raw: e.item.arguments || "",
        });
      if (type === "response.function_call_arguments.delta")
        this.frame(i).raw += e.delta;
      if (type === "response.function_call_arguments.done")
        this.frame(i).raw = e.arguments;
      if (
        type === "response.output_item.done" &&
        e.item?.type === "function_call"
      )
        this.parts.set(i, {
          id: e.item.call_id,
          name: e.item.name,
          raw: e.item.arguments,
        });
      if (type === "response.completed") this.done = true;
      if (
        [
          "response.incomplete",
          "response.failed",
          "response.cancelled",
        ].includes(type)
      )
        throw Error("模型未完整返回");
      return true;
    }
    if (type.startsWith("content_block_") || type.startsWith("message_")) {
      this.dialect = "Anthropic";
      if (
        type === "content_block_start" &&
        e.content_block.type === "tool_use"
      ) {
        const c = e.content_block;
        this.parts.set(e.index, {
          name: c.name,
          id: c.id,
          raw: Object.keys(c.input || {}).length ? JSON.stringify(c.input) : "",
        });
      }
      if (type === "content_block_delta") {
        if (e.delta.type === "input_json_delta")
          this.frame(e.index).raw += e.delta.partial_json;
        if (e.delta.type === "text_delta") this.text += e.delta.text;
      }
      if (
        type === "message_delta" &&
        e.delta?.stop_reason &&
        !["end_turn", "tool_use", "stop_sequence"].includes(e.delta.stop_reason)
      )
        this.block = true;
      if (type === "message_stop") this.done = true;
      return true;
    }
    if (Array.isArray(e.candidates)) {
      this.dialect = "Gemini";
      const c = e.candidates[0];
      for (const p of c?.content?.parts || []) {
        if (p.text && !p.thought) this.text += p.text;
        const f = p.functionCall;
        if (f)
          this.parts.set(this.parts.size, {
            id: f.id || "",
            name: f.name,
            raw: JSON.stringify(f.args || {}),
            signature: p.thoughtSignature,
          });
      }
      if (c?.finishReason === "STOP") this.done = true;
      else if (c?.finishReason) this.block = true;
      return true;
    }
    return false;
  }
  push(s: string) {
    this.buffer += s;
    const lines = this.buffer.split(/\r?\n/);
    this.buffer = lines.pop() || "";
    for (let line of lines) {
      line = line.trim();
      if (!line || line.startsWith(":") || line.startsWith("event:")) continue;
      line = line.replace(/^data:\s*/, "");
      if (line === "[DONE]") {
        if (!this.dialect) this.done = true;
        continue;
      }
      const obj = JSON.parse(line);
      if (obj.error) throw Error("服务返回错误，已停止接收");
      if (this.decode(obj)) continue;
      const choice = obj?.choices?.[0],
        msg = obj.message || choice?.delta || choice?.message;
      if(typeof msg?.reasoning_content==="string") this.providerState+=msg.reasoning_content;
      if (msg?.content) this.text += msg.content;
      for (const [i, t] of (msg?.tool_calls || []).entries()) {
        const f = t.function || {},
          k = t.index ?? f.index ?? (obj.message ? this.parts.size : i);
        const prev = this.parts.get(k) || { id: "", name: "", raw: "" };
        if (t.id) prev.id = t.id;
        if (f.name) prev.name += f.name;
        if (f.arguments != null)
          prev.raw +=
            typeof f.arguments === "string"
              ? f.arguments
              : JSON.stringify(f.arguments);
        this.parts.set(k, prev);
      }
      if (
        obj.done ||
        choice?.finish_reason === "stop" ||
        choice?.finish_reason === "tool_calls"
      )
        this.done = true;
      if (choice?.finish_reason === "length")
        throw Error("输出被截断，请缩小任务");
    }
  }
  finish(validate = true) {
    this.push("\n");
    if (this.block) throw Error("输出受限或已截断，未生成操作");
    if (!this.done) throw Error("响应中断，未执行任何建议");
    const parts = [...this.parts.values()];
    const ops: Call[] = parts.map((p) => ({
      name: p.name,
      arguments: JSON.parse(p.raw || "{}"),
    }));
    if (ops.length && validate) commands(ops);
    if (!this.text && !ops.length) throw Error("服务没有返回可用内容");
    const result={text:this.text,calls:ops,parts};
    if(ops.length&&this.providerState)replay.set(result,this.providerState)
    return result
  }
}
export type Result = ReturnType<Stream["finish"]>;
export function continuation(r: Result, protocol: string, summaries: string[]) {
  if (r.parts.length !== summaries.length) throw Error("调用与返回数量不符");
  if (
    ["Chat", "Anthropic", "Responses"].includes(protocol) &&
    r.parts.some((t) => !t.id)
  )
    throw Error("缺少工具调用编号");
  if (protocol === "Responses")
    return [
      ...r.parts.map((f) => ({
        type: "function_call",
        call_id: f.id,
        name: f.name,
        arguments: f.raw || "{}",
      })),
      ...r.parts.map((f, i) => ({
        type: "function_call_output",
        call_id: f.id,
        output: summaries[i],
      })),
    ];
  if (protocol === "Anthropic")
    return [
      {
        role: "assistant",
        content: [
          ...(r.text ? [{ type: "text", text: r.text }] : []),
          ...r.parts.map((f, i) => ({
            type: "tool_use",
            id: f.id,
            name: f.name,
            input: r.calls[i].arguments,
          })),
        ],
      },
      {
        role: "user",
        content: r.parts.map((f, i) => ({
          type: "tool_result",
          tool_use_id: f.id,
          content: summaries[i],
        })),
      },
    ];
  if (protocol === "Gemini")
    return [
      {
        role: "model",
        parts: r.parts.map((f, i) => ({
          functionCall: {
            ...(f.id ? { id: f.id } : {}),
            name: f.name,
            args: r.calls[i].arguments,
          },
          ...(f.signature ? { thoughtSignature: f.signature } : {}),
        })),
      },
      {
        role: "user",
        parts: r.parts.map((f, i) => ({
          functionResponse: {
            ...(f.id ? { id: f.id } : {}),
            name: f.name,
            response: { result: JSON.parse(summaries[i]) },
          },
        })),
      },
    ];
  return [
    {
      role: "assistant",
      content: r.text,
      ...(protocol==="Chat"&&replay.has(r)?{reasoning_content:replay.get(r)}:{}),
      tool_calls: r.parts.map((p, i) => ({
        ...(protocol === "Chat" ? { id: p.id, type: "function" } : {}),
        function: {
          name: p.name,
          arguments: protocol === "Chat" ? p.raw : r.calls[i].arguments,
        },
      })),
    },
    ...r.parts.map((p, i) => ({
      role: "tool",
      ...(protocol === "Chat" ? { tool_call_id: p.id } : { tool_name: p.name }),
      content: summaries[i],
    })),
  ];
}
export function transmit(
  input: {
    endpoint: string;
    protocol: string;
    model: string;
    key: string;
    text: string;
  },
  scope: unknown,
  follow: unknown[],
  onText: (s: string) => void,
  offered:unknown[]=defs,
) {
  const job = crypto.randomUUID(),
    channel = new Channel<string>(),
    decoder = new Stream();
  let failed: unknown;
  channel.onmessage = (data) => {
    if (!failed)
      try {
        decoder.push(data);
        onText(decoder.text);
      } catch (e) {
        failed = e;
      }
  };
  const promise = call("stream_agent", {
    request: { job, input, tools: offered, follow },
    scope,
    output: channel,
  }).then(async () => {
    await new Promise((r) => setTimeout(r, 50));
    if (failed) throw failed;
    return decoder.finish(false); // The graph validates each batch and feeds errors back before execution.
  });
  return {
    promise,
    cancel: () => void call("cancel_agent", { job }).catch(() => {}),
  };
}
