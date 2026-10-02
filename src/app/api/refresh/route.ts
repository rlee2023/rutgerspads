import { revalidatePath, revalidateTag } from "next/cache";
import { getRentals } from "@/lib/data";

export const dynamic = "force-dynamic";

const MIN_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Vercel Cron calls this every morning (see vercel.json) so listings refresh even on days
 * nobody visits. Safe to leave public: it only forces a re-sync when the cached listings
 * are over an hour old, so repeated calls can't hammer tvdhousing.com.
 */
export async function GET() {
  const { syncedAt } = await getRentals();
  if (Date.now() - Date.parse(syncedAt) < MIN_INTERVAL_MS) {
    return Response.json({ refreshed: false, reason: "synced within the last hour", syncedAt });
  }
  revalidateTag("rentals", { expire: 0 });
  revalidatePath("/", "layout");
  return Response.json({ refreshed: true, previousSync: syncedAt });
}
