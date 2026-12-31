import { useState, useEffect } from "react";
import { Head, Modal, IconBtn, Pop } from "../ui";
import { Resize8 } from "../Workbench";
import { WindowButtons } from "../WindowChrome";
import {
  Ellipsis, PanelRightClose, BookMarked,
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
      <div className="ra-inner">
        <Desk
          chrome={
            <>
              <Pop title="更多助手选项" cls="icon" button={<Ellipsis/>}>{dismiss=><div className="menu10 moreAssistant11">
                <button onClick={()=>{dismiss();settings()}}><Settings2/>模型与设置</button>
                <button onClick={()=>{dismiss();a.switchOpen()}}><PanelRightClose/>工作区管理</button>
                <button onClick={()=>{dismiss();window.dispatchEvent(new CustomEvent("ros:prompts11"))}}><BookMarked/>常用提示</button>
                <button onClick={()=>{dismiss();a.detach8?.(target && (!current || target.id===current.id || target.projectId===current.id) ? target.id : current?.id,true)}}><ArrowUpRight/>在新窗口打开助手</button>
                <button onClick={()=>{dismiss();toggle()}}>{expanded?<Minimize2/>:<Maximize2/>}{expanded?"返回分栏":"全屏"}</button>
              </div>}</Pop>
              <IconBtn title="关闭助手" onClick={close}><X/></IconBtn>
              <WindowButtons />
            </>
          }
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
