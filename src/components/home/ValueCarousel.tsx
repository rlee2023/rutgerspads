"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
import type { Rental } from "@/lib/rentals";

/**
 * "Best value per person" as a carousel: cards lead with rent per person, and a slice of the
 * next card always shows, so it's clear there's more without making the row taller.
 */
export default function ValueCarousel({
  rentals,
  total,
  usual,
}: {
  rentals: Rental[];
  /** Every listing, for the "See all" link. */
  total: number;
  usual: string | null;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setAtStart(el.scrollLeft < 8);
    setAtEnd(el.scrollLeft + el.clientWidth > el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  // Page by most of a screen, leaving the peeking card as the first one on the next page.
  const page = (d: number) => {
    const el = track.current;
    if (el) el.scrollBy({ left: d * el.clientWidth * 0.8, behavior: "smooth" });
  };

  const arrow = (d: number, disabled: boolean, label: string) => (
    <button
      type="button"
      onClick={() => page(d)}
      disabled={disabled}
      aria-label={label}
      className="grid size-10 place-items-center rounded-full border border-ink bg-white text-ink transition-colors hover:bg-wash disabled:border-line disabled:text-[#c4c7cd] disabled:hover:bg-white"
    >
      <Icon name={d < 0 ? "chevronLeft" : "chevronRight"} className="size-[18px]" strokeWidth={2} />
    </button>
  );

  return (
    <section aria-labelledby="value-title" className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="value-title" className="text-xl font-bold tracking-tight sm:text-2xl">
            Best value per person
          </h2>
          <p className="mt-1 text-sm text-body sm:text-[15px]">Sorted by rent per person when every legal bed is filled.</p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <Link href="/rentals?sort=pp_asc" className="text-sm font-semibold hover:text-scarlet">
            See all {total}
          </Link>
          <div className="hidden gap-2 sm:flex">
            {arrow(-1, atStart, "Previous homes")}
            {arrow(1, atEnd, "More homes")}
          </div>
        </div>
      </div>
      {/* The 4px of padding (offset by the negative margin) keeps the cards' outlines from being clipped. */}
      <div ref={track} onScroll={measure} className="no-scrollbar -m-1 flex snap-x snap-mandatory scroll-px-1 gap-5 overflow-x-auto scroll-smooth p-1">
        {rentals.map((r) => (
          <div
            key={r.id}
            className="w-[calc((100%-1.25rem)/1.15)] shrink-0 snap-start sm:w-[calc((100%-2.5rem)/2.25)] lg:w-[calc((100%-3.75rem)/4.25)] [&>article]:h-full"
          >
            <RentalCard rental={r} usualAvailable={usual} lead="perPerson" />
          </div>
        ))}
      </div>
    </section>
  );
}
