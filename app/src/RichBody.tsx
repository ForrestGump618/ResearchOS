import {activeEditors} from "./editorPositions110";
import { Editor } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import { useLayoutEffect, useRef, useState, MutableRefObject } from "react";
import {
  Bold,
  Italic,
  Heading2,
  List,
  ListChecks,
  Table,
  Quote,
  Undo2,
  Redo2,
  Strikethrough,
  Code,
  Underline,
  Link2,
  MessageCircle,
  Orbit,
} from "lucide-react";
type Props = {
  value: string;
  change: (s: string) => void;
  selected: (s: string) => void;
  insert: MutableRefObject<((v: string, replace: boolean) => void) | undefined>;
  mention: () => void;
  slash: (v: boolean) => void;
  files: (files: File[]) => void;
  hint: string;
  inline?: boolean;
  ready8?: (ed: Editor | null) => void;
  tag?: () => void;
  ask?: (s: string) => void;
  comment?: (s: string) => void;
  openRef?: (id: string) => void;
};
export default function RichBody(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(props),
    instance = useRef<Editor | null>(null);
  latest.current = props;
  const [, repaint] = useState(0);
  const [url, link] = useState<string>();
  const [tip, reflow] = useState(0);
  useLayoutEffect(() => {
    if (!props.inline) return;
    let timer = 0;
    const adjust = () => {
      if (!instance.current?.state.selection.empty && !timer)
        timer = requestAnimationFrame(() => {
          timer = 0;
          reflow((t) => t + 1);
        });
    };
    window.addEventListener("scroll", adjust, true);
    window.addEventListener("resize", adjust);
    return () => {
      cancelAnimationFrame(timer);
      window.removeEventListener("scroll", adjust, true);
      window.removeEventListener("resize", adjust);
    };
  }, [props.inline]);
  useLayoutEffect(() => {
    const ed = new Editor({
      element: host.current!,
      content: props.value,
      contentType: "markdown",
      extensions: [
        StarterKit.configure({
          link: { openOnClick: false, autolink: false, linkOnPaste: false },
          underline: {},
        }),
        TaskList,
        TaskItem,
        TableKit,
        Markdown,
      ],
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-label": "正文",
          "aria-multiline": "true",
          "data-hint": props.hint,
        },
        handleClick: (_, __, ev) => {
          if ((ev.target as Element)?.closest("a")) {
            const href = (ev.target as Element)
              .closest("a")
              ?.getAttribute("href");
            if (href?.startsWith("#ros-"))
              latest.current.openRef?.(href.slice(5));
            ev.preventDefault();
            return true;
          }
          return false;
        },
        handlePaste(view, e) {
          const f = Array.from(e.clipboardData?.files || []);
          if (f.length) {
            e.stopPropagation();
            latest.current.files(f);
            return true;
          }
          return false;
        },
        handleDrop(view, e) {
          const f = Array.from(e.dataTransfer?.files || []);
          if (f.length) {
            e.stopPropagation();
            latest.current.files(f);
            return true;
          }
          return false;
        },
      },
      onUpdate({ editor }) {
        const p = latest.current;
        p.change(editor.getMarkdown());
        const { $from } = editor.state.selection;
        const line = $from.parent.textBetween(0, $from.parentOffset);
        if (/(^|\s)@$/.test(line)) p.mention();
        if (/(^|\s)#$/.test(line)) p.tag?.();
        p.slash(/(^|\s)\/$/.test(line));
      },
      onFocus() {
        repaint((v) => v + 1);
      },
      onBlur() {
        repaint((v) => v + 1);
      },
      onSelectionUpdate({ editor }) {
        const { from, to } = editor.state.selection;
        latest.current.selected(
          editor.state.doc.textBetween(from, to, " ").trim(),
        );
        repaint((v) => v + 1);
      },
    });
    instance.current = ed;
    const surface = ed.view.dom;
    activeEditors.set(surface,ed);
    props.ready8?.(ed);
    props.insert.current = (v, replace) => {
      const { from } = ed.state.selection;
      const c = ed.chain().focus();
      if (
        replace &&
        from > 1 &&
        /[@/#]$/.test(ed.state.doc.textBetween(from - 1, from))
      )
        c.deleteRange({ from: from - 1, to: from });
      if (v.includes("| ---"))
        c.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run();
      else if (v.includes("- [ ]")) c.toggleTaskList().run();
      else if (v.trim() === "##") c.toggleHeading({ level: 2 }).run();
      else if (v.includes(String.fromCharCode(96).repeat(3)))
        c.toggleCodeBlock().run();
      else c.insertContent(v, { contentType: "markdown" }).run();
    };
    return () => {
      props.ready8?.(null);
      props.insert.current = undefined;
      instance.current = null;
      activeEditors.delete(surface);
      ed.destroy();
    };
  }, []);
  useLayoutEffect(() => {
    const ed = instance.current;
    if (
      ed &&
      !ed.isFocused &&
      ed.getMarkdown() !== props.value &&
      props.value !== "" &&
      ed.getText() === ""
    )
      ed.commands.setContent(props.value, {
        contentType: "markdown",
        emitUpdate: false,
      });
  }, [props.value]);
  const tools = [
    ["加粗", Bold, "bold"],
    ["斜体", Italic, "italic"],
    ["下划线", Underline, "underline"],
    ["删除线", Strikethrough, "strike"],
    ["小标题", Heading2, "heading"],
    ["项目列表", List, "bulletList"],
    ["清单", ListChecks, "taskList"],
    ["引用段落", Quote, "blockquote"],
    ["代码块", Code, "codeBlock"],
    ["插入表格", Table, "table"],
    ["撤销格式", Undo2, "undo"],
    ["重做", Redo2, "redo"],
  ] as const;
  function run(key: string) {
    const c = instance.current!.chain().focus();
    switch (key) {
      case "heading":
        c.toggleHeading({ level: 2 }).run();
        break;
      case "table":
        c.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run();
        break;
      case "undo":
        c.undo().run();
        break;
      case "redo":
        c.redo().run();
        break;
      default:
        (c as any)["toggle" + key[0].toUpperCase() + key.slice(1)]().run();
    }
    repaint((v) => v + 1);
  }
  const ed = instance.current;
  const selection = ed?.state.selection;
  const picked =
    ed && selection && !selection.empty
      ? ed.state.doc.textBetween(selection.from, selection.to, " ")
      : "";
  const pos =
    picked && ed && !ed.isDestroyed
      ? ed.view.coordsAtPos(selection!.from)
      : null;
  const rect = host.current?.closest(".docScroll8")?.getBoundingClientRect();
  const left = (rect?.left ?? 0) + 10;
  const right = (rect?.right ?? innerWidth) - 10;
  const inView =
    !pos || !rect || (pos.top >= rect.top && pos.top < rect.bottom);
  const active = ed?.isFocused && inView && (!!picked || ed.isActive("table"));
  return (
    <div className={"rich6" + (props.inline ? " floating8" : "")}>
      {(!props.inline || active) && (
        <div
          className="bar6"
          role="toolbar"
          aria-label="正文格式"
          onMouseDown={(e) => e.preventDefault()}
          style={
            props.inline && pos
              ? {
                  position: "fixed",
                  left: Math.max(left, Math.min(right - 555, pos.left - 50)),
                  maxWidth: Math.max(100, right - left),
                  top:
                    pos.top - 54 < (rect?.top || 0)
                      ? pos.bottom + 8
                      : pos.top - 54,
                }
              : undefined
          }
        >
          {props.ask && picked && (
            <button title="问助手" onClick={() => props.ask?.(picked)}>
              <Orbit />
              问助手
            </button>
          )}
          {props.inline && picked && (
            <>
              <button
                title="添加链接"
                onClick={() =>
                  link(ed?.getAttributes("link").href || "https://")
                }
              >
                <Link2 />
              </button>
              <button title="选区讨论" onClick={() => props.comment?.(picked)}>
                <MessageCircle />
              </button>
            </>
          )}
          {tools.map(([name, Icon, key]) => (
            <button
              key={key}
              aria-label={name}
              title={name}
              aria-pressed={instance.current?.isActive(key) || false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(key)}
            >
              <Icon />
            </button>
          ))}
          {instance.current?.isActive("table") && (
            <>
              <button
                onClick={() =>
                  instance.current!.chain().focus().addRowAfter().run()
                }
              >
                加行
              </button>
              <button
                onClick={() =>
                  instance.current!.chain().focus().addColumnAfter().run()
                }
              >
                加列
              </button>
              <button
                onClick={() =>
                  instance.current!.chain().focus().deleteTable().run()
                }
              >
                移除表格
              </button>
            </>
          )}
        </div>
      )}
      {url !== undefined && (
        <form
          className="bar8 link8"
          onSubmit={(e) => {
            e.preventDefault();
            if (!url.trim()) {
              ed?.chain().focus().unsetLink().run();
              link(undefined);
              return;
            }
            try {
              const u = new URL(url.trim());
              if (!["http:", "https:"].includes(u.protocol)) return;
              ed?.chain().focus().setLink({ href: u.href }).run();
              link(undefined);
            } catch {}
          }}
        >
          <input
            aria-label="链接地址"
            type="url"
            pattern="https?://.+"
            autoFocus
            value={url}
            onChange={(e) => link(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") link(undefined);
            }}
          />
          <button className="btn primary" type="submit">
            {url ? "应用" : "移除"}
          </button>
          <button type="button" onClick={() => link(undefined)}>
            取消
          </button>
        </form>
      )}
      <div ref={host} />
    </div>
  );
}
