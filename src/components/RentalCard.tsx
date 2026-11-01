"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import Icon from "./Icon";
import SaveButton from "./SaveButton";
import LuxuryBadge from "./LuxuryBadge";
import TourBadge from "./TourBadge";
import { NoPhoto, Photo } from "./Photo";
import {
  availableLabel,
  bathsLabel,
  bedsLabel,
  fullAddress,
  mediumPhoto,
  plural,
  usd,
  walkableBusStop,
  type Rental,
} from "@/lib/rentals";
import { rentalHref, sizeLabel } from "@/lib/filters";
import { UNIT_SPLIT, isSolo, singlesHeadcount, splitRent, type Split } from "@/lib/singles";

/** Cards preview the first photos; the listing page has the full gallery. */
const MAX_CARD_PHOTOS = 12;

export default function RentalCard({
  rental: r,
  split = UNIT_SPLIT,
  usualAvailable = null,
  active = false,
  lead = "rent",
  miss,
  onHover,
}: {
  rental: Rental;
  /** How the search splits rent; by the unit's own occupancy unless a group size is set. */
  split?: Split;
  /** "perPerson" leads with rent per person, for rows sorted by it. */
  lead?: "rent" | "perPerson";
  /** The move-in date most units share — cards only call out dates that differ. */
  usualAvailable?: string | null;
  active?: boolean;
  /** For a close match: the one thing it misses, e.g. "$20 over budget". */
  miss?: string;
  onHover?: (id: string | null) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState(0);
  const photos = r.photos.slice(0, MAX_CARD_PHOTOS);
  const href = rentalHref(r.id, split);
  const bus = walkableBusStop(r);
  const pp = splitRent(r, split);
  // One person pays the whole rent, so there's no separate per-person figure.
  const solo = isSolo(split);
  // "5 or 6": priced for 5, with what it comes to once the sixth joins.
  const filled = split.upTo ? `${usd(splitRent(r, split, split.upTo))}/person with ${sizeLabel(split.upTo)}` : null;
  const availability = r.available && r.available !== usualAvailable ? availableLabel(r) : null;

  // Photos swipe natively on touch screens; on desktop the arrows scroll the same strip.
  const go = (d: number) => {
    const el = scroller.current;
    if (!el) return;
    const next = (index + d + photos.length) % photos.length;
    el.scrollTo({ left: next * el.clientWidth, behavior: Math.abs(next - index) > 1 ? "auto" : "smooth" });
  };
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
    setIndex(i);
    setSeen((s) => Math.max(s, i));
  };

  return (
    <article
      onMouseEnter={() => onHover?.(r.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`group relative overflow-hidden rounded-xl bg-white transition-shadow ${
        active ? "ring-2 ring-ink" : "ring-1 ring-line hover:shadow-[0_6px_24px_rgb(22_24_29/0.12)]"
      }`}
    >
      {/* Sits above the card-wide link so swipes reach the photo strip. */}
      <div className="relative z-10 aspect-[4/3] overflow-hidden bg-wash">
        <Link href={href} tabIndex={-1} aria-hidden="true" className="block h-full">
          {photos.length ? (
            <div
              ref={scroller}
              onScroll={onScroll}
              className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
            >
              {photos.map((src, i) => (
                <div key={src} className="h-full w-full shrink-0 snap-center">
                  {i <= seen + 1 && <Photo src={mediumPhoto(src)} alt={`${fullAddress(r)} photo ${i + 1}`} />}
                </div>
              ))}
            </div>
          ) : (
            <NoPhoto />
          )}
        </Link>

        {photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => go(-1)}
              className="absolute left-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Icon name="chevronLeft" className="size-4" strokeWidth={2.25} />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => go(1)}
              className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Icon name="chevronRight" className="size-4" strokeWidth={2.25} />
            </button>
            <span className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
              {index + 1} / {photos.length}
            </span>
          </>
        )}

        {(r.luxury || r.propertyType === "house") && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 flex gap-1.5">
            {r.luxury && <LuxuryBadge />}
            {r.propertyType === "house" && (
              <span className="rounded-md bg-white px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-ink shadow-sm">
                Whole house
              </span>
            )}
          </div>
        )}
        <div className="absolute right-2.5 top-2.5">
          <SaveButton id={r.id} />
        </div>
        <TourBadge rental={r} href={href} className="bottom-2 left-2" />
      </div>

      <div className="space-y-1 p-3.5">
        {miss && (
          <p className="mb-1.5 inline-flex rounded-full bg-scarlet-tint px-2.5 py-0.5 text-xs font-semibold text-scarlet">{miss}</p>
        )}
        {lead === "perPerson" && (
          <p className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-semibold tracking-[-0.02em]">{usd(pp)}</span>
            <span className="text-sm text-muted">/person</span>
          </p>
        )}
        <h3 className="truncate text-[15px] font-semibold leading-snug">
          <Link href={href} className="after:absolute after:inset-0 hover:underline">
            {fullAddress(r)}
          </Link>
        </h3>
        {lead === "rent" && (
          <p className="flex items-baseline gap-2">
            <span className="text-xl font-bold tracking-tight">{usd(r.rent)}</span>
            {solo ? (
              <span className="text-sm text-muted">/mo</span>
            ) : (
              <span className="text-sm font-semibold text-scarlet">{usd(pp)}/person</span>
            )}
          </p>
        )}
        <p className="text-sm text-body">
          {bedsLabel(r.beds)} · {bathsLabel(r.baths)}
          {split.basis === "singles"
            ? ` · ${plural(singlesHeadcount(r), "single")}`
            : r.occupancyListed && ` · Fits ${r.legalOccupancy}`}
        </p>
        {(bus || availability || filled || lead === "perPerson") && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted">
            {lead === "perPerson" && <span>{usd(r.rent)}/mo total</span>}
            {filled && <span>{filled}</span>}
            {bus && (
              <span className="inline-flex min-w-0 items-center gap-1.5" title={`${bus.minutes} min walk to the ${bus.stop.name} bus stop`}>
                <Icon name="bus" className="size-3.5 shrink-0 text-ink" />
                <span className="truncate">
                  {bus.minutes} min walk to {bus.stop.label}
                </span>
              </span>
            )}
            {availability && <span className="font-medium text-ink">{availability}</span>}
          </div>
        )}
      </div>
    </article>
  );
}
