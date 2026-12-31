import { useState, useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "@tauri-apps/api/core";
import {
  Minus,
  Square,
  Copy,
  X,
  Search,
  FilePlus,
  ClipboardPaste,
  Scissors,
  TextSelect,
  RotateCcw,
  Settings2,
} from "lucide-react";
import { IconBtn } from "./ui";
import { toast } from "sonner";
import { createPortal } from "react-dom";

// Only start native movement after a drag gesture, leaving both clicks for dblclick.
export function installChrome(
  w: Pick<
    ReturnType<typeof getCurrentWindow>,
    "startDragging" | "toggleMaximize"
  >,
) {
  let start: { x: number; y: number } | undefined;
  const stop = () => {
    start = undefined;
  };
  const region = (e: MouseEvent) => {
    const el = e.target;
    return (
      el instanceof Element &&
      el.closest(".topbar,.aiTop8,.loading,.shell>.rail") &&
      !el.closest(
        "button, a, input, textarea, label,select,[role=button],[role=combobox],[contenteditable=true],.popover,.windowButtons,.ros-menu,.projectList,.switch:not(.arrows)",
      )
    );
  };
  const down = (e: MouseEvent) => {
    stop();
    if (e.button === 0 && region(e)) {
      start = { x: e.screenX, y: e.screenY };
      e.preventDefault();
    }
  };
  const move = (e: MouseEvent) => {
    if (!(e.buttons & 1)) {
      stop();
      return;
    }
    if (!start || Math.hypot(e.screenX - start.x, e.screenY - start.y) < 4)
      return;
    stop();
    e.preventDefault();
    void w.startDragging().catch((e) => toast.error(String(e)));
  };
  const dbl = (e: MouseEvent) => {
    if (e.button === 0 && region(e)) {
      stop();
      e.preventDefault();
      void w.toggleMaximize().catch((e) => toast.error(String(e)));
    }
  };
  document.addEventListener("mousedown", down, true);
  document.addEventListener("mousemove", move, true);
  document.addEventListener("mouseup", stop, true);
  document.addEventListener("dblclick", dbl, true);
  window.addEventListener("blur", stop);
  return () => {
    document.removeEventListener("mousedown", down, true);
    document.removeEventListener("mousemove", move, true);
    document.removeEventListener("mouseup", stop, true);
    document.removeEventListener("dblclick", dbl, true);
    window.removeEventListener("blur", stop);
  };
}
export function WindowButtons() {
  const [max, set] = useState(false);
  useEffect(() => {
    if (!isTauri() || !("metadata" in (window as any).__TAURI_INTERNALS__))
      return;
    const releaseChrome = installChrome(getCurrentWindow());
    let cancelled = false;
    const refresh = () => {
      void getCurrentWindow()
        .isMaximized()
        .then((m) => {
          if (!cancelled) set(m);
        })
        .catch(() => {});
    };
    refresh();
    window.addEventListener("resize", refresh);
    return () => {
      releaseChrome();
      cancelled = true;
      window.removeEventListener("resize", refresh);
    };
  }, []);
  function action(which: "minimize" | "toggleMaximize" | "close") {
    if (isTauri())
      void getCurrentWindow()
        [which]()
        .catch((e) => toast.error(String(e)));
  }
  return (
    <div className={"windowButtons"+(typeof navigator!=="undefined"&&navigator.platform?.startsWith("Mac")?" macControls88":"")}>
      <IconBtn title="最小化" onClick={() => action("minimize")}>
        <Minus size={16} />
      </IconBtn>
      <IconBtn
        title={max ? "还原窗口" : "最大化"}
        onClick={() => action("toggleMaximize")}
      >
        {max ? <Copy size={14} /> : <Square size={13} />}
      </IconBtn>
      <IconBtn title="关闭窗口" onClick={() => action("close")}>
        <X size={17} />
      </IconBtn>
    </div>
  );
}

type Context = {
  left: number;
  top: number;
  target: HTMLElement;
  text: string;
  editable?: HTMLInputElement | HTMLTextAreaElement;
};
export function DesktopMenus({
  onNew,
  search,
  settings,
}: {
  onNew: () => void;
  search: () => void;
  settings: () => void;
}) {
  const [menu, show] = useState<Context>(),
    [tip, setTip] = useState<{ text: string; top: number; left: number }>();
  const popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer = 0;
    const dismiss = () => {
      clearTimeout(timer);
      setTip(undefined);
    };
    const over = (e: Event) => {
      const el =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>("[title],[data-tip]")
          : null;
      dismiss();
      if (!el || !(el instanceof HTMLElement)) return;
      if (el.title) {
        el.dataset.tip = el.title;
        el.removeAttribute("title");
      }
      if (el.matches(".ros-trigger,.slot,.plusSlot")) return;
      const content = el.dataset.tip;
      if (!content || (!el.matches(".tile") && content === el.innerText))
        return;
      timer = window.setTimeout(
        () => {
          if (
            el.isConnected &&
            el.getClientRects().length &&
            !el.closest("[hidden]")
          ) {
            const r = el.getBoundingClientRect();
            setTip({
              text: content,
              top: r.bottom > innerHeight - 66 ? r.top - 40 : r.bottom + 8,
              left: Math.min(
                innerWidth - 132,
                Math.max(132, r.left + r.width / 2),
              ),
            });
          }
        },
        e.type === "focusin" ? 620 : 470,
      );
    };
    const context = (e: MouseEvent) => {
      e.preventDefault();
      dismiss();
      const target = e.target as HTMLElement;
      const editable =
        (target instanceof HTMLTextAreaElement ||
          (target instanceof HTMLInputElement &&
            ["text", "url", "search", "tel"].includes(target.type))) &&
        !target.disabled &&
        !target.readOnly
          ? target
          : undefined;
      const text =
        (editable
          ? editable.value.slice(
              editable.selectionStart || 0,
              editable.selectionEnd || 0,
            )
          : window.getSelection()?.toString()) || "";
      if (target instanceof HTMLInputElement && target.type === "password")
        return;
      if (!editable && !text && document.querySelector("[data-modal]")) return;
      show({
        target,
        editable,
        text,
        left: Math.min(e.clientX, innerWidth - 200),
        top: Math.min(e.clientY, innerHeight - 220),
      });
    };
    const down = (e: Event) => {
      dismiss();
      if (!popup.current?.contains(e.target as Node)) show(undefined);
    };
    const esc = (e: KeyboardEvent) => {
      dismiss();
      if (e.key === "Escape" && popup.current) {
        e.stopPropagation();
        e.preventDefault();
        show(undefined);
      }
    };
    document.addEventListener("contextmenu", context);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerout", dismiss);
    document.addEventListener("keydown", esc, true);
    document.addEventListener("focusin", over);
    window.addEventListener("blur", down);
    window.addEventListener("wheel", down);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("contextmenu", context);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerover", over);
      document.removeEventListener("pointerout", dismiss);
      document.removeEventListener("keydown", esc, true);
      document.removeEventListener("focusin", over);
      window.removeEventListener("blur", down);
      window.removeEventListener("wheel", down);
    };
  }, []);
  const doIt = (f: () => unknown) => {
    show(undefined);
    menu?.target.focus({ preventScroll: true });
    Promise.resolve()
      .then(f)
      .catch(() => toast.error("请使用键盘快捷键操作剪贴板"));
  };
  return createPortal(
    <>
      {tip && !menu && (
        <div
          role="tooltip"
          className="floatTip"
          style={{ top: tip.top, left: tip.left }}
        >
          {tip.text}
        </div>
      )}
      {menu && (
        <div
          role="menu"
          ref={popup}
          className="popover menu context"
          style={{ left: menu.left, top: menu.top }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {menu.text && (
            <button
              onClick={() =>
                doIt(() => navigator.clipboard.writeText(menu.text))
              }
            >
              <Copy />
              复制
            </button>
          )}
          {menu.editable ? (
            <>
              {menu.text && (
                <button onClick={() => doIt(() => document.execCommand("cut"))}>
                  <Scissors />
                  剪切
                </button>
              )}
              <button
                onClick={() =>
                  doIt(async () => {
                    const s = await navigator.clipboard.readText();
                    if (s) document.execCommand("insertText", false, s);
                  })
                }
              >
                <ClipboardPaste />
                粘贴
              </button>
              <button onClick={() => doIt(() => menu.editable?.select())}>
                <TextSelect />
                全选
              </button>
              <button onClick={() => doIt(() => document.execCommand("undo"))}>
                <RotateCcw />
                撤销输入
              </button>
            </>
          ) : (
            !document.querySelector("[data-modal]") && (
              <>
                <button onClick={() => doIt(onNew)}>
                  <FilePlus />
                  新建
                </button>
                <button onClick={() => doIt(search)}>
                  <Search />
                  全局搜索
                </button>
                <button onClick={() => doIt(settings)}>
                  <Settings2 />
                  工作区设置
                </button>
              </>
            )
          )}
        </div>
      )}
    </>,
    document.body,
  );
}
