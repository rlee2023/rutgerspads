"use client";

import { useEffect, useMemo, useState } from "react";
import { LAST_SEARCH_KEY } from "@/components/rental/BackToResults";
import { useSearchParams } from "next/navigation";
import Icon from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
import MapView from "@/components/map/MapView";
import FilterBar from "./FilterBar";
import {
  DEFAULT_FILTERS,
  SORT_OPTIONS,
  applyFilters,
  closeMatches,
  loosenings,
  parseFilters,
  priceModeOf,
  serializeFilters,
  sizeLabel,
  splitOf,
  type Filters,
  type SortKey,
} from "@/lib/filters";
import { plural, usualAvailable, type Rental } from "@/lib/rentals";
import { isSolo, type Split } from "@/lib/singles";

// Formatted in New Jersey time so the server and browser render the same text.
const syncTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const moveIn = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

/** Close matches only show once results run this thin. */
const FEW_RESULTS = 3;

/** How the prices on this page are worked out, in a line. */
function splitNote(split: Split) {
  if (isSolo(split)) return split.upTo ? `Priced for you alone; homes fit ${split.upTo}.` : "Prices are the whole rent.";
  if (split.people)
    return split.upTo
      ? `What each of you pays if you're ${split.people}; homes fit ${sizeLabel(split.upTo)}.`
      : `What each of you pays, split ${split.people} ways.`;
  if (split.basis === "singles") return "Singles only: rent split one person per bedroom.";
  return "Add who's moving in to see what each of you pays.";
}

/** Filters to take off, each with how many homes there'd be without it. */
function Loosen({ options, onPick }: { options: ReturnType<typeof loosenings>; onPick: (next: Filters) => void }) {
  return (
    <>
      <p className="mt-1 text-sm text-muted">Take one of these off to see more:</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {options.map((l) => (
          <button
            key={l.label}
            type="button"
            onClick={() => onPick(l.next)}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold hover:border-ink"
          >
            <Icon name="close" className="size-3.5 text-muted" strokeWidth={2.5} />
            {l.label}
            <span className="font-normal text-muted">· {plural(l.count, "home")}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export default function RentalSearch({ rentals, syncedAt }: { rentals: Rental[]; syncedAt: string }) {
  // The URL is the source of truth, so searches are shareable and header links just work.
  const params = useSearchParams();
  const filters = useMemo(() => parseFilters(Object.fromEntries(params.entries())), [params]);
  const results = useMemo(() => applyFilters(rentals, filters), [rentals, filters]);
  const split = useMemo(() => splitOf(filters), [filters]);
  const priceMode = priceModeOf(filters);
  // Never a dead end: when results run thin, show what misses by just one thing.
  const close = useMemo(() => (results.length <= FEW_RESULTS ? closeMatches(rentals, filters) : []), [rentals, filters, results]);
  // Few results and nothing close: the filters worth taking off, by how much each opens up.
  const loosen = useMemo(
    () => (results.length <= FEW_RESULTS && !close.length ? loosenings(rentals, filters).slice(0, 4) : []),
    [rentals, filters, results, close],
  );
  const nearIds = useMemo(() => new Set(close.map((c) => c.rental.id)), [close]);
  const onMap = useMemo(() => [...results, ...close.map((c) => c.rental)], [results, close]);
  const usual = useMemo(() => usualAvailable(rentals), [rentals]);

  // Remember this search so a listing's "Back to results" returns here, filters intact.
  useEffect(() => {
    try {
      sessionStorage.setItem(LAST_SEARCH_KEY, `${window.location.pathname}${window.location.search}`);
    } catch {
      // Storage blocked — "Back to results" falls back to /rentals.
    }
  }, [params]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileMap, setMobileMap] = useState(false);

  // Next syncs useSearchParams with the native History API, so no server round-trip.
  const setFilters = (next: Filters) => {
    const qs = serializeFilters(next);
    window.history.replaceState(null, "", qs ? `/rentals?${qs}` : "/rentals");
  };

  return (
    <div>
      <div className="sticky top-16 z-[1050] border-b border-line bg-white">
        <div className="px-4 sm:px-6">
          <FilterBar filters={filters} onChange={setFilters} rentals={rentals} resultCount={results.length} closeCount={close.length} />
        </div>
      </div>

      {/* Map-forward like StreetEasy: it takes the larger share and runs to the screen edge. */}
      <div className="grid lg:grid-cols-[minmax(0,44fr)_minmax(0,56fr)]">
        <section className={`px-4 pb-24 pt-5 sm:px-6 ${mobileMap ? "hidden lg:block" : ""}`}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                {plural(results.length, "rental")} <span className="font-normal text-muted">in New Brunswick, NJ</span>
              </h1>
              <p className="mt-0.5 text-xs text-muted">
                {splitNote(split)}
                {usual && ` Move-in ${moveIn(usual)} unless noted.`}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted">Sort</span>
              <select
                value={filters.sort}
                onChange={(e) => setFilters({ ...filters, sort: e.target.value as SortKey })}
                className="h-9 rounded-lg border border-line bg-white px-2 font-semibold"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {results.length > 0 && (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {results.map((r) => (
                <RentalCard
                  key={r.id}
                  rental={r}
                  split={split}
                  usualAvailable={usual}
                  active={activeId === r.id}
                  onHover={setActiveId}
                />
              ))}
            </div>
          )}

          {!results.length && !close.length && (
            <div className="rounded-xl border border-dashed border-line px-6 py-10 text-center">
              <p className="font-semibold">No rentals match these filters.</p>
              {loosen.length > 0 && <Loosen options={loosen} onPick={setFilters} />}
              <button
                type="button"
                onClick={() => setFilters({ ...DEFAULT_FILTERS, sort: filters.sort, mode: filters.mode })}
                className="mt-5 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white"
              >
                Clear filters
              </button>
            </div>
          )}

          {results.length > 0 && loosen.length > 0 && (
            <div className="mt-8 rounded-xl bg-wash px-5 py-5 text-center">
              <p className="font-semibold">Want more options?</p>
              <Loosen options={loosen} onPick={setFilters} />
            </div>
          )}

          {close.length > 0 && (
            <section aria-labelledby="close-title" className={results.length ? "mt-10" : ""}>
              <h2 id="close-title" className="text-lg font-bold tracking-tight">
                Close matches
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {results.length ? "" : "Nothing matches everything yet. "}Each of these misses one thing you asked for.
              </p>
              <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {close.map(({ rental: r, miss }) => (
                  <RentalCard
                    key={r.id}
                    rental={r}
                    split={split}
                    usualAvailable={usual}
                    miss={miss}
                    active={activeId === r.id}
                    onHover={setActiveId}
                  />
                ))}
              </div>
            </section>
          )}

          <p className="mt-8 text-center text-xs text-muted">
            Listings sync automatically from tvdhousing.com · last synced {syncTime(syncedAt)}
          </p>
        </section>

        <aside
          className={`${
            mobileMap ? "fixed inset-x-0 bottom-0 top-[129px] z-[1000]" : "hidden"
          } lg:sticky lg:top-[129px] lg:block lg:h-[calc(100vh-129px)] lg:border-l lg:border-line`}
        >
          <MapView
            rentals={onMap}
            nearIds={nearIds}
            activeId={activeId}
            onHover={setActiveId}
            priceMode={priceMode}
            split={split}
          />
        </aside>
      </div>

      <button
        type="button"
        onClick={() => setMobileMap((v) => !v)}
        className="fixed bottom-6 left-1/2 z-[1100] inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lg lg:hidden"
      >
        <Icon name={mobileMap ? "list" : "map"} className="size-4" />
        {mobileMap ? "List" : "Map"}
      </button>
    </div>
  );
}
