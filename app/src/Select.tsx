import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SelectHTMLAttributes,
} from "react";
import {
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useDismiss,
  useFloating,
  useInteractions,
} from "@floating-ui/react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import "./select.css";

type Choice = {
  index: number;
  label: string;
  disabled: boolean;
  selected: boolean;
  group: string;
};
function readOptions(node: HTMLSelectElement): Choice[] {
  return Array.from(node.options)
    .filter((o) => !o.hidden && !o.parentElement?.hidden)
    .map((o) => {
      const group =
        o.parentElement instanceof HTMLOptGroupElement ? o.parentElement : null;
      return {
        index: o.index,
        label: o.label || o.text || o.value || "未选择",
        selected: o.selected,
        group: group?.label || "",
        disabled: o.disabled || !!group?.disabled,
      };
    });
}
const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase().trim();

/** The select remains the form's single source of truth. Reading its options
 * after render also covers optgroups, fragments, labels and implicit values. */
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  const {
    className = "",
    disabled,
    multiple,
    autoFocus,
    style,
    tabIndex,
  } = props;
  const id = useId();
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [open, setOpen] = useState(false);
  const [active, highlight] = useState(-1);
  const [query, filter] = useState("");
  const [name, setName] = useState("");
  const [wideSearch, enableSearch] = useState(false);
  const visible = choices.filter(
    (o) => !query || fold(o.label + " " + o.group).includes(fold(query)),
  );
  const enabled = visible.filter((o) => !o.disabled);
  const focused = enabled.find((o) => o.index === active) || enabled[0];
  const searchable = choices.length > 7 || wideSearch;
  const widest = choices.reduce((n, o) => Math.max(n, [...o.label].length), 0);
  const menuMin = searchable ? 196 : widest <= 2 ? 104 : widest <= 4 ? 126 : 156;
  const value =
    choices
      .filter((o) => o.selected)
      .map((o) => o.label)
      .join("、") || "未选择";
  const label = props["aria-label"] || name || props.title || "选择";
  const { refs, context, floatingStyles } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "bottom-start",
    strategy: "fixed",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(5),
      flip({ padding: 9 }),
      shift({ padding: 9 }),
      size({
        padding: 9,
        apply({ availableWidth, availableHeight, rects, elements }) {
          const width = Math.max(1, Math.floor(availableWidth));
          Object.assign(elements.floating.style, {
            minWidth:
              Math.min(width, Math.max(rects.reference.width, menuMin)) + "px",
            maxWidth:
              Math.min(width, Math.max(390, rects.reference.width)) + "px",
            maxHeight:
              Math.max(1, Math.min(376, Math.floor(availableHeight))) + "px",
          });
        },
      }),
    ],
  });
  const dismiss = useDismiss(context, { escapeKey: false });
  const { getFloatingProps, getReferenceProps } = useInteractions([dismiss]);
  function sync() {
    const el = native.current;
    if (!el) return;
    const next = readOptions(el);
    setChoices((old) =>
      JSON.stringify(old) === JSON.stringify(next) ? old : next,
    );
    const outer = el.labels?.[0];
    if (outer) {
      const clean = outer.cloneNode(true) as HTMLElement;
      clean.querySelectorAll(".ros-select,svg").forEach((x) => x.remove());
      setName(clean.textContent?.trim() || "");
    }
  }
  useLayoutEffect(sync, [
    props.children,
    props.value,
    props.defaultValue,
    multiple,
  ]);
  useLayoutEffect(() => {
    if (autoFocus) trigger.current?.focus();
    const form = native.current?.form;
    const reset = () => queueMicrotask(sync);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [autoFocus, props.form]);
  useLayoutEffect(() => {
    if (disabled) setOpen(false);
    if (open) (search.current || box.current)?.focus({ preventScroll: true });
  }, [open, searchable, disabled]);
  // A trigger may live in a FloatingFocusManager popover. Moving focus into its
  // portalled list is still inside this control. Do not dismiss the parent.
  useLayoutEffect(() => {
    const el = trigger.current;
    const internal = (e: FocusEvent) => {
      if (
        e.relatedTarget instanceof Element &&
        e.relatedTarget.closest(".ros-menu")
      )
        e.stopPropagation();
    };
    el?.addEventListener("focusout", internal);
    return () => el?.removeEventListener("focusout", internal);
  }, []);
  useLayoutEffect(() => {
    if (open)
      document
        .getElementById(id + "-option-" + focused?.index)
        ?.scrollIntoView({ block: "nearest" });
  }, [focused?.index, id, open, query]);
  function show(initial = "") {
    const el = native.current;
    if (!el || disabled || el.matches(":disabled")) return;
    trigger.current?.focus({ preventScroll: true });
    filter(initial);
    enableSearch(!!initial);
    highlight(initial ? -1 : el.selectedIndex);
    setOpen(true);
  }
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function choose(o?: Choice) {
    const el = native.current;
    if (!el || disabled || !o || o.disabled) return;
    const target = el.options[o.index];
    if (!target || target.disabled || target.hidden) return;
    if (!multiple) close();
    if (!multiple && target.selected) return;
    if (multiple) target.selected = !target.selected;
    else el.selectedIndex = o.index;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    queueMicrotask(sync);
  }
  function key(e: KeyboardEvent<HTMLElement>) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      e.stopPropagation();
      return;
    }
    if (!open) {
      if (
        ["Enter", " ", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)
      ) {
        e.preventDefault();
        e.stopPropagation();
        show();
        if (e.key === "Home") highlight(enabled[0]?.index ?? -1);
        if (e.key === "End")
          highlight(enabled[enabled.length - 1]?.index ?? -1);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        show(e.key);
      }
      return;
    }
    if (e.key === "Tab") {
      close();
      return;
    }
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "Enter" || (e.key === " " && !searchable)) {
      e.preventDefault();
      choose(focused);
      return;
    }
    if (
      e.key === "ArrowDown" ||
      e.key === "ArrowUp" ||
      e.key === "Home" ||
      e.key === "End" ||
      e.key === "PageUp" ||
      e.key === "PageDown"
    ) {
      if (!enabled.length) return;
      if (searchable && ["Home", "End"].includes(e.key) && query) return;
      e.preventDefault();
      const pos = enabled.findIndex((o) => o.index === focused?.index);
      const n = enabled.length;
      const next =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? n - 1
            : e.key === "PageUp"
              ? Math.max(0, pos - 8)
              : e.key === "PageDown"
                ? Math.min(n - 1, pos + 8)
                : (pos + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      highlight(enabled[next].index);
    } else if (
      !searchable &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      enableSearch(true);
      filter(e.key);
      highlight(-1);
    }
  }
  const selected = focused ? id + "-option-" + focused.index : undefined;
  return (
    <span data-multiple={!!multiple} className={"ros-select " + className} style={style}>
      <span
        ref={(n) => {
          trigger.current = n;
          refs.setReference(n);
        }}
        role="combobox"
        aria-label={label}
        aria-describedby={id + "-value"}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="listbox"
        aria-disabled={!!disabled}
        aria-required={!!props.required}
        aria-invalid={props["aria-invalid"]}
        aria-labelledby={props["aria-labelledby"]}
        tabIndex={disabled ? -1 : (tabIndex ?? 0)}
        className="ros-trigger"
        {...getReferenceProps({
          onKeyDown: key,
          onClick(e) {
            e.preventDefault();
            e.stopPropagation();
            if (open) close();
            else show();
          },
        })}
      >
        <span id={id + "-value"}>{value}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
      <select
        {...props}
        ref={native}
        className="ros-native"
        tabIndex={-1}
        autoFocus={false}
        aria-hidden="true"
        style={{
          position: "absolute",
          opacity: 0,
          pointerEvents: "none",
          width: 1,
          height: 1,
          minHeight: 1,
          minWidth: 1,
          padding: 0,
          border: 0,
          top: 0,
          left: 0,
        }}
        onClick={(e) => {
          e.preventDefault();
          props.onClick?.(e);
          if (!open) show();
        }}
        onFocus={(e) => {
          props.onFocus?.(e);
          trigger.current?.focus({ preventScroll: true });
        }}
        onChange={(e) => {
          props.onChange?.(e);
          queueMicrotask(sync);
        }}
      />
      {open &&
        createPortal(
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            className="ros-menu"
            {...getFloatingProps({
              onKeyDown: key,
              onPointerDown(e) {
                e.stopPropagation();
              },
              onClick(e) {
                e.stopPropagation();
              },
              onMouseDown(e) {
                e.stopPropagation();
              },
            })}
          >
            {searchable && (
              <div className="ros-find">
                <Search size={15} aria-hidden="true" />
                <input
                  ref={search}
                  aria-label="搜索选项"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={id}
                  aria-activedescendant={selected}
                  value={query}
                  onChange={(e) => {
                    filter(e.target.value);
                    highlight(-1);
                  }}
                  autoComplete="off"
                  placeholder="搜索选项…"
                  spellCheck={false}
                />
              </div>
            )}
            <div
              className="ros-list"
              role="listbox"
              id={id}
              aria-label={label}
              ref={box}
              tabIndex={-1}
              aria-multiselectable={multiple || undefined}
              aria-activedescendant={selected}
            >
              {!visible.length && <div className="ros-empty">没有匹配项</div>}
              {visible.map((o, i) => (
                <div key={o.index}>
                  {o.group && visible[i - 1]?.group !== o.group && (
                    <div className="ros-group">{o.group}</div>
                  )}
                  <div
                    role="option"
                    id={id + "-option-" + o.index}
                    aria-selected={o.selected}
                    aria-disabled={o.disabled}
                    className="ros-option"
                    data-active={focused?.index === o.index}
                    onPointerMove={(e) => {
                      if (e.pointerType === "mouse" && !o.disabled)
                        highlight(o.index);
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.preventDefault();
                      choose(o);
                    }}
                  >
                    <span>{o.label}</span>
                    {o.selected && <Check size={15} aria-hidden="true" />}
                  </div>
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
