import { Head, Modal, IconBtn } from "../ui";
import { Minus, Settings2 } from "lucide-react";
import { Item } from "../model";
import { Actions } from "../types";
import { Desk } from "../agent/Desk";
import { excerpt } from "../agent/Conversation";
import "./assistant.css";
type Props = {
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
  a,
  project,
  target,
  pdf,
  initial,
  close,
  minimize,
  settings,
}: Props) {
  const offered = pdf && pdf.mode !== "ask" ? excerpt(pdf, target) : undefined;
  return (
    <Modal label="研究助手" cls="ra-assistant leafAgent" onClose={close}>
      <Head title="研究助手" onClose={close}>
        <IconBtn title="智能体设置" onClick={settings}>
          <Settings2 />
        </IconBtn>
        <IconBtn title="收起工作台" onClick={minimize}>
          <Minus />
        </IconBtn>
      </Head>
      <div className="ra-inner">
        <Desk settings={settings}
          key={project?.id}
          a={a}
          project={project}
          target={target}
          pdf={pdf}
          initial={offered ? "" : initial}
          offered={offered}
          close={close}
          clear={() => {}}
        />
      </div>
    </Modal>
  );
}
