"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Icon, { type IconName } from "@/components/Icon";
import MoneyInput from "./MoneyInput";
import WhoPicker from "./WhoPicker";
import {
  BATH_OPTIONS,
  BED_OPTIONS,
  DEFAULT_FILTERS,
  FLAGS,
  MORE_FILTERS,
  MUST_HAVES,
  activeFilterCount,
  applyFilters,
  bedsBathsLabel,
  budgetLabel,
  countMatches,
  priceModeOf,
  priceRange,
  priceSuggestions,
  refineCount,
  splitOf,
  whereLabel,
  whoLabel,
  type Filters,
} from "@/lib/filters";
import { CAMPUSES, CAMPUS_WALK_MAX, plural, usd, type Rental } from "@/lib/rentals";
import { isSolo } from "@/lib/singles";

type Panel = "where" | "who" | "budget" | "beds" | "more";
type Update = (patch: Partial<Filters>) => void;

const MUST_HAVE_ICONS: Record<(typeof MUST_HAVES)[number], IconName> = { laundry: "washer", driveway: "car", pets: "paw" };

/** What each panel's Clear resets. */
const PANEL_CLEAR: Record<Panel, Partial<Filters>> = {
  where: { campus: [] },
  who: { group: null },
  budget: { min: null, max: null },
  beds: { beds: [], baths: null },
  more: Object.fromEntries(MORE_FILTERS.map((k) => [k, false])),
};

const hasAny = (f: Filters, patch: Partial<Filters>) =>
  Object.entries(patch).some(([k, v]) => JSON.stringify(f[k as keyof Filters]) !== JSON.stringify(v));

/** The button that closes a panel or the sheet; filters already apply as they change. */
function showLabel(results: number, close: number) {
  if (results) return `Show ${plural(results, "home")}`;
  if (close) return `See ${close} close ${close === 1 ? "match" : "matches"}`;
  return "No exact matches";
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`h-10 min-w-12 rounded-lg border px-3 text-sm font-semibold transition ${
        selected ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"
      }`}
    >
      {children}
    </button>
  );
}

/** A checkbox row with how many homes there'd be with it on, given everything else that's set. */
function CountedCheck({ checked, onChange, label, count }: { checked: boolean; onChange: () => void; label: string; count: number }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-wash">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-[18px] shrink-0 accent-scarlet" />
      <span className="min-w-0 flex-1 text-sm font-medium">{label}</span>
      <span className={`shrink-0 text-[13px] tabular-nums ${count ? "text-muted" : "text-muted/60"}`}>{plural(count, "home")}</span>
    </label>
  );
}

/** Laundry, Parking, Pets OK: one tap each, like StreetEasy's must-haves. In the bar, icons only once there's room. */
function MustHaves({ f, set, inBar = false }: { f: Filters; set: Update; inBar?: boolean }) {
  return (
    <>
      {MUST_HAVES.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={f[k]}
          onClick={() => set({ [k]: !f[k] })}
          className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${inBar ? "lg:max-xl:px-3.5" : ""} ${
            f[k] ? "border-scarlet bg-scarlet-tint text-scarlet" : "border-line bg-white hover:border-ink"
          }`}
        >
          <Icon
            name={f[k] ? "check" : MUST_HAVE_ICONS[k]}
            className={`size-4 ${inBar && !f[k] ? "hidden xl:block" : ""}`}
            strokeWidth={f[k] ? 2.5 : 1.8}
          />
          {FLAGS[k].label}
        </button>
      ))}
    </>
  );
}

function WhereOptions({ f, set, rentals }: { f: Filters; set: Update; rentals: Rental[] }) {
  return (
    <div>
      {/* Checkboxes, not a choice of one: either or both. */}
      {CAMPUSES.map((c) => {
        const on = f.campus.includes(c.id);
        return (
          <CountedCheck
            key={c.id}
            checked={on}
            onChange={() => set({ campus: on ? f.campus.filter((x) => x !== c.id) : [...f.campus, c.id] })}
            label={c.label}
            count={countMatches(rentals, { ...f, campus: [c.id] })}
          />
        );
      })}
      <p className="px-2 pt-2 text-xs text-muted">Homes within a {CAMPUS_WALK_MAX}-minute walk of each campus. Pick one or both.</p>
    </div>
  );
}

function BudgetOptions({ f, set, rentals, autoFocus }: { f: Filters; set: Update; rentals: Rental[]; autoFocus?: boolean }) {
  const mode = priceModeOf(f);
  const split = splitOf(f);
  const solo = isSolo(split);
  const { suggestions, range } = useMemo(() => {
    const m = priceModeOf(f);
    const s = splitOf(f);
    // What the rest of the search allows, so the guide and suggested amounts move with the other filters.
    const others = applyFilters(rentals, { ...f, min: null, max: null });
    return { suggestions: priceSuggestions(others.length ? others : rentals, m, s), range: priceRange(others, m, s) };
  }, [rentals, f]);
  const who = split.people && !solo ? `split ${split.people} ways` : null;

  return (
    <div className="space-y-4">
      {/* Split one way, per person and total are the same number. */}
      {!solo && (
        <div className="grid grid-cols-2 rounded-lg bg-wash p-1 text-sm font-semibold">
          {(["pp", "total"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={f.mode === m}
              // Typed amounts stay: switching after typing usually means "I meant total".
              onClick={() => set({ mode: m })}
              className={`rounded-md py-1.5 ${f.mode === m ? "bg-white shadow-sm" : "text-muted"}`}
            >
              {m === "pp" ? "Per person" : "Total rent"}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {(["min", "max"] as const).map((k) => (
          <label key={k} className="block cursor-text space-y-1 text-xs font-semibold text-muted">
            {k === "min" ? "Minimum" : "Maximum"}
            <MoneyInput
              value={f[k]}
              onChange={(v) => set({ [k]: v })}
              placeholder={`No ${k}`}
              anyLabel={`No ${k}`}
              // A minimum below the maximum, and a maximum above the minimum.
              suggestions={suggestions.filter((v) => (k === "min" ? !f.max || v < f.max : !f.min || v > f.min))}
              suffix={mode === "pp" ? "/person" : "/mo"}
              autoFocus={autoFocus && k === "max"}
              className="h-10 rounded-lg border border-line bg-white px-3 text-sm font-medium leading-10 text-ink focus-within:border-ink"
            />
          </label>
        ))}
      </div>
      <p className="text-xs text-muted">
        {mode === "total"
          ? "Total monthly rent for the whole place."
          : who
            ? `What each of you pays: rent ${who}.`
            : split.basis === "singles"
              ? "Singles only: rent split one person per bedroom."
              : "Add who's moving in to see what each of you pays."}
        {range &&
          (range[0] === range[1]
            ? ` Matching homes are ${usd(range[0])}${mode === "pp" ? " per person" : ""}.`
            : ` Matching homes run ${usd(range[0])} to ${usd(range[1])}${mode === "pp" ? " per person" : ""}.`)}
      </p>
    </div>
  );
}

function BedsBathsOptions({ f, set }: { f: Filters; set: Update }) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-semibold">Bedrooms</p>
        <div className="flex flex-wrap gap-2">
          <Chip selected={!f.beds.length} onClick={() => set({ beds: [] })}>
            Any
          </Chip>
          {BED_OPTIONS.map((b) => (
            <Chip
              key={b}
              selected={f.beds.includes(b)}
              onClick={() => set({ beds: f.beds.includes(b) ? f.beds.filter((x) => x !== b) : [...f.beds, b] })}
            >
              {b === 0 ? "Studio" : b === 5 ? "5+" : b}
            </Chip>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold">Bathrooms</p>
        <div className="flex flex-wrap gap-2">
          <Chip selected={!f.baths} onClick={() => set({ baths: null })}>
            Any
          </Chip>
          {BATH_OPTIONS.map((b) => (
            <Chip key={b} selected={f.baths === b} onClick={() => set({ baths: b })}>
              {b}+
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}

function MoreOptions({ f, set, rentals }: { f: Filters; set: Update; rentals: Rental[] }) {
  return (
    <div className="grid gap-0.5">
      {MORE_FILTERS.map((k) => (
        <CountedCheck
          key={k}
          checked={f[k]}
          onChange={() => set({ [k]: !f[k] })}
          label={FLAGS[k].label}
          count={countMatches(rentals, { ...f, [k]: true })}
        />
      ))}
    </div>
  );
}

/** Phones: every filter on one full-screen sheet, with the result count always in reach. */
function FilterSheet({
  f,
  set,
  rentals,
  onClear,
  onClose,
  done,
}: {
  f: Filters;
  set: Update;
  rentals: Rental[];
  onClear: () => void;
  onClose: () => void;
  done: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  });
  useEffect(() => {
    closeRef.current?.focus();
    // The page behind stays put while the sheet scrolls.
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const close = () => latestClose.current();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && close();
    // Widened to desktop, where the bar shows every filter: the sheet isn't needed.
    const wide = window.matchMedia("(min-width: 1024px)");
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", close);
    return () => {
      html.style.overflow = before;
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", close);
    };
  }, []);

  const section = (title: string, body: ReactNode) => (
    <section className="border-b border-line py-6 last:border-b-0">
      <h2 className="mb-3 text-lg font-semibold tracking-tight">{title}</h2>
      {body}
    </section>
  );

  // Outside the sticky bar, whose stacking context would keep the sheet under the site header.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Filters" className="fixed inset-0 z-[1300] flex flex-col bg-white lg:hidden">
      <div className="grid h-14 shrink-0 grid-cols-[2.5rem_1fr_2.5rem] items-center border-b border-line px-3">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close filters"
          className="grid size-10 place-items-center rounded-full hover:bg-wash"
        >
          <Icon name="close" className="size-5" strokeWidth={2} />
        </button>
        <p className="text-center text-base font-semibold">Filters</p>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-5">
        {section("Where", <WhereOptions f={f} set={set} rentals={rentals} />)}
        {section(
          "Who",
          <WhoPicker
            size={f.group}
            onSize={(group) => set({ group })}
            singles={f.singles}
            onSingles={(singles) => set({ singles })}
          />,
        )}
        {section("Budget", <BudgetOptions f={f} set={set} rentals={rentals} />)}
        {section("Bedrooms & bathrooms", <BedsBathsOptions f={f} set={set} />)}
        {section(
          "Must-haves",
          <div className="flex flex-wrap gap-2">
            <MustHaves f={f} set={set} />
          </div>,
        )}
        {section("More", <MoreOptions f={f} set={set} rentals={rentals} />)}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-line bg-white px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <button
          type="button"
          onClick={onClear}
          disabled={!activeFilterCount(f)}
          className="text-sm font-semibold underline underline-offset-2 disabled:text-muted disabled:no-underline"
        >
          Clear all
        </button>
        <button type="button" onClick={onClose} className="h-12 rounded-xl bg-ink px-6 text-base font-semibold text-white">
          {done}
        </button>
      </div>
    </div>,
    document.body,
  );
}

export default function FilterBar({
  filters: f,
  onChange,
  rentals,
  resultCount,
  closeCount,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
  /** Every listing, for the counts in each panel. */
  rentals: Rental[];
  resultCount: number;
  closeCount: number;
}) {
  const [open, setOpen] = useState<Panel | null>(null);
  const [sheet, setSheet] = useState(false);
  const [panelLeft, setPanelLeft] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const set: Update = (patch) => onChange({ ...f, ...patch });
  const clearAll = () => onChange({ ...DEFAULT_FILTERS, sort: f.sort, mode: f.mode });
  const done = showLabel(resultCount, closeCount);

  const where = whereLabel(f);
  const who = whoLabel(f.group);
  const whoText = who && f.singles && f.group?.max !== 1 ? `${who} · singles` : who;
  const budget = budgetLabel(f);
  const refine = refineCount(f);
  const moreCount = MORE_FILTERS.filter((k) => f[k]).length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpen(null);
    };
    // An Escape that closed a price suggestion list (defaultPrevented) leaves the panel open.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setOpen(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle(panel: Panel, e: React.MouseEvent<HTMLButtonElement>) {
    if (open === panel) return setOpen(null);
    const bar = barRef.current!.getBoundingClientRect();
    const btn = e.currentTarget.getBoundingClientRect();
    setPanelLeft(Math.max(0, Math.min(btn.left - bar.left, bar.width - 360)));
    setOpen(panel);
  }

  /** One part of the Where · Who · Budget summary, editable in place. */
  const segment = (panel: Panel, value: string | null, placeholder: string) => (
    <button
      type="button"
      onClick={(e) => toggle(panel, e)}
      aria-expanded={open === panel}
      className={`h-9 max-w-56 shrink-0 truncate rounded-full px-4 text-sm transition-colors lg:max-xl:px-3.5 ${open === panel ? "bg-wash" : "hover:bg-wash"} ${
        value ? "font-semibold text-ink" : "text-muted"
      }`}
    >
      {value ?? placeholder}
    </button>
  );

  // An icon here matches the must-have chips beside it: same size and stroke, shown once there's room.
  const pill = (panel: Panel, label: ReactNode, active: boolean, icon?: IconName) => (
    <button
      type="button"
      onClick={(e) => toggle(panel, e)}
      aria-expanded={open === panel}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition ${
        active ? "border-scarlet bg-scarlet-tint text-scarlet" : "border-line bg-white hover:border-ink"
      }`}
    >
      {icon && <Icon name={icon} className="mr-0.5 hidden size-4 xl:block" strokeWidth={1.8} />}
      {label}
      <Icon name="chevronDown" className={`size-4 transition ${open === panel ? "rotate-180" : ""}`} strokeWidth={2} />
    </button>
  );

  const divider = <span aria-hidden className="h-5 w-px shrink-0 bg-line" />;

  return (
    <div ref={barRef} className="relative">
      {/* Phones and tablets: the search at a glance, and one button for every filter. */}
      <div className="flex h-16 items-center gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setSheet(true)}
          className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-white pl-4 pr-5 text-left shadow-[0_2px_10px_rgb(22_24_29/0.08)] ring-1 ring-line"
        >
          <Icon name="search" className="size-[18px] shrink-0 text-scarlet" strokeWidth={2.25} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{where ?? "Any campus"}</span>
            <span className="block truncate text-xs text-muted">
              {whoText ?? "Add people"} · {budget ?? "Add budget"}
            </span>
          </span>
        </button>
        {/* Just the icon on phones, so the summary beside it has room for the budget. */}
        <button
          type="button"
          onClick={() => setSheet(true)}
          aria-label={refine ? `Filters, ${refine} on` : "Filters"}
          className={`relative inline-flex size-12 shrink-0 items-center justify-center gap-2 rounded-full border text-sm font-semibold sm:w-auto sm:px-4 ${
            refine ? "border-ink" : "border-line"
          }`}
        >
          <Icon name="sliders" className="size-[18px]" strokeWidth={2} />
          <span className="hidden sm:inline">Filters</span>
          {refine > 0 && (
            <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink text-[11px] font-bold text-white ring-2 ring-white sm:static sm:ring-0">
              {refine}
            </span>
          )}
        </button>
      </div>

      {/* Desktop: Where · Who · Budget like the home search, then beds and baths, then must-haves you tap once. */}
      {/* Scrolls sideways only if a long budget crowds a narrow laptop; panels sit outside it, so they're never clipped. */}
      <div className="no-scrollbar hidden h-16 items-center gap-2 overflow-x-auto lg:flex lg:max-xl:gap-1.5">
        <div
          role="group"
          aria-label="Your search"
          className="flex h-11 shrink-0 items-center gap-0.5 rounded-full bg-white p-1 shadow-[0_2px_10px_rgb(22_24_29/0.07)] ring-1 ring-line"
        >
          {segment("where", where, "Any campus")}
          {divider}
          {segment("who", whoText, "Add people")}
          {divider}
          {segment("budget", budget, "Add budget")}
        </div>
        <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line" />
        {pill(
          "beds",
          bedsBathsLabel(f) ?? (
            // One span, so the pill's flex gap doesn't add a second space before "& baths".
            <span>
              Beds<span className="hidden xl:inline">&nbsp;&amp; baths</span>
            </span>
          ),
          Boolean(f.beds.length || f.baths),
          "bed",
        )}
        <MustHaves f={f} set={set} inBar />
        {pill("more", moreCount ? `More (${moreCount})` : "More", moreCount > 0)}
        {activeFilterCount(f) > 0 && (
          <button
            type="button"
            onClick={clearAll}
            className="shrink-0 px-2 text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      {open && (
        <div
          role="dialog"
          style={{ left: panelLeft }}
          className="absolute top-full z-[1200] -mt-1 hidden w-[360px] rounded-xl border border-line bg-white p-5 shadow-[0_12px_40px_rgb(22_24_29/0.18)] lg:block"
        >
          {open === "where" && (
            <>
              <p className="px-2 pb-1 text-sm font-semibold">Near which campus?</p>
              <WhereOptions f={f} set={set} rentals={rentals} />
            </>
          )}
          {open === "who" && (
            <WhoPicker size={f.group} onSize={(group) => set({ group })} singles={f.singles} onSingles={(singles) => set({ singles })} />
          )}
          {open === "budget" && <BudgetOptions f={f} set={set} rentals={rentals} autoFocus />}
          {open === "beds" && <BedsBathsOptions f={f} set={set} />}
          {open === "more" && <MoreOptions f={f} set={set} rentals={rentals} />}

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
            {/* Who has its own Clear, as on the home page. */}
            {open !== "who" && hasAny(f, PANEL_CLEAR[open]) ? (
              <button type="button" onClick={() => set(PANEL_CLEAR[open])} className="text-sm font-semibold underline underline-offset-2">
                Clear
              </button>
            ) : (
              <span />
            )}
            <button type="button" onClick={() => setOpen(null)} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">
              {done}
            </button>
          </div>
        </div>
      )}

      {sheet && <FilterSheet f={f} set={set} rentals={rentals} onClear={clearAll} onClose={() => setSheet(false)} done={done} />}
    </div>
  );
}
