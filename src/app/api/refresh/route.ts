import { revalidatePath, revalidateTag } from "next/cache";
import { after } from "next/server";
import { getRentals } from "@/lib/data";

export const dynamic = "force-dynamic";

const MIN_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Vercel Cron calls this every 3 hours (eight daily jobs in vercel.json, since the Hobby plan
 * allows each job to run once a day), so new photos, price changes and takedowns on
 * tvdhousing.com reach RUEasy even when nobody is browsing. Safe to leave public: it only
 * re-syncs when the cached listings are over an hour old, so repeated calls can't hammer
 * tvdhousing.com.
 */
export async function GET(request: Request) {
  const { syncedAt } = await getRentals();
  if (Date.now() - Date.parse(syncedAt) < MIN_INTERVAL_MS) {
    return Response.json({ refreshed: false, reason: "synced within the last hour", syncedAt });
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
