import { Suspense } from "react";
import type { Metadata } from "next";
import RentalSearch from "@/components/search/RentalSearch";
import { forCards, getRentals } from "@/lib/data";

export const metadata: Metadata = { title: "New Brunswick rentals" };
export const revalidate = 300;

/** Same shape as the loaded page, so nothing jumps when results arrive. */
function SearchSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading rentals">
      <div className="border-b border-line">
        <div className="mx-auto flex max-w-[1440px] gap-2 overflow-hidden px-4 py-3 sm:px-6">
          {[150, 90, 136, 124, 84].map((w) => (
            <div key={w} className="h-10 shrink-0 animate-pulse rounded-full bg-wash" style={{ width: w }} />
          ))}
        </div>
      </div>
      <div className="mx-auto grid max-w-[1440px] lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)]">
        <div className="px-4 pt-5 sm:px-6">
          <div className="mb-5 h-6 w-60 animate-pulse rounded bg-wash" />
          <div className="grid gap-5 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="overflow-hidden rounded-xl ring-1 ring-line">
                <div className="aspect-[4/3] animate-pulse bg-wash" />
                <div className="space-y-2.5 p-3.5">
                  <div className="h-4 w-2/3 rounded bg-wash" />
                  <div className="h-5 w-1/2 rounded bg-wash" />
                  <div className="h-4 w-3/4 rounded bg-wash" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="hidden h-[calc(100vh-129px)] animate-pulse border-l border-line bg-wash lg:block" />
      </div>
    </div>
  );
}

export default async function RentalsPage() {
  const { rentals, syncedAt } = await getRentals();
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <RentalSearch rentals={forCards(rentals)} syncedAt={syncedAt} />
    </Suspense>
  );
}
