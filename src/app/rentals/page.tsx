import { Suspense } from "react";
import type { Metadata } from "next";
import RentalSearch from "@/components/search/RentalSearch";
import { forCards, getRentals } from "@/lib/data";

export const metadata: Metadata = { title: "New Brunswick rentals" };
export const revalidate = 300;

export default async function RentalsPage() {
  const { rentals, syncedAt } = await getRentals();
  return (
    <Suspense fallback={<div className="h-[calc(100vh-64px)] animate-pulse bg-wash" />}>
      <RentalSearch rentals={forCards(rentals)} syncedAt={syncedAt} />
    </Suspense>
  );
}
