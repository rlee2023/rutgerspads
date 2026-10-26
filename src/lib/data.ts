import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unstable_cache } from "next/cache";
import snapshot from "@/data/rentals.json";
import landlord from "@/data/landlord.json";
import type { Rental } from "./rentals";
import { loadDetail, syncFromTvd } from "./sync/tvd";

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

/**
 * Never render availability older than this — re-check tvdhousing.com first. Kept above the hourly
 * cron, so normal traffic never syncs inline; it's the backstop for when the cron is late.
 */
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

/**
 * Each listing's detail page (photos, description, legal occupancy, pets) is cached for two hours.
 * Availability, rent and takedowns all come from the one listings page, so a sync is a couple of
 * requests instead of dozens — tvdhousing.com's host challenges servers that send bursts.
 */
const cachedDetail = (lid: string) =>
  unstable_cache(() => loadDetail(lid), ["tvd-detail-v1", lid], { revalidate: 7200, tags: ["rental-details"] })();

// Renders that need a sync at the same moment share one, instead of each hitting tvdhousing.com.
let inflight: Promise<Listings> | null = null;

function sync(): Promise<Listings> {
  inflight ??= syncFromTvd({ contact: landlord, previous: saved.rentals, detail: cachedDetail })
    .then(({ syncedAt, rentals }) => ({ syncedAt, rentals }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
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
  ["tvd-rentals-v10", tableVersion()],
  { revalidate: 900, tags: ["rentals"] },
);

/**
 * The cache refreshes in the background, so after a quiet stretch (no visitors for hours)
 * it can hand back an old copy once. Rented units shouldn't linger, so anything older than
 * MAX_AGE_MS is re-checked against tvdhousing.com before it's shown.
 */
export async function getRentals(): Promise<Listings> {
  let cached: Listings;
  try {
    cached = await cachedListings();
  } catch (err) {
    // Nothing cached yet and tvdhousing.com unreachable: show the copy saved at deploy time.
    console.error("[rueasy] tvdhousing.com sync failed with nothing cached — showing the deploy-time copy:", err);
    return saved;
  }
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
