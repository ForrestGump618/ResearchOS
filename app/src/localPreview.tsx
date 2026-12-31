import { useEffect, useState } from "react";
import { call } from "./bridge";
import { textFile } from "./studio/project";
import type { Attachment } from "./model";
type Source = Attachment & { grant?: string; path?: string };

export function decodePreview(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 254)
    return new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
  if (bytes[0] === 254 && bytes[1] === 255)
    return new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
  if (bytes.includes(0)) throw Error("该文件不适合文本预览");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("gb18030", { fatal: true }).decode(bytes);
  }
}
export async function previewText(f: Source) {
  const value = await call<string>("view_link", {
    mode: "preview_text",
    token: f.grant,
    path: f.path,
    hash: f.hash,
  });
  try {
    return decodePreview(Uint8Array.from(atob(value), (x) => x.charCodeAt(0)));
  } catch {
    throw Error("无法识别文本编码，请打开原件查看");
  }
}
export function LocalText({ f }: { f: Source }) {
  const [value, set] = useState<{ file: Source; text: string }>();
  useEffect(() => {
    if (!f.grant || !textFile(f)) return;
    let live = true;
    const show = (text: string) => {
      if (live) set({ file: f, text });
    };
    void previewText(f).then(
      (t) => show(t.slice(0, 20000) || "空文件"),
      (e) => show(String(e)),
    );
    return () => {
      live = false;
    };
  }, [f]);
  if (!f.grant || !textFile(f)) return null;
  return (
    <pre className="localText88" aria-label={"预览 " + f.name}>
      {value?.file === f ? value.text : "读取中…"}
    </pre>
  );
}
