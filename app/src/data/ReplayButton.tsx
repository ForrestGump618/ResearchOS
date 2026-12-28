import { useState } from "react";
import { CircleCheck, RotateCw, TriangleAlert } from "lucide-react";
import type { Item } from "../model";
import { replayQuery } from "./replay81";
import { toast } from "sonner";

export function ReplayButton({ note, items }: { note: Item; items: Item[] }) {
  const [mode, show] = useState("");
  const Icon =
    mode === "一致"
      ? CircleCheck
      : mode === "有差异"
        ? TriangleAlert
        : RotateCw;
  return (
    <button
      className="replay81"
      disabled={mode === "复算中"}
      title={"用原表复算 · " + note.title}
      onClick={async () => {
        show("复算中");
        try {
          const { matches } = await replayQuery(note, items);
          show(matches ? "一致" : "有差异");
        } catch (e) {
          show("");
          toast.error(String(e).replace(/^Error: /, ""));
        }
      }}
    >
      <Icon size={15} />
      {mode === "复算中" ? mode : "复算" + mode}
    </button>
  );
}
