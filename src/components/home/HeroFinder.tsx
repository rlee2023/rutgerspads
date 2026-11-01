"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import MoneyInput from "@/components/search/MoneyInput";
import WhoPicker from "@/components/search/WhoPicker";
import {
  DEFAULT_FILTERS,
  applyFilters,
  priceModeOf,
  priceSuggestions,
  serializeFilters,
  splitOf,
  whoLabel,
  type GroupSize,
  type PriceMode,
} from "@/lib/filters";
import { plural, type Rental } from "@/lib/rentals";

/**
 * The home search, one bar like Airbnb's: who's moving in, a budget, search. "Who" opens a card
 * with the group size and the own-bedrooms choice; "Budget" is typed, with suggestions like
 * StreetEasy's. Each shows how many places fit as it changes.
 */
export default function HeroFinder({ rentals }: { rentals: Rental[] }) {
  const [size, setSize] = useState<GroupSize | null>(null);
  const [singles, setSingles] = useState(false);
  const [mode, setMode] = useState<PriceMode>("pp");
  const [max, setMax] = useState<number | null>(null);
  const [whoOpen, setWhoOpen] = useState(false);
  const [budgetFocused, setBudgetFocused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const whoRef = useRef<HTMLDivElement>(null);
  const whoButton = useRef<HTMLButtonElement>(null);
  const budgetId = useId();
  const whoPanelId = useId();

  // A range fits its larger number and is priced for its smaller one, so it works either way.
  // Someone moving in alone has their own bedroom anyway, so the choice only applies to groups.
  const ownRooms = singles && size?.max !== 1;
  const filters = useMemo(() => ({ ...DEFAULT_FILTERS, group: size, singles: ownRooms, mode, max }), [size, ownRooms, mode, max]);
  // One person's share is the whole rent, so a solo budget is in total rent.
  const priceMode = priceModeOf(filters);
  const results = useMemo(() => applyFilters(rentals, filters), [rentals, filters]);
  const qs = serializeFilters(filters);
  const suggestions = useMemo(() => priceSuggestions(rentals, priceMode, splitOf(filters)), [rentals, priceMode, filters]);

  // The bar sits low in the hero on laptops, so bring an opened card fully into view.
  const reveal = () =>
    requestAnimationFrame(() => {
      const card = root.current?.querySelector("[role=dialog], [role=listbox]");
      (card?.getAttribute("role") === "listbox" ? card.parentElement : card)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

  useEffect(() => {
    if (!whoOpen) return;
    reveal();
    const onDown = (e: MouseEvent) => !whoRef.current?.contains(e.target as Node) && setWhoOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setWhoOpen(false);
      whoButton.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [whoOpen]);

  const who = whoLabel(size);
  const count = (
    <p aria-live="polite" className="text-[13px] text-muted">
      {results.length ? (
        <>
          <b className="font-semibold text-ink">{plural(results.length, "place")}</b> fit
        </>
      ) : (
        ownRooms ? "Nothing fits yet. Try turning off Singles only, or a higher budget." : "Nothing fits yet. Try a higher budget."
      )}
    </p>
  );
  const segment = "flex min-w-0 flex-1 flex-col justify-center rounded-full px-4 py-2 text-left transition-colors sm:px-6";

  return (
    // The cards open under the bar, so it's their positioning parent.
    <div ref={root} className="relative mt-8 w-full max-w-xl">
      <div role="search" className="flex items-center rounded-full bg-white p-1.5 shadow-[0_8px_28px_rgb(22_24_29/0.09)] ring-1 ring-line">
        {/* Who: the trigger and its card share a wrapper, so tabbing goes from one into the other. */}
        <div ref={whoRef} className="contents">
          <button
            ref={whoButton}
            type="button"
            onClick={() => setWhoOpen((o) => !o)}
            aria-expanded={whoOpen}
            aria-controls={whoPanelId}
            className={`${segment} ${whoOpen ? "bg-wash" : "hover:bg-wash"}`}
          >
            {/* The bedroom choice rides on the label, so the headcount below never gets cut off. */}
            <span className="truncate text-xs font-semibold text-ink">
              Who{ownRooms && <span className="font-normal text-muted"> · singles</span>}
            </span>
            <span className={`truncate text-sm ${who ? "font-semibold text-ink" : "text-muted"}`}>{who ?? "Add people"}</span>
          </button>

          {whoOpen && (
            <div
              id={whoPanelId}
              role="dialog"
              aria-label="Who's moving in"
              className="absolute inset-x-0 top-full z-30 mt-3 rounded-2xl border border-line bg-white p-5 shadow-[0_12px_32px_rgb(22_24_29/0.16)] sm:right-auto sm:w-[22rem]"
            >
              <WhoPicker size={size} onSize={setSize} singles={singles} onSingles={setSingles} />

              <div className="mt-4 border-t border-line pt-3">{count}</div>
            </div>
          )}
        </div>

        <span aria-hidden className={`h-8 w-px shrink-0 bg-line transition-opacity ${whoOpen || budgetFocused ? "opacity-0" : ""}`} />

        <div
          onClick={() => document.getElementById(budgetId)?.focus()}
          className={`${segment} cursor-text ${budgetFocused ? "bg-wash" : "hover:bg-wash"}`}
        >
          <label htmlFor={budgetId} className="cursor-text text-xs font-semibold text-ink">
            Budget
          </label>
          <MoneyInput
            id={budgetId}
            value={max}
            onChange={setMax}
            placeholder="Add budget"
            anyLabel="Any budget"
            suggestions={suggestions}
            suffix={priceMode === "pp" ? "/person" : "/mo"}
            onFocusChange={(f) => {
              setBudgetFocused(f);
              if (!f) return;
              setWhoOpen(false);
              reveal();
            }}
            className="text-sm font-semibold text-ink"
            anchorToParent
            panelClassName="inset-x-0 top-full mt-3 rounded-2xl sm:left-auto sm:w-80"
            // Split one way, per person and total are the same number, so there's nothing to choose.
            panelHeader={
              size?.min !== 1 ? (
                <div className="grid grid-cols-2 gap-1 border-b border-line bg-white p-2">
                  {(["pp", "total"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={mode === m}
                      onClick={() => setMode(m)}
                      className={`rounded-lg py-2 text-sm font-semibold transition-colors ${mode === m ? "bg-ink text-white" : "text-muted hover:bg-wash hover:text-ink"}`}
                    >
                      {m === "pp" ? "Per person" : "Total rent"}
                    </button>
                  ))}
                </div>
              ) : undefined
            }
            panelFooter={<div className="border-t border-line px-3 py-2.5">{count}</div>}
          />
        </div>

        <Link
          href={results.length && qs ? `/rentals?${qs}` : "/rentals"}
          aria-label={results.length ? `Search ${plural(results.length, "place")}` : "Browse all rentals"}
          className="ml-1 flex size-12 shrink-0 items-center justify-center gap-2 rounded-full bg-scarlet font-semibold text-white transition-colors hover:bg-scarlet-dark sm:w-auto sm:px-5"
        >
          <Icon name="search" className="size-[18px]" strokeWidth={2.25} />
          <span className="hidden sm:inline">Search</span>
        </Link>
      </div>
    </div>
  );
}
