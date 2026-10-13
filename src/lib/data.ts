import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unstable_cache } from "next/cache";
import snapshot from "@/data/rentals.json";
import landlord from "@/data/landlord.json";
import type { Rental } from "./rentals";
import { syncFromTvd } from "./sync/tvd";

type Listings = { syncedAt: string; rentals: Rental[] };

const saved = snapshot as Listings;

/**
 * Changes whenever any file in data/ that the sync reads does, so a deployed edit is never hidden
 * behind an older cached sync.
 */
function tableVersion() {
  const hash = createHash("sha1");
  for (const file of ["units.tsv", "direct.json", "locations.json", "settings.json"]) {
    try {
      hash.update(readFileSync(join(process.cwd(), "data", file)));
    } catch {
      hash.update(`missing:${file}`);
    }
  }
  return hash.digest("hex").slice(0, 10);
}

/** Never render availability older than this — re-check tvdhousing.com first, so rented units don't linger. */
const MAX_AGE_MS = 30 * 60 * 1000;

async function sync(): Promise<Listings> {
  const { syncedAt, rentals } = await syncFromTvd({ contact: landlord, previous: saved.rentals });
  return { syncedAt, rentals };
}

/**
 * Synced from tvdhousing.com and cached for 15 minutes. A failed refresh throws, so the
 * cache keeps serving the last successful sync rather than reverting to the deploy-time
 * copy. Only a build falls back to src/data/rentals.json, so a deploy never fails because
 * tvdhousing.com blinked.
 */
const cachedListings = unstable_cache(
  async (): Promise<Listings> => {
    try {
      return await sync();
    } catch (err) {
      if (process.env.NEXT_PHASE === "phase-production-build") {
        console.error("[rueasy] tvdhousing.com sync failed during build — using the saved copy:", err);
        return saved;
      }
      throw err;
    }
  },
  ["tvd-rentals-v9", tableVersion()],
  { revalidate: 900, tags: ["rentals"] },
);

/**
 * The cache refreshes in the background, so after a quiet stretch (no visitors for hours)
 * it can hand back an old copy once. Rented units shouldn't linger, so anything older than
 * MAX_AGE_MS is re-checked against tvdhousing.com before it's shown.
 */
export async function getRentals(): Promise<Listings> {
  const cached = await cachedListings();
  if (Date.now() - Date.parse(cached.syncedAt) < MAX_AGE_MS) return cached;
  try {
    return await sync();
  } catch (err) {
    console.error("[rueasy] tvdhousing.com unreachable — showing the last successful sync:", err);
    return cached;
  }
}

/** When the cached listings were synced, without re-checking tvdhousing.com. */
export async function lastSyncedAt() {
  return (await cachedListings()).syncedAt;
}

export async function getRental(id: string) {
  const { rentals } = await getRentals();
  return { rental: rentals.find((r) => r.id === id), rentals };
}

/** What list views send to the browser — cards and map pins don't need the description. */
export const forCards = (rentals: Rental[]) => rentals.map((r) => ({ ...r, description: null }));
