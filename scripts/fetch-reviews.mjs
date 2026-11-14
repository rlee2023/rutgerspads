#!/usr/bin/env node
/**
 * Brings in the Tverdov Housing reviews that mention Roy from Roy's personal site.
 *
 * The personal site fetches them from Google every 4 hours (its GitHub workflow). That schedule
 * uses almost all of SerpAPI's free tier, so RutgersPads deliberately never searches on its own: it
 * copies the personal site's committed file from a local checkout instead. No API key, no quota.
 *
 *   npm run fetch:reviews                                  # from ~/Roy Website/roy-lee-website-main
 *   REVIEWS_FROM=/path/to/roy-lee-website npm run fetch:reviews
 *
 * Pull the personal site first (`git pull`) to get its latest refresh, then commit
 * src/data/reviews.json here. The reviews are real people's words: copied as-is, never edited.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const from = process.env.REVIEWS_FROM ?? join(homedir(), "Roy Website", "roy-lee-website-main");
const source = join(from, "src/data/reviews.generated.json");
const out = join(root, "src/data/reviews.json");

if (!existsSync(source)) {
  console.error(`[reviews] Can't find ${source}. Set REVIEWS_FROM to the personal site's folder.`);
  process.exit(1);
}
const next = JSON.parse(readFileSync(source, "utf8"));
if (!Array.isArray(next.reviews) || next.reviews.length === 0) {
  console.error("[reviews] The personal site's file has no reviews; keeping RutgersPads's current set.");
  process.exit(1);
}
const prev = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : { reviews: [] };

const key = (r) => `${r.author}|${r.text.slice(0, 60)}`;
const before = new Set(prev.reviews.map(key));
const after = new Set(next.reviews.map(key));
const added = next.reviews.filter((r) => !before.has(key(r)));
const gone = prev.reviews.filter((r) => !after.has(key(r)));

writeFileSync(out, `${JSON.stringify(next, null, 2)}\n`);
console.log(
  `[reviews] ${next.reviews.length} reviews mention Roy (was ${prev.reviews.length}): ` +
    `${added.length} new, ${gone.length} gone. The personal site last fetched them ${next.fetchedAt}.`,
);
for (const r of added) console.log(`  + ${r.rating}★ ${r.date} ${r.author}`);
for (const r of gone) console.log(`  - ${r.rating}★ ${r.date} ${r.author}`);
