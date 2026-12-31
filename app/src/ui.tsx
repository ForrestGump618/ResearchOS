import React, { useEffect, useRef, useState } from "react";
import {
  X,
  CalendarDays,
  ChevronDown,
  Plus,
  Clock3,
  Search,
  FileText,
  CalendarRange,
  Folder,
  ClipboardList,
  FlaskConical,
  MessagesSquare,
  Send,
  Database,
  ChartNoAxesCombined,
  BookOpen,
  LibraryBig,
  NotebookPen,
  TestTube,
  Lightbulb,
  History,
  FileLock2,
  Monitor,
} from "lucide-react";
import { Command } from "cmdk";
import {
  FloatingPortal,
  useFloating,
  offset,
  flip,
  shift,
  autoUpdate,
  useDismiss,
  useInteractions,
  useClick,
  FloatingFocusManager,
} from "@floating-ui/react";
import { DayPicker } from "react-day-picker";
import { zhCN } from "react-day-picker/locale";
import { labels, Item, searchable, dateKey, parseDay } from "./model";

export const kinds: Record<string, typeof FileText> = {
  event: CalendarRange,
  task: ClipboardList,
  note: FileText,
  project: Folder,
  experiment: FlaskConical,
  meeting: MessagesSquare,
  delivery: Send,
  dataset: Database,
  analysis: ChartNoAxesCombined,
  method: BookOpen,
  reference: LibraryBig,
  paper: NotebookPen,
  sample: TestTube,
  question: Lightbulb,
  run: History,
  snapshot: FileLock2,
  external: Monitor,
};
export function Glyph({ kind, size = 17 }: { kind: string; size?: number }) {
  const Icon = kinds[kind] || FileText;
  return <Icon size={size} />;
}
export function IconBtn({
  title,
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={"icon " + className}
      {...props}
    >
      {children}
    </button>
  );
}
export function Modal({
  children,
  onClose,
  label,
  cls = "",
}: {
  children: React.ReactNode;
  onClose: () => void;
  label: string;
  cls?: string;
}) {
  const [quick] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.dataset.keys === "true",
  );
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const last = document.activeElement as HTMLElement;
    const el = panel.current!;
    (
      el.querySelector<HTMLElement>("[data-focus]") ||
      el.querySelector<HTMLElement>("input,button,textarea") ||
      el
    ).focus();
    const keys = (e: KeyboardEvent) => {
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        e.defaultPrevented ||
        Array.from(document.querySelectorAll("[data-modal]"))
          .filter((node) => !node.closest("[hidden]"))
          .at(-1) !== el
      )
        return;
      if (e.key === "Escape") {
        if (document.querySelector(".popover")) return;
        e.preventDefault();
        close.current();
      }
      if (e.key === "Tab") {
        const nodes = [
          ...el.querySelectorAll<HTMLElement>(
            'input:not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled),[tabindex="0"],summary',
          ),
        ].filter((n) => n.tabIndex >= 0 && n.offsetWidth > 0);
        if (!nodes.length) return;
        if (e.shiftKey && document.activeElement === nodes[0]) {
          e.preventDefault();
          nodes.at(-1)?.focus();
        }
        if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
          e.preventDefault();
          nodes[0].focus();
        }
      }
    };
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("keydown", keys);
      last?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal
        aria-label={label}
        data-modal
        ref={panel}
        tabIndex={-1}
        className={"modal " + cls + (quick ? " instant" : "")}
      >
        {children}
      </div>
    </div>
  );
}
export function Head({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  return (
    <header className="row modalHead">
      <h2>{title}</h2>
      <div className="spacer" />
      {children}
      <IconBtn title="关闭" onClick={onClose}>
        <X />
      </IconBtn>
    </header>
  );
}
export function Pop({
  button,
  children,
  cls = "btn",
  title,
}: {
  button: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  cls?: string;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context, placement } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: (title==="添加资料与工具"||title==="参考范围")?"top-start":["添加内容", "选择项目颜色", "切换项目"].includes(title || "")
      ? "bottom-start"
      : "bottom-end",
    strategy: "fixed",
    middleware: [offset(7), flip(), shift({ padding: 10 })],
    whileElementsMounted: autoUpdate,
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context),
    useDismiss(context),
  ]);
  return (
    <>
      <button
        type="button"
        ref={refs.setReference}
        className={cls}
        title={title}
        aria-label={title}
        aria-expanded={open}
        {...getReferenceProps()}
      >
        {button}
      </button>
      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false}>
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              data-side={placement}
              className="popover"
              {...getFloatingProps()}
            >
              {children(() => setOpen(false))}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}
export function DatePop({
  value,
  onChange,
}: {
  value: string;
  onChange: (date: string) => void;
}) {
  return (
    <Pop
      title="跳到日期"
      cls="dateToggle"
      button={
        <>
          <CalendarDays size={17} />
          {value.replaceAll("-", " / ")}
          <ChevronDown size={14} />
        </>
      }
    >
      {(close) => (
        <DayPicker
          mode="single"
          defaultMonth={parseDay(value)}
          selected={parseDay(value)}
          locale={zhCN}
          weekStartsOn={1}
          onSelect={(d) => {
            if (d) onChange(dateKey(d));
            close();
          }}
        />
      )}
    </Pop>
  );
}
export function Finder({
  items,
  close,
  open,
  create,
  settings,
}: {
  items: Item[];
  close: () => void;
  open: (x: Item) => void;
  create: (kind: string) => void;
  settings: () => void;
}) {
  const [q, setQ] = useState(""),
    [category, filter] = useState("");
  const filtered = items
    .filter(
      (x) =>
        (!category || category === x.kind) &&
        q
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .every((w) => searchable(x).toLowerCase().includes(w)),
    )
    .slice(0, 75);
  const commands = [
    "note",
    "event",
    "project",
    "analysis",
    "reference",
    "task",
    "dataset",
  ].filter((k) => ("新建" + labels[k]).includes(q.trim()) && !category);
  return (
    <Modal label="全局搜索" onClose={close} cls="finder">
      <Command
        shouldFilter={false}
        label="搜索"
        onKeyDownCapture={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229)
            e.stopPropagation();
        }}
      >
        <div className="row searchField">
          <Search />
          <Command.Input
            data-focus
            placeholder="搜索标题、正文、文件或命令"
            value={q}
            onValueChange={setQ}
          />
          <IconBtn title="关闭" onClick={close}>
            <X />
          </IconBtn>
        </div>
        <div className="row finderFilters">
          {["", "project", "task", "note", "reference", "dataset", "paper"].map(
            (k) => (
              <button
                key={k}
                className={category === k ? "active" : ""}
                onClick={() => filter(k)}
              >
                {labels[k] || "全部"}
              </button>
            ),
          )}
        </div>
        <Command.List>
          <Command.Empty>没有匹配的记录</Command.Empty>
          {filtered.length > 0 && (
            <Command.Group heading={q ? "记录" : "最近使用"}>
              {filtered.map((x) => (
                <Command.Item key={x.id} value={x.id} onSelect={() => open(x)}>
                  <Glyph kind={x.kind} />
                  <div className="grow">
                    <b>{q ? context(x.title, q) : x.title}</b>
                    {q && x.body && <small>{context(x.body, q)}</small>}
                  </div>
                  <small>
                    {labels[x.kind]}　{x.date}
                  </small>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          {(commands.length > 0 ||
            (!category && "打开工作区设置".includes(q))) && (
            <Command.Group heading="操作">
              {commands.map((k) => (
                <Command.Item
                  value={"create_" + k}
                  key={k}
                  onSelect={() => create(k)}
                >
                  <Plus />
                  新建{labels[k]}
                </Command.Item>
              ))}
              {!category && "打开工作区设置".includes(q) && (
                <Command.Item value="settings" onSelect={settings}>
                  <Clock3 />
                  打开工作区设置
                </Command.Item>
              )}
            </Command.Group>
          )}
        </Command.List>
        <footer className="row">
          <kbd>↑ ↓</kbd>选择 <kbd>Enter</kbd> 打开 <span className="spacer" />
          <kbd>Esc</kbd>关闭
        </footer>
      </Command>
    </Modal>
  );
}
function context(s: string, q: string) {
  const i = s.toLowerCase().indexOf(q.toLowerCase());
  return i < 0 ? (
    s.slice(0, 60)
  ) : (
    <>
      {s.slice(Math.max(0, i - 20), i)}
      <mark>{s.slice(i, i + q.length)}</mark>
      {s.slice(i + q.length, i + q.length + 38)}
    </>
  );
}
