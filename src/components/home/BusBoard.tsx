"use client";

import Link from "next/link";
import { useState } from "react";
import Icon from "@/components/Icon";
import { Photo } from "@/components/Photo";
import { BUS_NEAR_MAX, usd } from "@/lib/rentals";
import type { BoardStop } from "@/lib/busBoard";

/**
 * "Closest to a bus stop" as a departure board: pick a stop, read the walk times down the left,
 * and see the closest home beside it.
 */
export default function BusBoard({ stops }: { stops: BoardStop[] }) {
  const [activeId, setActiveId] = useState(stops[0]?.id);
  const stop = stops.find((s) => s.id === activeId) ?? stops[0];
  if (!stop) return null;
  const closest = stop.closest;

  return (
    <section aria-labelledby="bus-title" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="bus-title" className="text-xl font-bold tracking-tight sm:text-2xl">
            Closest to a bus stop
          </h2>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Bus stop">
            {stops.map((s) => {
              const on = s.id === stop.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveId(s.id)}
                  aria-pressed={on}
                  title={`${s.within} homes within a ${BUS_NEAR_MAX}-minute walk of ${s.name}`}
                  className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                    on ? "border-ink bg-ink text-white" : "border-line bg-white text-body hover:border-ink"
                  }`}
                >
                  <Icon name="bus" className="size-4" strokeWidth={1.8} />
                  {s.label}
                  <span className={`font-medium ${on ? "text-white/70" : "text-muted"}`}>{s.within}</span>
                </button>
              );
            })}
          </div>
        </div>
        <Link href="/rentals?bus=1&sort=walk_asc" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:text-scarlet">
          See all <Icon name="chevronRight" className="size-4" />
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-7">
        <ol className="overflow-hidden rounded-2xl border border-line" aria-label={`Walk times to ${stop.name}`}>
          {stop.rows.map((row) => (
            <li key={row.id} className="border-b border-line last:border-b-0">
              <Link href={`/rental/${row.id}`} className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-wash sm:gap-5 sm:px-5">
                <span className="flex w-14 shrink-0 items-baseline gap-1">
                  <span className="font-display text-[32px] font-semibold leading-none tracking-[-0.03em]">{row.minutes}</span>
                  <span className="text-xs text-muted">min</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold sm:text-base">{row.address}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {row.facts}
                    {row.moreUnits > 0 && ` · +${row.moreUnits} more ${row.moreUnits === 1 ? "unit" : "units"}`}
                  </span>
                </span>
                {row.tour && (
                  <span className="hidden items-center gap-1.5 text-xs font-semibold text-body sm:inline-flex">
                    <span className="grid size-[18px] place-items-center rounded-full bg-scarlet text-white">
                      <Icon name={row.tour === "Video" ? "play" : "orbit"} className={row.tour === "Video" ? "ml-px size-2" : "size-2.5"} filled={row.tour === "Video"} strokeWidth={row.tour === "Video" ? 0 : 2.5} />
                    </span>
                    {row.tour}
                  </span>
                )}
                {/* Stacked on phones so the address keeps its room; one line from tablet up. */}
                <span className="shrink-0 text-right text-[15px] font-bold sm:w-32">
                  {usd(row.perPerson)}
                  <span className="block text-xs font-medium text-muted sm:inline sm:text-[15px]">/person</span>
                </span>
                <Icon name="chevronRight" className="hidden size-4 shrink-0 text-muted sm:block" strokeWidth={2} />
              </Link>
            </li>
          ))}
        </ol>

        {closest && (
          <Link href={`/rental/${closest.id}`} className="group flex flex-col">
            <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-wash lg:aspect-auto lg:min-h-0 lg:flex-1">
              <Photo src={closest.photo} alt={closest.address} className="absolute inset-0 transition duration-300 group-hover:scale-[1.02]" />
              <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-[13px] font-bold shadow-[0_2px_10px_rgb(22_24_29/0.15)]">
                <Icon name="bus" className="size-4 text-scarlet" strokeWidth={2} />
                {closest.minutes} min walk to {stop.label}
              </span>
            </div>
            <div className="pt-3.5">
              <p className="text-xs font-semibold text-muted">Closest to {stop.label}</p>
              <p className="mt-0.5 text-lg font-semibold group-hover:underline">{closest.address}</p>
              <p className="mt-1 text-[15px] text-body">
                <b className="text-ink">{usd(closest.rent)}</b>/mo · <b className="text-scarlet">{usd(closest.perPerson)}/person</b> · {closest.facts}
              </p>
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}
