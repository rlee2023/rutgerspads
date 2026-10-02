import type { Metadata } from "next";
import SavedRentals from "@/components/SavedRentals";
import { forCards, getRentals } from "@/lib/data";

export const metadata: Metadata = { title: "Saved rentals" };
export const revalidate = 300;

export default async function SavedPage() {
  const { rentals } = await getRentals();
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">Saved rentals</h1>
      <SavedRentals rentals={forCards(rentals)} />
    </div>
  );
}
