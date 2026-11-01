import { Suspense } from "react";
import type { Metadata } from "next";
import GroupMatch from "@/components/group/GroupMatch";
import { forCards, getRentals } from "@/lib/data";

export const metadata: Metadata = {
  title: "Match your group",
  description: "Add everyone's budget and see the Rutgers rentals that fit your whole group, with how to split the rent.",
};
export const revalidate = 300;

export default async function GroupPage() {
  const { rentals } = await getRentals();
  // The group is read from the address, which only the browser knows.
  return (
    <Suspense>
      <GroupMatch rentals={forCards(rentals)} />
    </Suspense>
  );
}
