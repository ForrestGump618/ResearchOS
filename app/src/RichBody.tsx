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
};
export default function RichBody(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(props),
    instance = useRef<Editor | null>(null);
  latest.current = props;
  const [, repaint] = useState(0);
  useLayoutEffect(() => {
    const ed = new Editor({
      element: host.current!,
      content: props.value,
      contentType: "markdown",
      extensions: [
        StarterKit.configure({
          link: { openOnClick: false, autolink: false, linkOnPaste: false },
          underline: false,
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
            ev.preventDefault();
            return true;
          }
          return false;
        },
        handlePaste(view, e) {
          const f = Array.from(e.clipboardData?.files || []);
          if (f.length) {
            latest.current.files(f);
            return true;
          }
          return false;
        },
        handleDrop(view, e) {
          const f = Array.from(e.dataTransfer?.files || []);
          if (f.length) {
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
        p.slash(/(^|\s)\/$/.test(line));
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
    props.insert.current = (v, replace) => {
      const { from } = ed.state.selection;
      const c = ed.chain().focus();
      if (
        replace &&
        from > 1 &&
        /[@/]$/.test(ed.state.doc.textBetween(from - 1, from))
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
      props.insert.current = undefined;
      instance.current = null;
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
  return (
    <div className="rich6">
      <div className="bar6" role="toolbar" aria-label="正文格式">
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
      <div ref={host} />
    </div>
  );
}
