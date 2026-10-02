import { unstable_cache } from "next/cache";
import snapshot from "@/data/rentals.json";
import landlord from "@/data/landlord.json";
import type { Rental } from "./rentals";
import { syncFromTvd } from "./sync/tvd";

const fallback = snapshot as { syncedAt: string; rentals: Rental[] };

/**
 * Listings, synced from tvdhousing.com and cached for 15 minutes. Pages revalidate on their
 * own, so units posted or taken down on tvdhousing.com show up here without a deploy.
 * If tvdhousing.com can't be reached, the last saved sync (src/data/rentals.json) is served.
 */
export const getRentals = unstable_cache(
  async (): Promise<{ syncedAt: string; rentals: Rental[] }> => {
    try {
      const { syncedAt, rentals } = await syncFromTvd({ contact: landlord, previous: fallback.rentals });
      return { syncedAt, rentals };
    } catch (err) {
      console.error("[rueasy] tvdhousing.com sync failed — serving the saved copy:", err);
      return fallback;
    }
  },
  ["tvd-rentals-v3"],
  { revalidate: 900, tags: ["rentals"] },
);

export async function getRental(id: string) {
  const { rentals } = await getRentals();
  return { rental: rentals.find((r) => r.id === id), rentals };
}

/** What list views send to the browser — cards and map pins don't need the description. */
export const forCards = (rentals: Rental[]) => rentals.map((r) => ({ ...r, description: null }));
