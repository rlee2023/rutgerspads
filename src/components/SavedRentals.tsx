"use client";

import Link from "next/link";
import Icon from "./Icon";
import RentalCard from "./RentalCard";
import { useSaved } from "@/lib/saved";
import { plural, usualAvailable, type Rental } from "@/lib/rentals";

export default function SavedRentals({ rentals }: { rentals: Rental[] }) {
  const { ids, ready } = useSaved();
  // Keep save order (newest first) and drop units taken down from tvdhousing.com.
  const saved = ids.flatMap((id) => rentals.find((r) => r.id === id) ?? []);
  const gone = ids.length - saved.length;

  if (!ready) return null;

  if (!saved.length) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-line px-6 py-16 text-center">
        <Icon name="heart" className="mx-auto size-8 text-muted" />
        <p className="mt-3 font-semibold">No saved rentals yet</p>
        <p className="mt-1 text-sm text-muted">
          {gone > 0
            ? `${plural(gone, "rental")} you saved ${gone === 1 ? "is" : "are"} no longer listed.`
            : "Tap the heart on any rental to keep it here for later."}
        </p>
        <Link href="/rentals" className="mt-5 inline-block rounded-lg bg-scarlet px-5 py-2.5 text-sm font-semibold text-white">
          Browse rentals
        </Link>
      </div>
    );
  }

  return (
    <>
      <p className="mt-1 text-muted">
        {saved.length} saved · stored on this device
        {gone > 0 && ` · ${gone} no longer listed`}
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {saved.map((r) => (
          <RentalCard key={r.id} rental={r} usualAvailable={usualAvailable(rentals)} />
        ))}
      </div>
    </>
  );
}
