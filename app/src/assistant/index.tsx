import { useState, useEffect } from "react";
import { Head, Modal, IconBtn } from "../ui";
import { Resize8 } from "../Workbench";
import { WindowButtons } from "../WindowChrome";
import {
  Minus,
  Settings2,
  Maximize2,
  Minimize2,
  ArrowUpRight,
  X,
} from "lucide-react";
import { Item } from "../model";
import { Actions } from "../types";
import { Desk } from "../agent/Desk";
import { excerpt } from "../agent/Conversation";
import "./assistant.css";
type Props = {
  expanded: boolean;
  toggle: () => void;
  a: Actions;
  project?: Item;
  target?: Item;
  pdf?: import("../types").PdfHandoff;
  initial?: string;
  close: () => void;
  minimize: () => void;
  settings: () => void;
};
export function Assistant({
  expanded,
  toggle,
  a,
  project,
  target,
  pdf,
  initial,
  close,
  minimize,
  settings,
}: Props) {
  const [scope, bind] = useState(project?.id),
    [busy, lock] = useState(false);
  useEffect(() => {
    if (!busy) bind(project?.id);
  }, [busy, project?.id]);
  const current = a.projects.find((x) => x.id === scope);
  const offered = pdf && pdf.mode !== "ask" ? excerpt(pdf, target) : undefined;
  return (
    <section aria-label="研究助手" className="ra-assistant leafAgent dockAI8">
      {!expanded && (
        <Resize8
          name="agent"
          initial={Math.round(window.innerWidth * 0.4)}
          min={355}
          max={1100}
          right
        />
      )}
      <header className="bar8 aiTop8">
        <strong>助手</strong>
        <span className="spacer titleDrag" />
        <IconBtn title="智能体设置" onClick={settings}>
          <Settings2 />
        </IconBtn>
        <IconBtn
          title="在新窗口打开助手"
          onClick={() => a.detach8?.(target?.id, true)}
        >
          <ArrowUpRight />
        </IconBtn>
        <IconBtn title={expanded ? "返回分栏" : "全屏"} onClick={toggle}>
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </IconBtn>
        <IconBtn title="收起工作台" onClick={minimize}>
          <Minus />
        </IconBtn>
        <IconBtn title="关闭助手" onClick={close}>
          <X />
        </IconBtn>
        <WindowButtons />
      </header>
      <div className="ra-inner">
        <Desk
          settings={settings}
          key={scope || "all"}
          onBusy={lock}
          a={a}
          project={current}
          target={
            target &&
            (!current ||
              target.id === current.id ||
              target.projectId === current.id)
              ? target
              : undefined
          }
          pdf={pdf}
          initial={offered ? "" : initial}
          offered={offered}
          close={close}
          clear={() => {}}
        />
      </div>
    </section>
  );
}
