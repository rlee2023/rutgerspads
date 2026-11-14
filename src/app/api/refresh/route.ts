import { revalidatePath, revalidateTag } from "next/cache";
import { after } from "next/server";
import { lastSyncedAt } from "@/lib/data";

export const dynamic = "force-dynamic";

const MIN_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Vercel Cron calls this every hour (24 daily jobs in vercel.json, since the Hobby plan allows
 * each job to run once a day), so takedowns, new photos and price changes on tvdhousing.com
 * reach RutgersPads even when nobody is browsing. Safe to leave public: it only re-syncs when the
 * cached listings are over 15 minutes old, so repeated calls can't hammer tvdhousing.com.
 */
export async function GET(request: Request) {
  // The cache's own age: getRentals() would quietly re-sync an old copy without refreshing the pages.
  let syncedAt: string;
  try {
    syncedAt = await lastSyncedAt();
  } catch (err) {
    // Nothing cached and tvdhousing.com unreachable: leave the pages as they are and say why.
    console.error("[rueasy] refresh: tvdhousing.com sync failed:", err);
    return Response.json({ refreshed: false, error: (err as Error).message }, { status: 503 });
  }
  if (Date.now() - Date.parse(syncedAt) < MIN_INTERVAL_MS) {
    return Response.json({ refreshed: false, reason: "synced within the last 15 minutes", syncedAt });
  }
  revalidateTag("rentals", { expire: 0 });
  revalidatePath("/", "layout");
  // Render the search page now, which runs the sync, so the next visitor gets fresh listings
  // straight away instead of waiting on tvdhousing.com themselves. Cron calls arrive on the
  // deployment's own URL, which sits behind Vercel's login, so go through the public domain.
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = site ? `https://${site}` : new URL(request.url).origin;
  after(() => fetch(new URL("/rentals", origin)).catch(() => undefined));
  return Response.json({ refreshed: true, previousSync: syncedAt });
}
