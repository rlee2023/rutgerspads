"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import Icon from "@/components/Icon";
import { DEFAULT_FILTERS, applyFilters, priceSteps, serializeFilters } from "@/lib/filters";
import { BUS_NEAR_MAX, nearestBusStop, plural, usd, type Rental } from "@/lib/rentals";

const GROUPS = [1, 2, 3, 4, 5, 6, 7, 8];

/** One labeled segment of the search bar, wrapping a native select. */
function Segment({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="relative flex min-w-0 flex-1 cursor-pointer flex-col justify-center px-4 py-2.5 transition-colors hover:bg-wash focus-within:bg-wash sm:px-5">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full cursor-pointer appearance-none bg-transparent pr-6 text-[15px] font-semibold text-ink outline-none"
      >
        {children}
      </select>
      <Icon
        name="chevronDown"
        className="pointer-events-none absolute bottom-3.5 right-4 size-4 text-muted sm:right-5"
        strokeWidth={2}
      />
    </label>
  );
}

/** The home search: who's moving in, rooms, budget — with a live count of what fits. */
export default function HeroFinder({ rentals }: { rentals: Rental[] }) {
  const [group, setGroup] = useState(4);
  const [singles, setSingles] = useState(false);
  const [max, setMax] = useState(0);

  const filters = useMemo(
    () => ({ ...DEFAULT_FILTERS, group: group > 1 ? group : null, singles, max: max || null }),
    [group, singles, max],
  );
  const results = useMemo(() => applyFilters(rentals, filters), [rentals, filters]);
  const nearBus = results.filter((r) => (nearestBusStop(r)?.minutes ?? Infinity) <= BUS_NEAR_MAX).length;
  const qs = serializeFilters(filters);
  const budgets = useMemo(() => priceSteps(rentals, "pp"), [rentals]);

  return (
    <div className="mx-auto mt-8 max-w-3xl text-left">
      <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_8px_30px_rgb(22_24_29/0.08)] sm:flex-row sm:items-stretch">
        <div className="flex flex-col divide-y divide-line sm:flex-1 sm:flex-row sm:divide-x sm:divide-y-0">
          <Segment label="Who's moving in" value={String(group)} onChange={(v) => setGroup(Number(v))}>
            {GROUPS.map((g) => (
              <option key={g} value={g}>
                {g === 1 ? "Just me" : `${g} people`}
              </option>
            ))}
          </Segment>
          <Segment label="Rooms" value={singles ? "singles" : "shared"} onChange={(v) => setSingles(v === "singles")}>
            <option value="shared">Sharing is fine</option>
            <option value="singles">A single each</option>
          </Segment>
          <Segment label="Budget per person" value={String(max)} onChange={(v) => setMax(Number(v))}>
            <option value="0">Any price</option>
            {budgets.map((p) => (
              <option key={p} value={p}>
                Up to {usd(p)}
              </option>
            ))}
          </Segment>
        </div>
        <div className="border-t border-line p-2 sm:border-t-0">
          <Link
            href={results.length && qs ? `/rentals?${qs}` : "/rentals"}
            className="flex h-full min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-scarlet px-6 font-semibold text-white transition-colors hover:bg-scarlet-dark"
          >
            <Icon name="search" className="size-[18px]" strokeWidth={2} />
            {results.length ? `See ${plural(results.length, "place")}` : "Browse all rentals"}
          </Link>
        </div>
      </div>

      <p className="mt-3 flex items-center justify-center gap-1.5 px-1 text-sm text-muted" aria-live="polite">
        {results.length ? (
          <>
            <Icon name="bus" className="size-4 text-ink" />
            {nearBus === results.length ? "All" : nearBus} within {BUS_NEAR_MAX} min of a Rutgers bus stop
          </>
        ) : (
          "Nothing fits yet. Try sharing rooms or a higher budget."
        )}
      </p>
    </div>
  );
}
