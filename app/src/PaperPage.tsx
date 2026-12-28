import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { flatten, Mark } from "./pdfTools";
type Props = {
  doc: PDFDocumentProxy;
  n: number;
  width: number;
  angle: number;
  marks: Mark[];
  needle: string;
  thumb?: boolean;
  onPick?: (n: number, text: string, offset: number) => void;
};
function textSpans(root: HTMLElement) {
  let text = "";
  const positions: { node: Text; i: number }[] = [];
  const nodes = root.querySelectorAll("span");
  for (const s of nodes) {
    const node = s.firstChild;
    if (!(node instanceof Text)) continue;
    for (let i = 0; i < node.length; i++) {
      const word = flatten(node.data[i]);
      text += word;
      for (let k = 0; k < word.length; k++) positions.push({ node, i });
    }
  }
  return { text, positions };
}
function decorate(
  root: HTMLElement,
  overlay: HTMLElement,
  needle: string,
  marks: Mark[],
) {
  overlay.replaceChildren();
  if (!needle && !marks.length) return;
  const { text, positions } = textSpans(root);
  const box = overlay.getBoundingClientRect();
  const paint = (query: string, highlight: string, offset?: number) => {
    const q = flatten(query);
    if (!q) return;
    let at =
      offset !== undefined && text.startsWith(q, offset)
        ? offset
        : text.indexOf(q);
    for (let count = 0; at >= 0 && count < 180; count++) {
      const first = positions[at],
        last = positions[at + q.length - 1];
      if (!first || !last) return;
      const range = new Range();
      range.setStart(first.node, first.i);
      range.setEnd(last.node, last.i + 1);
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        const el = document.createElement("i");
        if (offset === undefined) el.dataset.hit = "true";
        Object.assign(el.style, {
          left: r.left - box.left + "px",
          top: r.top - box.top + "px",
          width: r.width + "px",
          height: r.height + "px",
          backgroundColor: highlight,
        });
        overlay.append(el);
      }
      if (offset !== undefined) break;
      at = text.indexOf(q, at + q.length);
    }
  };
  for (const mark of marks)
    paint(mark.quote, mark.color || "#ead37e", mark.offset ?? 0);
  paint(needle, "#e6ae7c");
}
export function PaperPage({
  doc,
  n,
  width,
  angle,
  thumb,
  marks,
  needle,
  onPick,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null),
    layer = useRef<HTMLDivElement>(null),
    ink = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const [active, activate] = useState(false),
    [ratio, shape] = useState(1.36),
    [error, fail] = useState(""),
    [ready, set] = useState(false);
  useEffect(() => {
    const el = wrap.current!;
    const io = new IntersectionObserver(
      (entries) => activate(entries[0].isIntersecting),
      { root: el.closest(".scroll"), rootMargin: thumb ? "180px" : "480px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const el = canvas.current!,
      container = layer.current;
    if (!active || !width) return;
    let cancelled = false,
      abort = () => {};
    fail("");
    set(false);
    void (async () => {
      const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const p = await doc.getPage(n);
      if (cancelled) return;
      const rotation = (p.rotate + angle) % 360,
        v = p.getViewport({ scale: 1, rotation });
      const scale = width / v.width,
        vp = p.getViewport({ scale, rotation });
      shape(vp.height / vp.width);
      const dpr = Math.min(
        2,
        window.devicePixelRatio || 1,
        4096 / vp.width,
        5000 / vp.height,
        Math.sqrt(10000000 / (vp.width * vp.height)),
      );
      el.width = Math.floor(vp.width * dpr);
      el.height = Math.floor(vp.height * dpr);
      const render = p.render({
        canvasContext: el.getContext("2d")!,
        viewport: vp,
        transform: [dpr, 0, 0, dpr, 0, 0],
      });
      abort = () => render.cancel();
      await render.promise;
      if (cancelled) return;
      if (container && !thumb) {
        container.replaceChildren();
        container.style.setProperty("--scale-factor", String(scale));
        const src = await p.getTextContent();
        if (cancelled) return;
        const t = new lib.TextLayer({
          textContentSource: src,
          container,
          viewport: vp,
        });
        abort = () => t.cancel();
        await t.render();
      }
      if (!cancelled) set(true);
    })().catch((e) => {
      if (!cancelled) fail(String(e));
    });
    return () => {
      cancelled = true;
      abort();
      container?.replaceChildren();
      ink.current?.replaceChildren();
      el.width = 1;
      el.height = 1;
    };
  }, [doc, n, width, angle, active, thumb]);
  useEffect(() => {
    if (active && ready && layer.current && ink.current)
      decorate(layer.current, ink.current, needle, marks);
  }, [needle, marks, ready, active]);
  return (
    <div
      ref={wrap}
      className={"paperSheet" + (thumb ? " paperMini" : "")}
      style={{ width, height: width * ratio }}
      data-sheet={n}
      onMouseUp={() => {
        const s = window.getSelection();
        if (!layer.current || !s?.rangeCount || s.isCollapsed) return;
        const r = s.getRangeAt(0);
        if (
          !layer.current.contains(r.startContainer) ||
          !layer.current.contains(r.endContainer)
        )
          return;
        const left = document.createRange();
        left.selectNodeContents(layer.current);
        left.setEnd(r.startContainer, r.startOffset);
        onPick?.(
          n,
          s.toString().trim().slice(0, 6000),
          flatten(left.toString()).length,
        );
      }}
    >
      <canvas hidden={!active || !ready} ref={canvas} />
      {!thumb && (
        <>
          <div className="pdfInk" ref={ink} />
          <div className="paperText" ref={layer} />
        </>
      )}
      {error ? (
        <span role="alert">{error}</span>
      ) : (
        !ready && <span className="sheetPending">{n}</span>
      )}
    </div>
  );
}
