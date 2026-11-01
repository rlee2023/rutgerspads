"use client";

import { useMemo } from "react";
import Icon from "@/components/Icon";
import MoneyInput from "./MoneyInput";
import {
  applyFilters,
  budgetLabel,
  countMatches,
  ownRooms,
  priceModeOf,
  priceRange,
  priceSuggestions,
  splitOf,
  whereLabel,
  whoLabel,
  type Filters,
} from "@/lib/filters";
import { CAMPUSES, CAMPUS_WALK_MAX, plural, usd, type Rental } from "@/lib/rentals";
import { isSolo } from "@/lib/singles";

// The parts of a search the home page and the rentals page share: Where, Budget, and the summary
// button phones tap to open the whole search. Who is its own component (WhoPicker).

export type Update = (patch: Partial<Filters>) => void;

/** The button that closes a panel or the sheet; filters already apply as they change. */
export function showLabel(results: number, close: number) {
  if (results) return `Show ${plural(results, "home")}`;
  if (close) return `See ${close} close ${close === 1 ? "match" : "matches"}`;
  return "No exact matches";
}

/** A checkbox row with how many homes there'd be with it on, given everything else that's set. */
export function CountedCheck({ checked, onChange, label, count }: { checked: boolean; onChange: () => void; label: string; count: number }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-wash">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-[18px] shrink-0 accent-scarlet" />
      <span className="min-w-0 flex-1 text-sm font-medium">{label}</span>
      <span className={`shrink-0 text-[13px] tabular-nums ${count ? "text-muted" : "text-muted/60"}`}>{plural(count, "home")}</span>
    </label>
  );
}

export function WhereOptions({ f, set, rentals }: { f: Filters; set: Update; rentals: Rental[] }) {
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

/** Round amounts to suggest, from the homes the rest of the search allows, so they move with the other filters. */
export function useBudgetGuide(rentals: Rental[], f: Filters) {
  return useMemo(() => {
    const m = priceModeOf(f);
    const s = splitOf(f);
    const others = applyFilters(rentals, { ...f, min: null, max: null });
    return { suggestions: priceSuggestions(others.length ? others : rentals, m, s), range: priceRange(others, m, s) };
  }, [rentals, f]);
}

/** Per person or total, and the amounts. `maxOnly` is the home page's: just the most you'd pay. */
export function BudgetOptions({
  f,
  set,
  rentals,
  autoFocus,
  maxOnly = false,
}: {
  f: Filters;
  set: Update;
  rentals: Rental[];
  autoFocus?: boolean;
  maxOnly?: boolean;
}) {
  const mode = priceModeOf(f);
  const split = splitOf(f);
  const solo = isSolo(split);
  const { suggestions, range } = useBudgetGuide(rentals, f);
  const who = split.people && !solo ? `split ${split.people} ways` : null;
  const fields = maxOnly ? (["max"] as const) : (["min", "max"] as const);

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
      <div className={maxOnly ? "" : "grid grid-cols-2 gap-3"}>
        {fields.map((k) => (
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

/** Who, as the summaries read it: "5–6 people · singles". */
export function whoSummary(f: Filters) {
  const who = whoLabel(f.group);
  return who && ownRooms(f) ? `${who} · singles` : who;
}

/**
 * Phones: the search at a glance — where on top, who and budget under it — as one button that opens
 * the whole search. The same on the home page (`large`) and the rentals page.
 */
export function SearchSummary({ f, onClick, large = false, className = "" }: { f: Filters; onClick: () => void; large?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className={`flex min-w-0 items-center rounded-full bg-white text-left ring-1 ring-line ${
        large ? "h-[60px] w-full gap-3.5 pl-5 pr-6 shadow-[0_8px_28px_rgb(22_24_29/0.09)]" : "h-12 flex-1 gap-3 pl-4 pr-5 shadow-[0_2px_10px_rgb(22_24_29/0.08)]"
      } ${className}`}
    >
      <Icon name="search" className={`shrink-0 text-scarlet ${large ? "size-5" : "size-[18px]"}`} strokeWidth={2.25} />
      <span className="min-w-0">
        <span className={`block truncate font-semibold ${large ? "text-[15px]" : "text-sm"}`}>{whereLabel(f) ?? "Any campus"}</span>
        <span className={`block truncate text-muted ${large ? "text-[13px]" : "text-xs"}`}>
          {whoSummary(f) ?? "Add people"} · {budgetLabel(f) ?? "Add budget"}
        </span>
      </span>
    </button>
  );
}
