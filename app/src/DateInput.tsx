import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
} from "react";
import {
  autoUpdate,
  flip,
  FloatingPortal,
  offset,
  shift,
  useFloating,
} from "@floating-ui/react";
import { CalendarDays, Clock3 } from "lucide-react";
import { DayPicker } from "react-day-picker";
import { zhCN } from "react-day-picker/locale";
import { dateKey, parseDay } from "./model";
import "./date-input.css";

const digit = (n: number) => String(n).padStart(2, "0");
const timeKey = (d: Date) => digit(d.getHours()) + ":" + digit(d.getMinutes());
function valid(s: string, type: string) {
  if (type !== "time") {
    const d = s.slice(0, 10);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
      d.slice(0, 4) === "0000" ||
      dateKey(parseDay(d)) !== d
    )
      return false;
    if (type === "date") return s === d;
    if (s.length !== 16 || s[10] !== "T") return false;
  }
  const t = type === "time" ? s : s.slice(11);
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
}
function unitList(max: number) {
  return Array.from({ length: max }, (_, i) => digit(i));
}
const hours = unitList(24),
  minutes = unitList(60);
function Wheel({
  label,
  options,
  value,
  select,
}: {
  label: string;
  options: string[];
  value: string;
  select: (next: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const uid = useId();
  const active = options.indexOf(value);
  useLayoutEffect(() => {
    const el = node.current;
    if (!el) return;
    const row = el.children[active] as HTMLElement | undefined;
    if (row)
      el.scrollTop = row.offsetTop - (el.clientHeight - row.clientHeight) / 2;
  }, [active]);
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const next: Record<string, number> = {
      ArrowUp: active - 1,
      ArrowDown: active + 1,
      PageUp: active - 5,
      PageDown: active + 5,
      Home: 0,
      End: options.length - 1,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    select(options[Math.max(0, Math.min(options.length - 1, next[e.key]))]);
  }
  return (
    <div className="ros-clock-part">
      <span>{label}</span>
      <div
        className="ros-clock-track"
        ref={node}
        role="listbox"
        aria-label={label}
        tabIndex={0}
        aria-activedescendant={uid + value}
        onKeyDown={key}
      >
        {options.map((v) => (
          <div
            key={v}
            id={uid + v}
            role="option"
            aria-selected={v === value}
            onClick={() => {
              select(v);
              node.current?.focus({ preventScroll: true });
            }}
          >
            {v}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DateInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const {
    type = "date",
    value,
    defaultValue,
    min,
    max,
    onChange,
    onKeyDown,
    onClick,
    onBlur,
    onFocus,
    disabled,
    readOnly,
    placeholder,
    ...rest
  } = props;
  const current = String(value ?? defaultValue ?? "");
  const [draft, setDraft] = useState(current);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const panel = useId();
  const name =
    type === "date" ? "日期" : type === "time" ? "时间" : "日期和时间";
  const calendar = type !== "time";
  const clock = type !== "date";
  const bound = (s: string) =>
    (!min || s >= String(min)) && (!max || s <= String(max));
  const [day, pick] = useState(dateKey());
  const [hour, hh] = useState("00"),
    [minute, mm] = useState("00");
  const [month, showMonth] = useState(new Date());
  const { refs, floatingStyles } = useFloating({
    open,
    onOpenChange: setOpen,
    strategy: "fixed",
    placement: "bottom-start",
    middleware: [
      offset(6),
      flip({ padding: 8 }),
      shift({ padding: 8, crossAxis: true }),
    ],
    whileElementsMounted: autoUpdate,
  });
  useEffect(() => {
    setDraft(current);
    setProblem("");
  }, [current]);
  useEffect(() => {
    if (disabled || readOnly) setOpen(false);
  }, [disabled, readOnly]);
  useEffect(() => {
    if (!open) return;
    function closeOutside(e: Event) {
      const el = e.target as Node | null;
      if (
        refs.floating.current?.contains(el) ||
        (refs.reference.current &&
          "contains" in refs.reference.current &&
          refs.reference.current.contains(el))
      )
        return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("focusin", closeOutside, true);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("focusin", closeOutside, true);
    };
  }, [open, refs]);
  function sync(s: string) {
    const now = new Date();
    const date = calendar && valid(s, type) ? s.slice(0, 10) : dateKey(now);
    const time = clock && valid(s, type) ? s.slice(-5) : timeKey(now);
    pick(date);
    showMonth(parseDay(date));
    hh(time.slice(0, 2));
    mm(time.slice(-2));
  }
  function first() {
    const el = refs.floating.current;
    const active =
      el?.querySelector<HTMLElement>(
        '.rdp-day_button[tabindex="0"],[role=listbox]',
      ) || el?.querySelector<HTMLElement>("button:not(:disabled)");
    active?.focus({ preventScroll: true });
  }
  function show(keyboard = false) {
    if (disabled || readOnly) return;
    sync(draft);
    setOpen(true);
    if (keyboard) requestAnimationFrame(first);
  }
  function dismiss() {
    setOpen(false);
    setProblem("");
    setDraft(current);
    input.current?.focus({ preventScroll: true });
  }
  function commit(s: string) {
    if (s && (!valid(s, type) || !bound(s))) return;
    const el = input.current;
    if (!el) return;
    // Use React's normal input event path, including target and currentTarget.
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    setter.call(el, s);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    setDraft(s);
    setProblem("");
    setOpen(false);
    el.focus({ preventScroll: true });
  }
  function popupKeys(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      dismiss();
    } else if (e.key === "Tab") {
      const buttons = [
        ...e.currentTarget.querySelectorAll<HTMLElement>(
          "button:not(:disabled),[role=listbox]",
        ),
      ].filter((el) => el.tabIndex >= 0);
      if (
        (e.shiftKey && document.activeElement === buttons[0]) ||
        (!e.shiftKey && document.activeElement === buttons.at(-1))
      ) {
        e.preventDefault();
        dismiss();
      }
    } else if (
      e.key === "Enter" &&
      (e.target as HTMLElement).getAttribute("role") === "listbox"
    ) {
      e.preventDefault();
      commit(result);
    }
    e.stopPropagation();
  }
  function inputKeys(e: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (
      e.isDefaultPrevented() ||
      e.nativeEvent.isComposing ||
      readOnly ||
      disabled
    )
      return;
    if (e.key === "ArrowDown" || e.key === "F4") {
      e.preventDefault();
      show(true);
    } else if (e.key === "Escape" && (open || problem)) {
      e.preventDefault();
      e.stopPropagation();
      dismiss();
    } else if (open && e.key === "Tab") {
      if (!e.shiftKey) {
        e.preventDefault();
        first();
      } else dismiss();
    } else if (e.key === "Enter") {
      e.stopPropagation();
      e.preventDefault();
      if (problem) return;
      if (open) commit(draft);
      else show(true);
    }
  }
  const result =
    (calendar ? day : "") +
    (calendar && clock ? "T" : "") +
    (clock ? hour + ":" + minute : "");
  const format =
    type === "time" ? "时:分" : type === "date" ? "年-月-日" : "年-月-日 时:分";
  const before =
    calendar && min ? parseDay(String(min).slice(0, 10)) : undefined;
  const after =
    calendar && max ? parseDay(String(max).slice(0, 10)) : undefined;
  return (
    <span
      className={
        "ros-date-field " + (type === "datetime-local" ? "ros-datetime" : "")
      }
      ref={refs.setReference}
    >
      <input
        {...rest}
        data-date-type={type}
        type="text"
        ref={input}
        disabled={disabled}
        readOnly={readOnly}
        autoComplete="off"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        aria-invalid={!!problem || props["aria-invalid"]}
        placeholder={placeholder || format}
        value={draft}
        onKeyDown={inputKeys}
        onFocus={onFocus}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented && !open) show();
        }}
        onBlur={(e) => {
          onBlur?.(e);
          if (problem) {
            setDraft(current);
            setProblem("");
          }
        }}
        onChange={(e) => {
          const v = e.currentTarget.value;
          const s = type === "datetime-local" ? v.replace(" ", "T") : v;
          const normalized =
            type === "time" && /^\d{4}$/.test(s)
              ? s.slice(0, 2) + ":" + s.slice(2)
              : type === "date" && /^\d{8}$/.test(s)
                ? s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6)
                : s;
          setDraft(normalized);
          if (!normalized || (valid(normalized, type) && bound(normalized))) {
            setProblem("");
            if (normalized !== v) e.currentTarget.value = normalized;
            onChange?.(e);
            if (open) sync(normalized);
          } else setProblem(valid(normalized, type) ? "超出范围" : format);
        }}
      />
      <button
        type="button"
        className="ros-date-toggle"
        aria-label={"选择" + name}
        disabled={disabled || readOnly}
        tabIndex={-1}
        onPointerDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) dismiss();
          else show(true);
        }}
      >
        {calendar ? <CalendarDays size={15} /> : <Clock3 size={15} />}
      </button>
      {problem && (
        <span role="status" className="ros-date-error">
          {problem}
        </span>
      )}
      {open && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            id={panel}
            role="dialog"
            data-modal
            aria-label={"选择" + name}
            className="ros-date-float"
            style={floatingStyles}
            onKeyDown={popupKeys}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ros-date-body">
              {calendar && (
                <DayPicker
                  locale={zhCN}
                  mode="single"
                  weekStartsOn={1}
                  month={month}
                  onMonthChange={showMonth}
                  showOutsideDays
                  fixedWeeks
                  selected={parseDay(day)}
                  disabled={(d) =>
                    (!!before && d < before) || (!!after && d > after)
                  }
                  onSelect={(_, date) => {
                    const selected = dateKey(date);
                    if (!clock) commit(selected);
                    else {
                      pick(selected);
                      showMonth(date);
                    }
                  }}
                />
              )}
              {clock && (
                <div className="ros-clock">
                  <Wheel label="时" options={hours} value={hour} select={hh} />
                  <Wheel
                    label="分"
                    options={minutes}
                    value={minute}
                    select={mm}
                  />
                </div>
              )}
            </div>
            <div className="ros-date-foot">
              <button type="button" onClick={() => commit("")}>
                清除
              </button>
              <button
                type="button"
                onClick={() => {
                  const d = new Date();
                  const s = calendar
                    ? dateKey(d) + (clock ? "T" + timeKey(d) : "")
                    : timeKey(d);
                  sync(s);
                  if (!clock && bound(s)) commit(s);
                }}
              >
                {clock ? "现在" : "今天"}
              </button>
              <button
                type="button"
                className="ros-date-submit"
                disabled={!bound(result)}
                onClick={() => commit(result)}
              >
                确定
              </button>
            </div>
          </div>
        </FloatingPortal>
      )}
    </span>
  );
}
