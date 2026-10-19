"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/Icon";
import MoneyInput from "./MoneyInput";
import {
  AMENITY_FILTERS,
  BATH_OPTIONS,
  BED_OPTIONS,
  DEFAULT_FILTERS,
  GROUP_OPTIONS,
  activeFilterCount,
  type Filters,
} from "@/lib/filters";
import { CAMPUSES, CAMPUS_WALK_MAX, plural, usd, type CampusId } from "@/lib/rentals";

type Panel = "campus" | "price" | "beds" | "group" | "more";

/** How many homes are near each campus, for the campus panel. */
export type CampusStats = Record<CampusId, { homes: number }>;

function campusLabel(f: Filters) {
  if (f.campus.length === CAMPUSES.length) return "Both campuses";
  return CAMPUSES.find((c) => c.id === f.campus[0])?.label ?? "Campus";
}

function priceLabel(f: Filters) {
  const unit = f.mode === "pp" ? "/pp" : "";
  if (f.min && f.max) return `${usd(f.min)}–${usd(f.max)}${unit}`;
  if (f.max) return `Under ${usd(f.max)}${unit}`;
  if (f.min) return `${usd(f.min)}+${unit}`;
  return "Price";
}

function bedsLabel(f: Filters) {
  const sorted = [...f.beds].sort();
  const counts = sorted.filter((b) => b > 0).map((b) => (b === 5 ? "5+" : String(b)));
  const beds = [sorted.includes(0) && "Studio", counts.length && `${counts.join(", ")} bd`].filter(Boolean).join(", ");
  const parts = [beds || null, f.baths ? `${f.baths}+ ba` : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Beds & baths";
}

/** A mode switch rather than a filter: it changes how every per-person price is split. */
function SinglesSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      title="Everyone gets their own bedroom — rent is split one person per bedroom"
      className={`inline-flex h-10 shrink-0 items-center gap-2.5 rounded-full border pl-2.5 pr-4 text-sm font-semibold transition ${
        on ? "border-scarlet bg-scarlet-tint text-scarlet" : "border-line bg-white hover:border-ink"
      }`}
    >
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-scarlet" : "bg-line"}`}>
        <span
          className={`absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-[left] ${on ? "left-[18px]" : "left-0.5"}`}
        />
      </span>
      Singles only
    </button>
  );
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

export default function FilterBar({
  filters: f,
  onChange,
  range,
  suggestions,
  campusStats,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
  /** Cheapest and priciest listing in the current price mode. */
  range: [number, number] | null;
  /** Amounts listed under the price inputs. */
  suggestions: number[];
  campusStats: CampusStats;
}) {
  const [open, setOpen] = useState<Panel | null>(null);
  const [panelLeft, setPanelLeft] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<Filters>) => onChange({ ...f, ...patch });
  const moreCount = AMENITY_FILTERS.filter((a) => f[a.key]).length;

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
    // Panels live outside the horizontally-scrolling pill row so they aren't clipped.
    const bar = barRef.current!.getBoundingClientRect();
    const btn = e.currentTarget.getBoundingClientRect();
    setPanelLeft(Math.max(0, Math.min(btn.left - bar.left, bar.width - 340)));
    setOpen(panel);
  }

  const pill = (panel: Panel, label: string, active: boolean) => (
    <button
      type="button"
      onClick={(e) => toggle(panel, e)}
      aria-expanded={open === panel}
      className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition ${
        active ? "border-scarlet bg-scarlet-tint text-scarlet" : "border-line bg-white hover:border-ink"
      }`}
    >
      {label}
      <Icon name="chevronDown" className={`size-4 transition ${open === panel ? "rotate-180" : ""}`} strokeWidth={2} />
    </button>
  );

  return (
    <div ref={barRef} className="relative">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-3">
        <SinglesSwitch on={f.singles} onToggle={() => set({ singles: !f.singles })} />
        <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line" />
        {/* Where comes first, as in every search: one quiet pill like the rest, opening a pick-any panel. */}
        {pill("campus", campusLabel(f), f.campus.length > 0)}
        {pill("price", priceLabel(f), Boolean(f.min || f.max))}
        {pill("beds", bedsLabel(f), Boolean(f.beds.length || f.baths))}
        {pill("group", f.group ? (f.singles ? `${f.group}+ singles` : `Fits ${f.group}+`) : "Group size", Boolean(f.group))}
        {pill("more", moreCount ? `More (${moreCount})` : "More", moreCount > 0)}
        {activeFilterCount(f) > 0 && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_FILTERS, sort: f.sort, mode: f.mode, singles: f.singles })}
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
          className="absolute top-full z-[1200] -mt-1 w-[340px] max-w-[calc(100vw-32px)] rounded-xl border border-line bg-white p-5 shadow-[0_12px_40px_rgb(22_24_29/0.18)]"
        >
          {open === "campus" && (
            <div className="space-y-1">
              <p className="px-2 pb-1 text-sm font-semibold">Near which campus?</p>
              {/* Checkboxes, not a choice of one: either or both. */}
              {CAMPUSES.map((c) => {
                const on = f.campus.includes(c.id);
                const s = campusStats[c.id];
                return (
                  <label key={c.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-wash">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => set({ campus: on ? f.campus.filter((x) => x !== c.id) : [...f.campus, c.id] })}
                      className="size-[18px] accent-scarlet"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{c.label}</span>
                      <span className="block text-[13px] text-muted">{s.homes ? plural(s.homes, "home") : "No homes nearby yet"}</span>
                    </span>
                  </label>
                );
              })}
              <p className="px-2 pt-2 text-xs text-muted">
                Homes within a {CAMPUS_WALK_MAX}-minute walk of each campus. Pick one or both.
              </p>
            </div>
          )}

          {open === "price" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 rounded-lg bg-wash p-1 text-sm font-semibold">
                {(["pp", "total"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    // Typed amounts stay: switching after typing usually means "I meant total".
                    onClick={() => set({ mode: m })}
                    className={`rounded-md py-1.5 ${f.mode === m ? "bg-white shadow-sm" : "text-muted"}`}
                  >
                    {m === "pp" ? "Per person" : "Total rent"}
                  </button>
                ))}
              </div>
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
                      suffix={f.mode === "pp" ? "/person" : "/mo"}
                      autoFocus={k === "max"}
                      className="h-10 rounded-lg border border-line bg-white px-3 text-sm font-medium leading-10 text-ink focus-within:border-ink"
                    />
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted">
                {f.mode === "total"
                  ? "Total monthly rent for the whole unit."
                  : f.singles
                    ? "Singles only: rent split one person per bedroom."
                    : "Per person = monthly rent split across the legal occupancy."}
                {range && ` Listings run ${usd(range[0])} to ${usd(range[1])}${f.mode === "pp" ? " per person" : ""}.`}
              </p>
            </div>
          )}

          {open === "beds" && (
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
          )}

          {open === "group" && (
            <div className="space-y-3">
              <p className="text-sm font-semibold">How many people are moving in?</p>
              <div className="flex flex-wrap gap-2">
                <Chip selected={!f.group} onClick={() => set({ group: null })}>
                  Any
                </Chip>
                {GROUP_OPTIONS.map((g) => (
                  <Chip key={g} selected={f.group === g} onClick={() => set({ group: g })}>
                    {g === 8 ? "8+" : g}
                  </Chip>
                ))}
              </div>
              <p className="text-xs text-muted">
                {f.singles
                  ? "Singles only: shows places with a bedroom for each of you."
                  : "Shows places where at least that many people can legally live."}{" "}
                Not sure if you&apos;ll be 5 or 6? Pick 6.
              </p>
            </div>
          )}

          {open === "more" && (
            <div className="grid gap-1">
              {AMENITY_FILTERS.map((a) => (
                <label key={a.key} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-wash">
                  <input
                    type="checkbox"
                    checked={f[a.key]}
                    onChange={(e) => set({ [a.key]: e.target.checked })}
                    className="size-[18px] accent-scarlet"
                  />
                  <span className="text-sm font-medium">{a.label}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
