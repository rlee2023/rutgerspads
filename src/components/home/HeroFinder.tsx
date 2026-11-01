"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import Icon from "@/components/Icon";
import MoneyInput from "@/components/search/MoneyInput";
import SearchSheet, { SheetSection } from "@/components/search/SearchSheet";
import { BudgetOptions, SearchSummary, WhereOptions, showLabel, useBudgetGuide } from "@/components/search/SearchOptions";
import WhoPicker from "@/components/search/WhoPicker";
import {
  DEFAULT_FILTERS,
  closeMatches,
  countMatches,
  ownRooms,
  priceModeOf,
  serializeFilters,
  splitOf,
  whereLabel,
  whoLabel,
  type Filters,
} from "@/lib/filters";
import { plural, type Rental } from "@/lib/rentals";
import { isSolo } from "@/lib/singles";

type Panel = "where" | "who";
/** The Where and Who cards' width (22rem). */
const PANEL_WIDTH = 352;

/**
 * The home search: which campus, who's moving in, and a budget — the rentals page's own three, so a
 * search carries straight over. Desktop gets one bar like Airbnb's; phones get the rentals page's
 * summary button, which opens all three on one sheet. Each shows how many homes fit as it changes.
 */
export default function HeroFinder({ rentals }: { rentals: Rental[] }) {
  const [f, setF] = useState<Filters>(DEFAULT_FILTERS);
  const set = (patch: Partial<Filters>) => setF((prev) => ({ ...prev, ...patch }));
  const [open, setOpen] = useState<Panel | null>(null);
  const [panelLeft, setPanelLeft] = useState(0);
  const [budgetFocused, setBudgetFocused] = useState(false);
  const [sheet, setSheet] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const triggers = useRef<Partial<Record<Panel, HTMLButtonElement | null>>>({});
  const budgetId = useId();
  const panelId = useId();

  // Someone moving in alone has their own bedroom anyway, so Singles only applies to groups.
  const search = useMemo(() => ({ ...f, singles: ownRooms(f) }), [f]);
  const results = useMemo(() => countMatches(rentals, search), [rentals, search]);
  const close = useMemo(() => (results ? 0 : closeMatches(rentals, search).length), [rentals, search, results]);
  // Even with nothing to show, the rentals page has the close matches and what to loosen.
  const qs = serializeFilters(search);
  const href = qs ? `/rentals?${qs}` : "/rentals";
  // One person's share is the whole rent, so a solo budget is in total rent.
  const priceMode = priceModeOf(search);
  const solo = isSolo(splitOf(search));
  const { suggestions } = useBudgetGuide(rentals, search);
  const touched = Boolean(f.campus.length || f.group || f.singles || f.max);

  // The bar sits low in the hero on laptops, so bring an opened card fully into view.
  const reveal = () =>
    requestAnimationFrame(() => {
      const card = root.current?.querySelector("[role=dialog], [role=listbox]");
      (card?.getAttribute("role") === "listbox" ? card.parentElement : card)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

  useEffect(() => {
    if (!open) return;
    reveal();
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(null);
      triggers.current[open]?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle(panel: Panel) {
    if (open === panel) return setOpen(null);
    const bar = root.current!.getBoundingClientRect();
    const btn = triggers.current[panel]!.getBoundingClientRect();
    // Under its own segment, kept within the bar.
    setPanelLeft(Math.max(0, Math.min(btn.left - bar.left, bar.width - PANEL_WIDTH)));
    setOpen(panel);
  }

  const count = (
    <p aria-live="polite" className="text-[13px] text-muted">
      {results ? (
        <>
          <b className="font-semibold text-ink">{plural(results, "home")}</b> fit
        </>
      ) : close ? (
        <>
          Nothing fits everything yet, but <b className="font-semibold text-ink">{close} come close</b>
        </>
      ) : (
        "Nothing fits yet. Search to see what to loosen."
      )}
    </p>
  );

  // Narrow laptops (lg–xl) tighten up so "Cook/Douglass" and "$1,000/person" still fit.
  const segment = "flex min-w-0 flex-1 flex-col justify-center overflow-hidden rounded-full px-5 py-2 text-left transition-colors lg:max-xl:px-3.5";
  const trigger = (panel: Panel, label: ReactNode, value: string | null, placeholder: string) => (
    <button
      ref={(el) => {
        triggers.current[panel] = el;
      }}
      type="button"
      onClick={() => toggle(panel)}
      aria-expanded={open === panel}
      aria-controls={open === panel ? panelId : undefined}
      className={`${segment} ${open === panel ? "bg-wash" : "hover:bg-wash"}`}
    >
      <span className="truncate text-xs font-semibold text-ink">{label}</span>
      <span className={`truncate text-sm lg:max-xl:text-[13px] ${value ? "font-semibold text-ink" : "text-muted"}`}>{value ?? placeholder}</span>
    </button>
  );
  // A divider fades beside the active segment, so the highlight reads as one piece.
  const divider = (hide: boolean) => <span aria-hidden className={`h-8 w-px shrink-0 bg-line transition-opacity ${hide ? "opacity-0" : ""}`} />;

  return (
    // The cards open under the bar, so it's their positioning parent.
    <div ref={root} className="relative mt-8 w-full max-w-2xl">
      {/* Phones: the rentals page's search button; it opens Where, Who and Budget on one sheet. */}
      <SearchSummary f={search} onClick={() => setSheet(true)} large className="sm:hidden" />

      <div
        role="search"
        className="hidden items-center rounded-full bg-white p-1.5 shadow-[0_8px_28px_rgb(22_24_29/0.09)] ring-1 ring-line sm:flex"
      >
        {trigger("where", "Where", whereLabel(f), "Any campus")}
        {divider(open === "where" || open === "who")}
        {/* The bedroom choice rides on the label, so the headcount below never gets cut off. */}
        {trigger("who", <>Who{ownRooms(f) && <span className="font-normal text-muted"> · singles</span>}</>, whoLabel(f.group), "Add people")}
        {divider(open === "who" || budgetFocused)}

        <div
          onClick={() => document.getElementById(budgetId)?.focus()}
          className={`${segment} cursor-text ${budgetFocused ? "bg-wash" : "hover:bg-wash"}`}
        >
          <label htmlFor={budgetId} className="cursor-text text-xs font-semibold text-ink">
            Budget
          </label>
          <MoneyInput
            id={budgetId}
            value={f.max}
            onChange={(max) => set({ max })}
            placeholder="Add budget"
            anyLabel="Any budget"
            suggestions={suggestions}
            suffix={priceMode === "pp" ? "/person" : "/mo"}
            onFocusChange={(focused) => {
              setBudgetFocused(focused);
              if (!focused) return;
              setOpen(null);
              reveal();
            }}
            className="text-sm font-semibold text-ink lg:max-xl:text-[13px]"
            anchorToParent
            panelClassName="right-0 top-full mt-3 w-80 rounded-2xl"
            // Split one way, per person and total are the same number, so there's nothing to choose.
            panelHeader={
              !solo ? (
                <div className="grid grid-cols-2 gap-1 border-b border-line bg-white p-2">
                  {(["pp", "total"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={f.mode === m}
                      onClick={() => set({ mode: m })}
                      className={`rounded-lg py-2 text-sm font-semibold transition-colors ${f.mode === m ? "bg-ink text-white" : "text-muted hover:bg-wash hover:text-ink"}`}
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
          href={href}
          aria-label={results ? `Search ${plural(results, "home")}` : "Search"}
          className="ml-1 flex size-12 shrink-0 items-center justify-center gap-2 rounded-full bg-scarlet font-semibold text-white transition-colors hover:bg-scarlet-dark sm:w-auto sm:px-5 lg:max-xl:w-12 lg:max-xl:px-0"
        >
          <Icon name="search" className="size-[18px]" strokeWidth={2.25} />
          <span className="lg:max-xl:hidden">Search</span>
        </Link>
      </div>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={open === "where" ? "Near which campus" : "Who's moving in"}
          style={{ left: panelLeft, width: PANEL_WIDTH }}
          className="absolute top-full z-30 mt-3 hidden rounded-2xl border border-line bg-white p-5 shadow-[0_12px_32px_rgb(22_24_29/0.16)] sm:block"
        >
          {open === "where" ? (
            <>
              <p className="px-2 pb-1 text-sm font-semibold">Near which campus?</p>
              <WhereOptions f={f} set={set} rentals={rentals} />
            </>
          ) : (
            <WhoPicker size={f.group} onSize={(group) => set({ group })} singles={f.singles} onSingles={(singles) => set({ singles })} />
          )}
          <div className="mt-4 border-t border-line pt-3">{count}</div>
        </div>
      )}

      {sheet && (
        <SearchSheet
          title="Search"
          onClose={() => setSheet(false)}
          closeFrom={640}
          className="sm:hidden"
          footer={
            <>
              <button
                type="button"
                onClick={() => setF(DEFAULT_FILTERS)}
                disabled={!touched}
                className="text-sm font-semibold underline underline-offset-2 disabled:text-muted disabled:no-underline"
              >
                Clear all
              </button>
              <Link
                href={href}
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-scarlet px-6 text-base font-semibold text-white transition-colors hover:bg-scarlet-dark"
              >
                <Icon name="search" className="size-[18px]" strokeWidth={2.25} />
                {results || close ? showLabel(results, close) : "Search"}
              </Link>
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
            <BudgetOptions f={f} set={set} rentals={rentals} maxOnly />
          </SheetSection>
        </SearchSheet>
      )}
    </div>
  );
}
