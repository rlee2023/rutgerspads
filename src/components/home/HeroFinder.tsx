"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Icon from "@/components/Icon";
import MoneyInput from "@/components/search/MoneyInput";
import { DEFAULT_FILTERS, applyFilters, priceSuggestions, serializeFilters, type PriceMode } from "@/lib/filters";
import { people, plural, type Rental } from "@/lib/rentals";

/** 8 means 8 or more. */
const GROUPS = [1, 2, 3, 4, 5, 6, 7, 8];
const n = (g: number) => (g === 8 ? "8+" : String(g));

/** A group size, or a range for groups still deciding ("5 or 6"). */
type Size = { min: number; max: number };

function whoLabel(size: Size | null) {
  if (!size) return null;
  if (size.min !== size.max) return `${size.min}–${n(size.max)} people`;
  return size.max === 8 ? "8+ people" : people(size.max);
}

/** Tap one number for a size; tap a second to make a range; tap again to start over. */
function tapSize(size: Size | null, g: number): Size | null {
  if (!size) return { min: g, max: g };
  if (size.min === size.max) return g === size.min ? null : { min: Math.min(g, size.min), max: Math.max(g, size.min) };
  return { min: g, max: g };
}

/**
 * The home search, one bar like Airbnb's: who's moving in, a budget, search. "Who" opens a card
 * with the group size and the own-bedrooms choice; "Budget" is typed, with suggestions like
 * StreetEasy's. Each shows how many places fit as it changes.
 */
export default function HeroFinder({ rentals }: { rentals: Rental[] }) {
  const [size, setSize] = useState<Size | null>(null);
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

  // A range has to fit its larger number, so everyone fits either way.
  const group = size?.max ?? null;
  // Someone moving in alone has their own bedroom anyway, so the choice only applies to groups.
  const solo = size?.max === 1;
  const ownRooms = singles && !solo;
  const filters = useMemo(
    () => ({ ...DEFAULT_FILTERS, group, singles: ownRooms, mode, max }),
    [group, ownRooms, mode, max],
  );
  const results = useMemo(() => applyFilters(rentals, filters), [rentals, filters]);
  const qs = serializeFilters(filters);
  const suggestions = useMemo(() => priceSuggestions(rentals, mode, ownRooms ? "singles" : "shared"), [rentals, mode, ownRooms]);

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
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-semibold">How many people?</p>
                {size && (
                  <button type="button" onClick={() => setSize(null)} className="text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">
                    Clear
                  </button>
                )}
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {GROUPS.map((g) => {
                  const end = size && (g === size.min || g === size.max);
                  const between = size && g > size.min && g < size.max;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={Boolean(end || between)}
                      onClick={() => setSize(tapSize(size, g))}
                      className={`h-11 rounded-xl border text-sm font-semibold transition-colors ${
                        end ? "border-ink bg-ink text-white" : between ? "border-ink bg-wash" : "border-line hover:border-ink"
                      }`}
                    >
                      {n(g)}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-[13px] text-muted">
                {!size
                  ? "Not sure yet? Tap two numbers, like 5 and 6."
                  : size.min === size.max
                    ? `Places that fit at least ${n(size.max)}. Not sure? Tap a second number.`
                    : `Places that fit at least ${n(size.max)}, so everyone fits either way.`}
              </p>

              {/* "Singles only": the students' own term, and the same name as the switch on the rentals page. */}
              {!solo && (
                <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-4">
                  <span>
                    <span className="block text-sm font-semibold">Singles only</span>
                    <span className="block text-[13px] text-muted">Everyone gets their own bedroom.</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={singles}
                    aria-label="Singles only: everyone gets their own bedroom"
                    onClick={() => setSingles(!singles)}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${singles ? "bg-scarlet" : "bg-line"}`}
                  >
                    <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-[left] ${singles ? "left-[22px]" : "left-0.5"}`} />
                  </button>
                </div>
              )}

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
            suffix={mode === "pp" ? "/person" : "/mo"}
            onFocusChange={(f) => {
              setBudgetFocused(f);
              if (!f) return;
              setWhoOpen(false);
              reveal();
            }}
            className="text-sm font-semibold text-ink"
            anchorToParent
            panelClassName="inset-x-0 top-full mt-3 rounded-2xl sm:left-auto sm:w-80"
            panelHeader={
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
