"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon, { type IconName } from "@/components/Icon";
import SearchSheet, { SheetSection } from "./SearchSheet";
import { BudgetOptions, CountedCheck, SearchSummary, WhereOptions, showLabel, whoSummary, type Update } from "./SearchOptions";
import WhoPicker from "./WhoPicker";
import {
  BATH_OPTIONS,
  BED_OPTIONS,
  DEFAULT_FILTERS,
  FLAGS,
  MORE_FILTERS,
  MUST_HAVES,
  activeFilterCount,
  bedsBathsLabel,
  budgetLabel,
  countMatches,
  refineCount,
  whereLabel,
  type Filters,
} from "@/lib/filters";
import type { Rental } from "@/lib/rentals";

type Panel = "where" | "who" | "budget" | "beds" | "more";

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
  const whoText = whoSummary(f);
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
        <SearchSummary f={f} onClick={() => setSheet(true)} />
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

      {/* Phones: every filter on one sheet, with the result count always in reach. */}
      {sheet && (
        <SearchSheet
          title="Filters"
          onClose={() => setSheet(false)}
          closeFrom={1024}
          className="lg:hidden"
          footer={
            <>
              <button
                type="button"
                onClick={clearAll}
                disabled={!activeFilterCount(f)}
                className="text-sm font-semibold underline underline-offset-2 disabled:text-muted disabled:no-underline"
              >
                Clear all
              </button>
              <button type="button" onClick={() => setSheet(false)} className="h-12 rounded-xl bg-ink px-6 text-base font-semibold text-white">
                {done}
              </button>
            </>
          }
        >
          <SheetSection title="Where">
            <WhereOptions f={f} set={set} rentals={rentals} />
          </SheetSection>
          <SheetSection title="Who">
            <WhoPicker size={f.group} onSize={(group) => set({ group })} singles={f.singles} onSingles={(singles) => set({ singles })} />
          </SheetSection>
          <SheetSection title="Budget">
            <BudgetOptions f={f} set={set} rentals={rentals} />
          </SheetSection>
          <SheetSection title="Bedrooms & bathrooms">
            <BedsBathsOptions f={f} set={set} />
          </SheetSection>
          <SheetSection title="Must-haves">
            <div className="flex flex-wrap gap-2">
              <MustHaves f={f} set={set} />
            </div>
          </SheetSection>
          <SheetSection title="More">
            <MoreOptions f={f} set={set} rentals={rentals} />
          </SheetSection>
        </SearchSheet>
      )}
    </div>
  );
}
