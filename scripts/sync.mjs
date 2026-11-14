// Pulls listings from tvdhousing.com now, prints what changed, and saves
// src/data/rentals.json — the copy the site falls back to if tvdhousing.com is unreachable.
// The live site syncs on its own every 15 minutes; this is for checking and for that fallback.
//
// Run: npm run sync

import { readFileSync, writeFileSync } from "node:fs";
import { syncFromTvd } from "../src/lib/sync/tvd.ts";

const file = (p) => new URL(`../${p}`, import.meta.url);
const contact = JSON.parse(readFileSync(file("src/data/landlord.json"), "utf8"));
const snapshot = JSON.parse(readFileSync(file("src/data/rentals.json"), "utf8"));

const { syncedAt, rentals, report } = await syncFromTvd({ contact, previous: snapshot.rentals });

const before = new Map(snapshot.rentals.map((r) => [r.id, r]));
const after = new Set(rentals.map((r) => r.id));
const added = rentals.filter((r) => !before.has(r.id));
const removed = snapshot.rentals.filter((r) => !after.has(r.id));
const repriced = rentals.filter((r) => before.has(r.id) && before.get(r.id).rent !== r.rent);
const name = (r) => (r.unit ? `${r.address}, ${r.unit}` : r.address);

writeFileSync(file("src/data/rentals.json"), JSON.stringify({ syncedAt, rentals }, null, 2) + "\n");

// Record each unit's current listing id in units.tsv. That's how a later sync tells a unit
// that was rented and taken down from one that just hasn't been posted yet, in the report.
const [header, ...lines] = readFileSync(file("data/units.tsv"), "utf8").trimEnd().split("\n");
const cols = header.split("\t");
const at = (name) => cols.indexOf(name);
const pinned = [];
const updated = lines.map((line) => {
  const v = line.split("\t");
  const house = /^house$/i.test(v[at("type")].trim());
  const r = rentals.find((x) => x.address === v[at("address")].trim() && (house ? x.unit === null : x.unit === v[at("type")].trim()));
  if (r?.appfolioId && v[at("appfolio_id")] !== "-" && v[at("appfolio_id")] !== r.appfolioId) {
    v[at("appfolio_id")] = r.appfolioId;
    pinned.push(name(r));
  }
  return v.join("\t");
});
if (pinned.length) writeFileSync(file("data/units.tsv"), [header, ...updated].join("\n") + "\n");

console.log(
  `${rentals.length} units · ${report.posted} from data/units.tsv with a tvdhousing.com listing · ${report.added.length} new June 1 listings · ${report.direct.length} listed directly · ${report.notPosted.length} in the table but not posted`,
);
const section = (title, items) => items.length && console.log(`\n${title} (${items.length})\n${items.map((i) => `  • ${i}`).join("\n")}`);
section("Added since last sync", added.map(name));
section("Removed since last sync", removed.map(name));
section("Rent changed", repriced.map((r) => `${name(r)}: $${before.get(r.id).rent} → $${r.rent}`));
section("Listed directly from data/direct.json (the exception: not on tvdhousing.com)", report.direct);
section("In data/units.tsv but not on tvdhousing.com (left off RutgersPads until posted)", report.notPosted);
section("Taken down on tvdhousing.com (removed from RutgersPads)", report.takenDown);
section("New listing ids recorded in data/units.tsv", pinned);
section("New June 1 listings not in data/units.tsv (added, without heat/laundry/parking)", report.added);
section("Other tvdhousing.com listings not in data/units.tsv (left off RutgersPads)", report.notOnList);
section("tvdhousing.com overrode your table", report.overridden);
section("Legal occupancy not stated (priced per bedroom)", report.occupancyMissing);
section("Guessed matches — pin with appfolio_id", report.ambiguous);
section("Detail pages that failed (kept last sync's photos/description)", report.detailFailures);
