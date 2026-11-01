"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/Icon";

const MAX = 99_999;
const parse = (s: string) => Math.min(Number(s.replace(/\D/g, "")), MAX) || null;
const format = (n: number | null) => (n ? n.toLocaleString("en-US") : "");
const digits = (n: number | null) => (n ? String(n) : "");

/**
 * A dollar amount, like StreetEasy's price box: focusing it lists suggested amounts, and people
 * can type their own instead. Typing narrows the list; a typed amount applies after a short pause,
 * on Enter, or on leaving the field — not on every keystroke, since "1" on the way to "1,200"
 * would empty the results.
 */
export default function MoneyInput({
  id,
  value,
  onChange,
  placeholder,
  suffix,
  suggestions = [],
  anyLabel,
  autoFocus,
  className = "",
  panelHeader,
  panelFooter,
  panelClassName = "left-0 top-full mt-1.5 w-full min-w-40 rounded-lg",
  anchorToParent = false,
  onFocusChange,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder: string;
  /** e.g. "/person", shown after the amount so it's clear what the number means. */
  suffix?: string;
  suggestions?: number[];
  /** The list's first option, for no limit (e.g. "No max"). */
  anyLabel?: string;
  autoFocus?: boolean;
  /** Styles for the box around the amount. */
  className?: string;
  /** Shown above and below the suggestions while the field is focused. */
  panelHeader?: ReactNode;
  panelFooter?: ReactNode;
  /** Position, width and corners of the suggestion panel. */
  panelClassName?: string;
  /** Position the panel against the nearest positioned ancestor instead of the field. */
  anchorToParent?: boolean;
  onFocusChange?: (focused: boolean) => void;
  "aria-label"?: string;
}) {
  const listId = useId();
  // Plain digits while typing; commas once the field is left.
  const [draft, setDraft] = useState(digits(value));
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  // Typed since focusing: the list narrows to matching amounts.
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(-1);
  const pending = useRef<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The latest onChange, so a delayed apply never writes over filters changed in the meantime.
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  // Follow changes from outside ("Clear all") unless the person is mid-typing.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (!focused) setDraft(digits(value));
  }

  const apply = () => {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    const next = parse(pending.current);
    pending.current = null;
    latest.current(next);
  };

  // A panel closing mid-typing still keeps what was typed.
  useEffect(() => () => apply(), []);

  const pick = (v: number | null) => {
    clearTimeout(timer.current);
    pending.current = null;
    setDraft(digits(v));
    setOpen(false);
    setTyping(false);
    latest.current(v);
  };

  const options = [
    ...(anyLabel && !typing ? [{ value: null, label: anyLabel }] : []),
    ...suggestions
      .filter((v) => !typing || String(v).startsWith(draft))
      .map((v) => ({ value: v as number | null, label: `$${format(v)}` })),
  ];
  const listOpen = open && options.length > 0;
  const panelOpen = open && (listOpen || panelHeader != null || panelFooter != null);

  // Keep the highlighted option in view; on opening, show where the current amount sits.
  useEffect(() => {
    if (!listOpen) return;
    const i = active >= 0 ? active : options.findIndex((o) => o.value === value);
    if (i >= 0) document.getElementById(`${listId}-${i}`)?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the list opens or the highlight moves
  }, [listOpen, active]);

  // Opened low on a screen (the last field on a phone sheet), the list scrolls up into view.
  useEffect(() => {
    if (panelOpen) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }, [panelOpen]);

  const shown = focused ? draft : format(parse(draft));

  return (
    <div className={`min-w-0 ${anchorToParent ? "" : "relative"}`}>
      <span className={`flex min-w-0 items-baseline ${shown ? "" : "gap-1"} ${className}`}>
        {/* "$" once there's an amount or a caret, so an empty field reads as its placeholder. */}
        {(shown || focused) && (
          <span aria-hidden className={draft ? "text-ink" : "text-muted"}>
            $
          </span>
        )}
        {/* Sized to the amount, so the suffix sits right after it: an invisible copy of the amount
            shares the input's grid cell and sets its width exactly (plus room for the caret). Empty, it spans the field for the placeholder. */}
        <span className={shown ? "inline-grid min-w-0" : "contents"}>
          {shown && (
            <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-pre pr-0.5 tabular-nums">
              {shown}
            </span>
          )}
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoFocus={autoFocus}
            aria-label={ariaLabel}
            placeholder={placeholder}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={listOpen}
            aria-controls={listId}
            aria-activedescendant={listOpen && active >= 0 ? `${listId}-${active}` : undefined}
            value={shown}
            onFocus={() => {
              onFocusChange?.(true);
              setFocused(true);
              setOpen(true);
              setTyping(false);
              setActive(-1);
            }}
            onChange={(e) => {
              const typed = e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 5);
              setDraft(typed);
              setOpen(true);
              setTyping(Boolean(typed));
              setActive(-1);
              pending.current = typed;
              clearTimeout(timer.current);
              timer.current = setTimeout(apply, 600);
            }}
            onBlur={() => {
              onFocusChange?.(false);
              setFocused(false);
              setOpen(false);
              apply();
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setOpen(true);
                const last = options.length - 1;
                setActive((i) => (e.key === "ArrowDown" ? Math.min(i + 1, last) : Math.max(i - 1, 0)));
              } else if (e.key === "Enter") {
                if (listOpen && active >= 0) pick(options[active].value);
                else {
                  apply();
                  setOpen(false);
                }
              } else if (e.key === "Escape" && listOpen) {
                // Close just the list; a panel around it skips Escapes that were already handled.
                e.preventDefault();
                setOpen(false);
              }
            }}
            className={`min-w-0 bg-transparent tabular-nums outline-none placeholder:font-medium placeholder:text-muted ${
              shown ? "col-start-1 row-start-1 w-full" : "w-full"
            }`}
          />
        </span>
        {suffix && shown && <span className="ml-1 shrink-0 text-sm font-medium text-muted">{suffix}</span>}
      </span>

      {panelOpen && (
        <div
          ref={panel}
          // Clicks inside keep focus in the field, so they land before it blurs.
          onMouseDown={(e) => e.preventDefault()}
          className={`absolute z-30 overflow-hidden border border-line bg-white text-sm font-medium leading-normal text-ink shadow-[0_12px_32px_rgb(22_24_29/0.16)] ${panelClassName}`}
        >
          {panelHeader}
          {listOpen && (
            <ul id={listId} role="listbox" className="max-h-64 overflow-y-auto py-1">
              {options.map((o, i) => (
                <li
                  key={o.value ?? "any"}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={o.value === value}
                  onClick={() => pick(o.value)}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === active ? "bg-wash" : ""} ${
                    o.value === null ? "text-muted" : "tabular-nums"
                  }`}
                >
                  {o.label}
                  {o.value === value && <Icon name="check" className="size-4 shrink-0 text-scarlet" strokeWidth={2.5} />}
                </li>
              ))}
            </ul>
          )}
          {panelFooter}
        </div>
      )}
    </div>
  );
}
