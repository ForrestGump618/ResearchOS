import { useRef, useState, useEffect } from "react";
import { UserRound, Upload, ZoomIn, ZoomOut } from "lucide-react";
import { Modal, Head } from "./ui";
import { gallery } from "./avatars";
import { saveAvatar } from "./bridge";
export async function checkImage(file: File) {
  if (file.size > 10 * 1024 ** 2) throw Error("图片超过 10 MiB");
  const data = new Uint8Array(await file.arrayBuffer()),
    view = new DataView(data.buffer);
  const text = (i: number, n: number) =>
    String.fromCharCode(...data.slice(i, i + n));
  let w = 0,
    h = 0,
    type = "";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") {
    type = "image/png";
    w = view.getUint32(16);
    h = view.getUint32(20);
    for (let p = 8; p + 8 < data.length; p += view.getUint32(p) + 12) {
      if (text(p + 4, 4) === "acTL") throw Error("请选择静态图片");
    }
  } else if (text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    type = "image/webp";
    const fmt = text(12, 4);
    if (fmt === "VP8X") {
      if (data[20] & 2) throw Error("请选择静态图片");
      w = (view.getUint32(24, true) & 0xffffff) + 1;
      h = (view.getUint32(27, true) & 0xffffff) + 1;
    }
    if (fmt === "VP8 ") {
      w = view.getUint16(26, true) & 16383;
      h = view.getUint16(28, true) & 16383;
    }
    if (fmt === "VP8L") {
      const raw = view.getUint32(21, true);
      w = (raw & 16383) + 1;
      h = ((raw >> 14) & 16383) + 1;
    }
  } else if (
    data[0] === 255 &&
    data[1] === 216 &&
    data.at(-2) === 255 &&
    data.at(-1) === 217
  ) {
    type = "image/jpeg";
    for (let p = 2; p + 8 < data.length; ) {
      if (data[p++] !== 255) break;
      while (data[p] === 255) p++;
      const marker = data[p++];
      if (
        [
          192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207,
        ].includes(marker)
      ) {
        h = view.getUint16(p + 3);
        w = view.getUint16(p + 5);
        break;
      }
      const len = view.getUint16(p);
      if (len < 2) break;
      p += len;
    }
  }
  if (!w || !h || (file.type && type !== file.type))
    throw Error("图片已损坏或类型不符，请选择 PNG、JPEG 或 WebP");
  if (w * h > 40000000) throw Error("图片超过 4000 万像素");
}
export function Avatar({
  avatar,
  close,
  changed,
}: {
  avatar?: string;
  close: () => void;
  changed: (data?: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<HTMLImageElement>(),
    [error, err] = useState(""),
    [busy, lock] = useState(false);
  const [pos, place] = useState({ x: 0, y: 0, z: 1 }),
    drag = useRef<number[]>([]),
    seq = useRef(0);
  function draw(p: typeof pos, source = img) {
    if (!source || !canvas.current) return;
    const scale = (p.z * 512) / Math.min(source.width, source.height),
      w = scale * source.width,
      h = scale * source.height;
    const x = Math.max((512 - w) / 2, Math.min((w - 512) / 2, p.x)),
      y = Math.max((512 - h) / 2, Math.min((h - 512) / 2, p.y));
    const ctx = canvas.current.getContext("2d")!;
    ctx.fillStyle = "#eeeeee";
    ctx.fillRect(0, 0, 512, 512);
    ctx.drawImage(source, (512 - w) / 2 + x, (512 - h) / 2 + y, w, h);
    place({ x, y, z: p.z });
  }
  async function load(source: File | string) {
    const v = ++seq.current;
    lock(true);
    err("");
    let url = "";
    try {
      if (typeof source !== "string") await checkImage(source);
      const a = new Image();
      url = typeof source === "string" ? source : URL.createObjectURL(source);
      a.src = url;
      await a.decode();
      if (v !== seq.current) return;
      if (a.naturalWidth * a.naturalHeight > 40000000)
        throw Error("图片超过 4000 万像素");
      setImg(a);
      draw({ x: 0, y: 0, z: 1 }, a);
      canvas.current?.focus();
    } catch (e) {
      if (v === seq.current)
        err(
          e instanceof Error && !(e instanceof DOMException)
            ? e.message
            : "图片解码失败，请重新选择",
        );
    } finally {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      if (v === seq.current) lock(false);
    }
  }
  useEffect(() => {
    if (avatar) void load(avatar);
  }, []);
  async function save(data: string | null) {
    lock(true);
    try {
      changed((await saveAvatar(data)) || undefined);
    } catch (e) {
      err(String(e));
      lock(false);
    }
  }
  return (
    <Modal label="个人头像" onClose={close} cls="avatarModal">
      <Head title="个人头像" onClose={close} />
      <div className="crop">
        {!img && <UserRound size={100} />}
        <canvas
          width={512}
          height={512}
          ref={canvas}
          aria-label="拖动或用方向键微调"
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = [e.clientX, e.clientY, pos.x, pos.y];
          }}
          onPointerMove={(e) => {
            if (
              !e.currentTarget.hasPointerCapture(e.pointerId) ||
              !drag.current.length
            )
              return;
            const [a, b, x, y] = drag.current;
            draw({
              ...pos,
              x: x + ((e.clientX - a) * 512) / e.currentTarget.clientWidth,
              y: y + ((e.clientY - b) * 512) / e.currentTarget.clientHeight,
            });
          }}
          onKeyDown={(e) => {
            if (!e.key.startsWith("Arrow")) return;
            e.preventDefault();
            draw({
              ...pos,
              x: pos.x + ({ ArrowLeft: -4, ArrowRight: 4 }[e.key] || 0),
              y: pos.y + ({ ArrowUp: -4, ArrowDown: 4 }[e.key] || 0),
            });
          }}
        />
      </div>
      <div className="row center">
        <ZoomOut />
        <input
          aria-label="缩放"
          type="range"
          min="1"
          max="3"
          step=".01"
          value={pos.z}
          disabled={!img}
          onChange={(e) => draw({ ...pos, z: +e.target.value })}
        />
        <ZoomIn />
      </div>
      <input
        type="file"
        hidden
        ref={file}
        accept="image/png,image/webp,image/jpeg"
        onChange={(e) => {
          if (e.target.files?.[0]) void load(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <div className="row center portraits">
        {gallery.map((g) => (
          <button
            type="button"
            key={g.name}
            disabled={busy}
            aria-label={"选择" + g.name + "头像"}
            title={g.name}
            onClick={() => load(g.image)}
          >
            <img alt="" src={g.image} />
          </button>
        ))}
        <button
          className="btn"
          data-focus
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          <Upload />
          选择本地图片
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <footer className="row">
        <button disabled={busy} onClick={() => save(null)}>
          恢复默认
        </button>
        <span className="spacer" />
        <button className="btn" onClick={close}>
          取消
        </button>
        <button
          className="btn primary"
          disabled={busy || !img || !!error}
          onClick={() => save(canvas.current!.toDataURL())}
        >
          保存
        </button>
      </footer>
    </Modal>
  );
}
