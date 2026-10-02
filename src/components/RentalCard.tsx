"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "./Icon";
import SaveButton from "./SaveButton";
import { NoPhoto, Photo } from "./Photo";
import {
  availableLabel,
  bathsLabel,
  bedsLabel,
  fullAddress,
  plural,
  kindLabel,
  mediumPhoto,
  usd,
  walkToCollegeAve,
  type Rental,
} from "@/lib/rentals";
import { perPerson, singlesHeadcount, type SplitBasis } from "@/lib/singles";

export default function RentalCard({
  rental: r,
  basis = "shared",
  active = false,
  onHover,
}: {
  rental: Rental;
  basis?: SplitBasis;
  active?: boolean;
  onHover?: (id: string | null) => void;
}) {
  const [index, setIndex] = useState(0);
  const count = r.photos.length;
  const walk = walkToCollegeAve(r);
  const step = (d: number) => setIndex((i) => (i + d + count) % count);

  return (
    <article
      onMouseEnter={() => onHover?.(r.id)}
      onMouseLeave={() => onHover?.(null)}
      className={`group relative overflow-hidden rounded-xl bg-white transition ${
        active ? "ring-2 ring-scarlet" : "ring-1 ring-line hover:shadow-[0_6px_24px_rgb(22_24_29/0.12)]"
      }`}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-wash">
        {count ? <Photo src={mediumPhoto(r.photos[index])} alt={`${fullAddress(r)} photo ${index + 1}`} /> : <NoPhoto />}

        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => step(-1)}
              className="absolute left-2 top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Icon name="chevronLeft" className="size-4" strokeWidth={2.25} />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => step(1)}
              className="absolute right-2 top-1/2 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 opacity-0 shadow transition group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Icon name="chevronRight" className="size-4" strokeWidth={2.25} />
            </button>
            <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
              {index + 1} / {count}
            </span>
          </>
        )}

        <div className="absolute left-2.5 top-2.5 flex gap-1.5">
          {r.propertyType === "house" && (
            <span className="rounded-md bg-white px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-ink shadow-sm">
              Whole house
            </span>
          )}
          {r.videoId && (
            <span className="inline-flex items-center gap-1 rounded-md bg-ink/80 px-2 py-1 text-[11px] font-semibold text-white">
              <Icon name="play" className="size-3" filled /> Video
            </span>
          )}
        </div>
        <div className="absolute right-2.5 top-2.5">
          <SaveButton id={r.id} />
        </div>
      </div>

      <div className="space-y-1 p-3.5">
        <p className="text-xs text-muted">
          {kindLabel(r)} in {r.town}
        </p>
        <h3 className="truncate text-[15px] font-semibold leading-snug">
          <Link href={`/rental/${r.id}`} className="after:absolute after:inset-0 hover:underline">
            {fullAddress(r)}
          </Link>
        </h3>
        <p className="flex items-baseline gap-2">
          <span className="text-xl font-bold tracking-tight">{usd(r.rent)}</span>
          <span className="text-sm font-semibold text-scarlet">{usd(perPerson(r, basis))}/person</span>
        </p>
        <p className="text-sm text-body">
          {bedsLabel(r.beds)} · {bathsLabel(r.baths)}
          {basis === "singles"
            ? ` · ${plural(singlesHeadcount(r), "single")}`
            : r.occupancyListed && ` · Fits ${r.legalOccupancy}`}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs text-muted">
          {walk != null && (
            <span className="inline-flex items-center gap-1">
              <Icon name="walk" className="size-3.5" /> {walk} min to College Ave
            </span>
          )}
          {r.appfolioId ? availableLabel(r) && <span>{availableLabel(r)}</span> : <span>Listing coming soon</span>}
        </div>
      </div>
    </article>
  );
}
