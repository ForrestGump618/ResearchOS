import { useState, useRef } from "react";
import {
  Video,
  Check,
  Copy,
  ArrowUpRight,
  ChevronDown,
  CalendarClock,
  RefreshCw,
} from "lucide-react";
import { Item } from "./model";
import { Actions } from "./types";
import { call } from "./bridge";
import { invite11, meetingRows, when11 } from "./workspace11";
import { toast } from "sonner";

type Props = { x: Item; a: Actions; flush: () => Promise<Item> };
const labels: Record<string, string> = {
  create: "预约",
  update: "更新预约",
  cancel: "取消预约",
  get: "同步详情",
  login: "扫码登录",
  paste: "关联邀请",
};
const send = (request: Record<string, unknown>) =>
  call<any>("meeting11", { request });
export function Meeting11({ x, a, flush }: Props) {
  const [open, toggle] = useState(false),
    [invite, type] = useState(""),
    [busy, setBusy] = useState(""),
    [msg, say] = useState(""),
    [sync, choose] = useState(true);
  const [preview, confirm] = useState<{
    op: string;
    info: any;
    rev: number;
    key: string;
  }>();
  const latest = useRef(x);
  latest.current = x;
  const tm = x.tencent11,
    slot = a.items.find((t) => !t.deleted && t.meetingSlot11 === x.id);
  const key = (v: Item) =>
    JSON.stringify([v.title, v.date, v.time, v.endTime, v.tencent11]);
  const changed =
    tm?.id &&
    !tm.cancelled &&
    ["title", "date", "time", "endTime"].some((k) => tm[k] !== x[k]);
  async function run(op: string, accept = false) {
    if (busy) return;
    setBusy(op);
    say("");
    let written = false;
    try {
      const current = await flush();
      const info = current.tencent11 || {};
      if (op === "login") {
        await send({ op });
        const state = await send({ op: "status" });
        say(state.connected ? "已登录" : "请在浏览器完成登录");
        return;
      }
      if (op === "paste") {
        const parsed = invite11(invite);
        if (!parsed.url && !parsed.code) throw Error("请检查入会信息");
        await a.save(
          meetingRows(current, a.items, invite, "paste", sync),
          "已关联腾讯会议",
        );
        type("");
        toggle(false);
        return;
      }
      const request = {
        op,
        ...(info.id
          ? { id: info.id }
          : info.code && op === "get"
            ? { code: info.code }
            : {}),
        ...(["update", "create"].includes(op) ? when11(current) : {}),
      };
      if (!accept) {
        if (op === "create" && Date.parse(when11(current).start) < Date.now())
          throw Error("请选择将来的时间");
        const detail = op === "get" ? await send(request) : undefined;
        if (detail) meetingRows(current, a.items, detail, "get", sync);
        confirm({ op, info: detail, rev: current.rev, key: key(current) });
        return;
      }
      if (
        preview?.op !== op ||
        current.rev !== preview.rev ||
        key(current) !== preview.key
      )
        throw Error("会议有更新，请重新核对");
      confirm(undefined);
      const receipt =
        op === "get"
          ? preview.info
          : await send({ ...request, confirmed: true });
      written = op !== "get";
      if (key(latest.current) !== key(current)) throw Error("会议内容已变化");
      await a.save(
        meetingRows(current, a.items, receipt, op, sync),
        op === "cancel" ? "预约已取消" : "已同步腾讯会议",
      );
      toggle(false);
    } catch (e) {
      say(
        (written ? "腾讯已处理，请先核对客户端再关联。" : "") +
          String(e).replace(/^Error: /, ""),
      );
      confirm(undefined);
    } finally {
      setBusy("");
    }
  }
  const join = () => {
    try {
      void call("join_meeting11", { url: invite11(tm.url).url }).catch(a.error);
    } catch (e) {
      a.error(e);
    }
  };
  return (
    <section className="meeting11">
      <div className="row10">
        <button
          aria-expanded={open}
          onClick={() => {
            toggle(!open);
            confirm(undefined);
            say("");
          }}
          disabled={!!busy}
        >
          <Video />
          腾讯会议
          <ChevronDown size={14} />
        </button>
        {tm?.cancelled ? (
          <span>预约已取消</span>
        ) : (
          tm && (
            <>
              {tm.code && (
                <button
                  title="复制会议号"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(tm.code)
                      .then(() => toast.success("已复制会议号"))
                      .catch(a.error)
                  }
                >
                  {tm.code.replace(/(\d{3})(?=\d)/g, "$1 ")}
                  <Copy />
                </button>
              )}
              {tm.url && (
                <button onClick={join} className="action10">
                  入会
                  <ArrowUpRight />
                </button>
              )}
              {changed && <span>预约待更新</span>}
            </>
          )
        )}
        {slot && !slot.archived && (
          <button title="查看日历任务" onClick={() => a.open(slot)}>
            <CalendarClock />
            {slot.time}
          </button>
        )}
      </div>
      {open && (
        <div className="expand11">
          {!preview ? (
            <>
              <div className="row10">
                {!tm?.id && (
                  <>
                    <input
                      aria-label="粘贴腾讯会议邀请"
                      placeholder="粘贴邀请、会议号或入会链接"
                      value={invite}
                      onChange={(e) => type(e.target.value)}
                    />
                    <button
                      disabled={!invite.trim() || !!busy}
                      onClick={() => void run("paste")}
                    >
                      关联邀请
                    </button>
                  </>
                )}
                {(tm?.code || tm?.id) && !tm?.cancelled && (
                  <button disabled={!!busy} onClick={() => void run("get")}>
                    <RefreshCw />
                    同步详情
                  </button>
                )}
                {!tm?.cancelled && (
                  <button
                    className="action10"
                    disabled={!!busy || !!(tm && !tm.id)}
                    onClick={() => void run(tm?.id ? "update" : "create")}
                  >
                    {tm?.id ? "更新预约" : "在线预约"}
                  </button>
                )}
                {tm?.id && !tm.cancelled && (
                  <button disabled={!!busy} onClick={() => void run("cancel")}>
                    取消预约
                  </button>
                )}
                <button disabled={!!busy} onClick={() => void run("login")}>
                  扫码登录
                </button>
              </div>
              <div className="row10">
                {!slot && !tm?.cancelled && (
                  <button aria-pressed={sync} onClick={() => choose(!sync)}>
                    {sync && <Check />}加入日历
                  </button>
                )}
                {tm && !tm.id && (
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      void flush()
                        .then((v) =>
                          a.save(
                            [{ ...v, tencent11: undefined }],
                            "已解除关联",
                          ),
                        )
                        .catch(a.error)
                    }
                  >
                    解除关联
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="row10">
              <strong>
                {labels[preview.op]} · {preview.info?.subject || x.title}
              </strong>
              <span>
                {tm?.date && preview.op !== "create"
                  ? tm.date +
                    " " +
                    tm.time +
                    (preview.op !== "cancel" ? " → " : "")
                  : ""}
                {preview.op !== "cancel" &&
                  (preview.info
                    ? new Date(
                        Number(preview.info.start_time) * 1000,
                      ).toLocaleString()
                    : x.date + " " + x.time + " – " + x.endTime)}
              </span>
              <button disabled={!!busy} onClick={() => confirm(undefined)}>
                返回
              </button>
              <button
                className="action10"
                disabled={!!busy}
                onClick={() => void run(preview.op, true)}
              >
                确认{labels[preview.op]}
              </button>
            </div>
          )}
          {(busy || msg) && (
            <span role="status">
              {busy ? (busy === "login" ? "请在浏览器扫码" : "连接中…") : msg}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
