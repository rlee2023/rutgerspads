"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/Icon";
import {
  AMENITY_FILTERS,
  BATH_OPTIONS,
  BED_OPTIONS,
  DEFAULT_FILTERS,
  GROUP_OPTIONS,
  activeFilterCount,
  type Filters,
  type PriceMode,
} from "@/lib/filters";
import { usd } from "@/lib/rentals";

type Panel = "price" | "beds" | "group" | "more";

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
  steps,
}: {
  filters: Filters;
  onChange: (next: Filters) => void;
  /** Price options per mode, reaching the priciest listing. */
  steps: Record<PriceMode, number[]>;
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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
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
          {open === "price" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 rounded-lg bg-wash p-1 text-sm font-semibold">
                {(["pp", "total"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set({ mode: m, min: null, max: null })}
                    className={`rounded-md py-1.5 ${f.mode === m ? "bg-white shadow-sm" : "text-muted"}`}
                  >
                    {m === "pp" ? "Per person" : "Total rent"}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(["min", "max"] as const).map((k) => (
                  <label key={k} className="space-y-1 text-xs font-semibold text-muted">
                    {k === "min" ? "Minimum" : "Maximum"}
                    <select
                      value={f[k] ?? ""}
                      onChange={(e) => set({ [k]: e.target.value ? Number(e.target.value) : null })}
                      className="h-10 w-full rounded-lg border border-line bg-white px-2 text-sm font-medium text-ink"
                    >
                      <option value="">No {k}</option>
                      {steps[f.mode].map((v) => (
                        <option key={v} value={v}>
                          {usd(v)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted">
                {f.mode === "total"
                  ? "Total monthly rent for the whole unit."
                  : f.singles
                    ? "Singles only: rent split one person per bedroom."
                    : "Per person = monthly rent split across the legal occupancy."}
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
                  : "Shows places where at least that many people can legally live."}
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
