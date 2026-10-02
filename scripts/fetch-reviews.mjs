#!/usr/bin/env node
/**
 * Refreshes the Tverdov Housing reviews that mention Roy.
 *
 * Ported from Roy's personal site (Roy Website/roy-lee-website-main), which
 * shows the same reviews. Run it by hand — `npm run fetch:reviews` — then
 * commit src/data/reviews.json. It deliberately does not run on Vercel builds:
 * a build there can't save its budget ledger back to the repo, so every deploy
 * would start the month's count over and could overspend the shared quota.
 *
 * Never runs in the browser: the API key never reaches a visitor, there is no
 * CORS to fight, and visitors pay no request latency.
 *
 * ── Staying inside the free tier ──────────────────────────────────────────
 * SerpAPI's free plan allows 250 searches a month. A full pass over this
 * listing costs ~18 of them (Google fixes page one at 8 results, then 20 a
 * page across ~336 reviews), so a naive fetch-on-every-build would exhaust the
 * month in 13 builds. Three things prevent that, in order of cheapness:
 *
 *   1. AGE GATE — skip entirely if refreshed within MAX_AGE_DAYS. Costs 0.
 *   2. CHANGE PROBE — page one carries `place_info.reviews`, the listing's
 *      total review count. Comparing that (and the newest review) against last
 *      run detects additions and deletions for ONE request. Unchanged, we stop
 *      there and the month costs 1 instead of 18.
 *   3. BUDGET LEDGER — a running count of requests spent this calendar month,
 *      carried in the generated file. Nothing starts if it cannot be paid for,
 *      so the cap holds even if the other two are bypassed.
 *
 * Page one is reused as the first page of the full pass, so detecting a change
 * costs 1 request rather than throwing one away.
 *
 * It is deliberately impossible for this script to break a build: any failure
 * warns and leaves the previous file untouched.
 *
 *   npm run fetch:reviews                 # honours every gate
 *   FORCE_REVIEWS=1 npm run fetch:reviews # ignore the age gate and probe
 *
 * FORCE_REVIEWS does NOT bypass the budget — that is the point of the budget.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const OUT = resolve(root, "src/data/reviews.json");

/** Whose mentions we're collecting. Word-bounded so "Royal" doesn't match. */
const NAME = /\broy\b/i;

/**
 * Google's internal id for the Tverdov Housing listing, from the `lrd=`
 * fragment of its Maps URL. Verified to resolve to "Tverdov Housing",
 * 214 Easton Ave, New Brunswick NJ.
 */
const DATA_ID = "0x89c3c655f903267d:0x8f3125c1df13102c";

/** API allows 1–20; the default of 10 would double the request count. */
const PER_PAGE = 20;

/**
 * Hard ceiling on requests per calendar month. SerpAPI's free tier is 250 a
 * month for the whole account, and Roy's personal site caps itself at 200, so
 * this one stays at 40 to keep the two together under the limit. That still
 * covers two full passes (~18 requests each) plus change probes.
 */
const MONTHLY_BUDGET = 40;

/** Don't even probe if the file was refreshed this recently. */
const MAX_AGE_DAYS = 7;

/**
 * Runaway-pagination guard, with generous headroom: the listing already holds
 * ~336 reviews, and a cap that merely cleared today's count would begin
 * silently dropping the oldest as it grows.
 */
const MAX_PAGES = 60;

/** Minimal .env reader — avoids a dependency just to find one key. */
function loadEnvFile() {
  for (const name of [".env.local", ".env"]) {
    const envPath = resolve(root, name);
    if (!existsSync(envPath)) continue;
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  }
}

function warn(msg) {
  console.warn(`[reviews] ${msg}`);
}

/**
 * Google reports dates relatively ("4 days ago"). Baked into a committed file
 * refreshed only on deploy, those rot into lies. Prefer the absolute iso_date.
 */
function displayDate(r) {
  if (r.iso_date) {
    const d = new Date(r.iso_date);
    if (!Number.isNaN(d.valueOf())) {
      return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    }
  }
  return r.date || "";
}

/** Map SerpAPI's shape onto the `Review` interface in src/lib/reviews.ts. */
function toReview(r, i) {
  const author = r.user?.name?.trim() || "Google user";
  return {
    id: `${author.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${i}`,
    author,
    rating: Number(r.rating) || 5,
    date: displayDate(r),
    text: (r.snippet || r.extracted_snippet?.original || "").trim(),
  };
}

/** Identity of the newest review, so an edit or a new arrival is detectable. */
function newestKey(raw) {
  if (!raw) return null;
  return [
    raw.user?.name ?? "",
    raw.iso_date ?? raw.date ?? "",
    (raw.snippet ?? "").slice(0, 60),
  ].join("|");
}

function readState() {
  if (!existsSync(OUT)) return {};
  try {
    return JSON.parse(readFileSync(OUT, "utf8"));
  } catch {
    return {};
  }
}

async function main() {
  loadEnvFile();
  const key = process.env.SERPAPI_KEY;
  if (!key) {
    warn("SERPAPI_KEY not set — keeping the existing reviews file.");
    return;
  }

  const prev = readState();
  const force = Boolean(process.env.FORCE_REVIEWS);
  const month = new Date().toISOString().slice(0, 7);

  // ── Gate 1: age ──────────────────────────────────────────────────────────
  if (!force && prev.fetchedAt) {
    const ageDays = (Date.now() - new Date(prev.fetchedAt)) / 86_400_000;
    if (ageDays < MAX_AGE_DAYS) {
      console.log(
        `[reviews] checked ${ageDays.toFixed(1)}d ago — skipping, 0 requests ` +
          `(FORCE_REVIEWS=1 to override).`
      );
      return;
    }
  }

  // ── Gate 3: budget ledger (carried across runs in the generated file) ────
  const ledger =
    prev.budget?.month === month
      ? { ...prev.budget }
      : { month, requests: 0 };
  const remaining = () => MONTHLY_BUDGET - ledger.requests;

  if (remaining() < 1) {
    warn(
      `monthly budget spent (${ledger.requests}/${MONTHLY_BUDGET} for ${month}) ` +
        `— keeping the existing reviews file.`
    );
    return;
  }

  /** Every network call goes through here so nothing escapes the ledger. */
  async function request(token) {
    if (remaining() < 1) throw new Error("monthly budget exhausted mid-pass");
    const url = new URL("https://serpapi.com/search.json");
    url.searchParams.set("engine", "google_maps_reviews");
    url.searchParams.set("data_id", DATA_ID);
    url.searchParams.set("api_key", key);
    url.searchParams.set("sort_by", "newestFirst");
    if (token) {
      url.searchParams.set("next_page_token", token);
      // `num` is rejected on the first page — Google fixes it at 8 results —
      // and is only accepted once paginating.
      url.searchParams.set("num", String(PER_PAGE));
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    ledger.requests += 1; // count the attempt: SerpAPI may bill it either way
    // Read the body even on an error status: SerpAPI explains the problem in
    // `error`, and a bare status code makes this needlessly hard to debug.
    const json = await res.json().catch(() => null);
    if (json?.error) throw new Error(json.error);
    if (!res.ok) throw new Error(`SerpAPI returned HTTP ${res.status}`);
    return json;
  }

  const save = (extra) =>
    writeFileSync(
      OUT,
      `${JSON.stringify(
        {
          fetchedAt: new Date().toISOString(),
          place: prev.place ?? null,
          totalReviews: prev.totalReviews ?? null,
          newest: prev.newest ?? null,
          scanned: prev.scanned ?? null,
          reviews: prev.reviews ?? [],
          ...extra,
          budget: ledger,
        },
        null,
        2
      )}\n`
    );

  // ── Gate 2: one-request change probe ─────────────────────────────────────
  const first = await request(null);
  const place = first.place_info ?? null;
  const total = place?.reviews ?? null;
  const newest = newestKey(first.reviews?.[0]);

  if (!place && !(first.reviews ?? []).length) {
    throw new Error("no place info and no reviews — check DATA_ID.");
  }

  // FORCE_REVIEWS only bypasses the age gate. The probe still applies: if the
  // listing genuinely hasn't changed there is nothing to re-fetch, and paying
  // ~18 requests to rewrite identical data would defeat the budget. To rebuild
  // regardless — say after changing how reviews are mapped — delete the
  // generated file, which clears the comparison state.
  const unchanged = prev.totalReviews === total && prev.newest === newest;

  if (unchanged) {
    // Stamp fetchedAt so the age gate resets; the month cost 1 request.
    save({ place: place?.title ?? prev.place ?? null });
    console.log(
      `[reviews] no change (${total} reviews on listing) — 1 request, ` +
        `${ledger.requests}/${MONTHLY_BUDGET} used this month.`
    );
    return;
  }

  // ── Full pass. Refuse to start one we cannot pay for. ────────────────────
  const pagesNeeded =
    total != null ? Math.ceil(Math.max(0, total - 8) / PER_PAGE) : 1;
  if (pagesNeeded > remaining()) {
    warn(
      `a full pass needs ~${pagesNeeded} more requests but only ${remaining()} ` +
        `remain this month — keeping the existing reviews file.`
    );
    save({ place: place?.title ?? prev.place ?? null });
    return;
  }

  const collected = [...(first.reviews ?? [])]; // page one is reused, not wasted
  let token = first.serpapi_pagination?.next_page_token ?? null;

  for (let page = 1; page < MAX_PAGES && token; page++) {
    const json = await request(token);
    const batch = json.reviews ?? [];
    collected.push(...batch);
    token = json.serpapi_pagination?.next_page_token ?? null;
    if (batch.length === 0) break;
  }

  const fresh = collected
    .map(toReview)
    .filter((r) => r.text && NAME.test(r.text));

  // Google sometimes stops issuing page tokens well short of the listing's
  // total. A partial pass is authoritative only for the reviews it reached:
  // anyone it never saw is older than the horizon, not gone, so their known
  // review is carried forward rather than silently dropped. Google allows one
  // review per account per place, so the author identifies the review; a
  // reviewer who was reached but no longer mentions Roy is correctly dropped.
  const incomplete = total != null && collected.length < total;
  const seen = new Set(collected.map((r) => r.user?.name?.trim() || ""));
  const carried = incomplete
    ? (prev.reviews ?? []).filter((r) => !seen.has(r.author))
    : [];
  // Carried reviews all sit beyond the horizon, so appending keeps newest-first.
  const matched = [...fresh, ...carried].map((r, i) => ({
    ...r,
    id: `${r.author.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${i}`,
  }));

  save({
    place: place?.title ?? null,
    totalReviews: total,
    newest,
    scanned: collected.length,
    reviews: matched,
  });

  console.log(
    `[reviews] ${place?.title ?? "listing"}: ${collected.length}/${total} scanned, ` +
      `${matched.length} mention Roy` +
      (carried.length ? ` (${carried.length} carried past the scan horizon)` : "") +
      ` — ${ledger.requests}/${MONTHLY_BUDGET} requests used this month.`
  );
  if (incomplete) {
    warn(
      `Google stopped paginating at ${collected.length} of ${total}; older ` +
        `mentions were kept from the previous run.`
    );
  }
}

main().catch((err) => {
  // Never fail the build: a stale-but-real reviews file beats a broken deploy.
  warn(`refresh failed (${err.message}) — keeping the existing reviews file.`);
});
