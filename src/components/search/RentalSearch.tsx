"use client";

import { useEffect, useMemo, useState } from "react";
import { LAST_SEARCH_KEY } from "@/components/rental/BackToResults";
import { useSearchParams } from "next/navigation";
import Icon from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
import MapView from "@/components/map/MapView";
import FilterBar, { type CampusStats } from "./FilterBar";
import {
  DEFAULT_FILTERS,
  SORT_OPTIONS,
  applyFilters,
  basisOf,
  priceRange,
  priceSuggestions,
  parseFilters,
  serializeFilters,
  type Filters,
  type SortKey,
} from "@/lib/filters";
import { CAMPUSES, nearCampus, plural, usualAvailable, type Rental } from "@/lib/rentals";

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

export default function RentalSearch({ rentals, syncedAt }: { rentals: Rental[]; syncedAt: string }) {
  // The URL is the source of truth, so searches are shareable and header links just work.
  const params = useSearchParams();
  const filters = useMemo(() => parseFilters(Object.fromEntries(params.entries())), [params]);
  const results = useMemo(() => applyFilters(rentals, filters), [rentals, filters]);
  const basis = basisOf(filters);
  const usual = useMemo(() => usualAvailable(rentals), [rentals]);
  const range = useMemo(() => priceRange(rentals, filters.mode, basis), [rentals, filters.mode, basis]);
  const suggestions = useMemo(() => priceSuggestions(rentals, filters.mode, basis), [rentals, filters.mode, basis]);
  const campusStats = useMemo(
    () =>
      Object.fromEntries(
        CAMPUSES.map((c) => {
          return [c.id, { homes: rentals.filter((r) => nearCampus(r, c.id)).length }];
        }),
      ) as CampusStats,
    [rentals],
  );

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
          <FilterBar filters={filters} onChange={setFilters} range={range} suggestions={suggestions} campusStats={campusStats} />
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
                {filters.singles
                  ? "Singles only: rent split one person per bedroom."
                  : "Per-person rent assumes the unit is filled to its legal occupancy."}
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

          {results.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {results.map((r) => (
                <RentalCard
                  key={r.id}
                  rental={r}
                  basis={basis}
                  usualAvailable={usual}
                  active={activeId === r.id}
                  onHover={setActiveId}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line px-6 py-16 text-center">
              <p className="font-semibold">No rentals match these filters.</p>
              <p className="mt-1 text-sm text-muted">Try widening your price range or removing an amenity.</p>
              <button
                type="button"
                onClick={() => setFilters({ ...DEFAULT_FILTERS, sort: filters.sort, singles: filters.singles })}
                className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white"
              >
                Clear filters
              </button>
            </div>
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
          <MapView rentals={results} activeId={activeId} onHover={setActiveId} priceMode={filters.mode} basis={basis} />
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
