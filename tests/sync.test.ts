import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { syncFromTvd, type SyncResult } from "../src/lib/sync/tvd";

// One sync against a fake tvdhousing.com and a test table, covering every listing rule:
// live units, takedowns, never-posted units, the direct-listing exception (47 Ray), June 1
// listings added on their own, other listings left off, and a listing posted without a street.

const SITE = "https://tvdhousing.com/central-jersey-homes-for-rent/";
const PORTAL = "https://tverdov.appfolio.com/listings";
const lid = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;

const cards = [
  { id: lid(1), address: "10 Live St, Apt 1, New Brunswick, NJ 08901", rent: "$3,100", beds: "3 Beds", baths: "1 Baths", avail: "Available 6/1/27" },
  { id: lid(5), address: "99 New St, New Brunswick, NJ 08901", rent: "$2,500", beds: "2 Beds", baths: "1 Baths", avail: "Available 6/1/27" },
  { id: lid(6), address: "88 Now St, New Brunswick, NJ 08901", rent: "$1,500", beds: "1 Beds", baths: "1 Baths", avail: "Available NOW" },
  { id: lid(7), address: "New Brunswick - Apt 1, New Brunswick, NJ 08901", rent: "$3,706", beds: "3 Beds", baths: "1.5 Baths", avail: "Available 6/1/27" },
  { id: lid(8), address: "1 Elsewhere Rd, Highland Park, NJ 08904", rent: "$3,995", beds: "5 Beds", baths: "3 Baths", avail: "Available NOW" },
];
const descriptions: Record<string, string> = {
  [lid(1)]: "Bright apartment, legal for 4. Call 732-344-0701 or lease@tvdhousing.com.",
  [lid(5)]: "A new two bedroom.",
  [lid(7)]: "Fully renovated! 12 Test Ave Apt 1 features 3 beds.",
};

const grid = cards
  .map(
    (c) => `<a href="${SITE}?lid=${c.id}">View</a><div class="list-img"><span class="address">${c.address}</span>
      <span class="rent-price">${c.rent}</span><span class="beds">${c.beds}</span><span class="baths">${c.baths}</span>
      <span class="lstng-avail">${c.avail}</span></div>`,
  )
  .join("\n");
const detail = (id: string) => `<div data-href="https://images.cdn.appfolio.com/tverdov/images/${id}/large.jpg" data-id="apfl_gal_img_1"></div>
  <p class="desctitle">Listing</p><p class="desc">${descriptions[id] ?? "A home."}</p>`;
const markers = [
  { latitude: 40.5, longitude: -74.45, address: "10 Live St - Apt 1, New Brunswick, NJ", detail_page_url: `/listings/detail/${lid(1)}` },
  // AppFolio pins a street-less listing at the city itself; it must not be used.
  { latitude: 40.486, longitude: -74.452, address: "New Brunswick - Apt 1, New Brunswick, NJ", detail_page_url: `/listings/detail/${lid(7)}` },
];

const TABLE = [
  "address\ttype\ttown\tbeds\tbaths\tlegal_occ\trent\theat\tcooling\tlaundry\tdriveway\tstreet_parking\tutilities_included\tpets\tluxury\towner\tappfolio_id",
  `10 Live St\tApt 1\tNew Brunswick\t3\t1\t4\t3000\tForced Heat\tCentral Air\tYes\tNo\t3 passes\tNo\tCats\tYes\t\t${lid(1)}`,
  `20 Gone St\tApt 1\tNew Brunswick\t2\t1\t2\t2000\tForced Heat\tCentral Air\tYes\tNo\t2 passes\tNo\tCats\t\t\t${lid(2)}`,
  "30 Soon St\tHouse\tNew Brunswick\t4\t2\t5\t4000\tSteam Radiator\tWindow AC\tYes\t2 cars\t3 passes\tNo\tNo Pets\t\t\t",
  "47 Direct St\tUnit A\tNew Brunswick\t5\t2\t5\t6375\t\t\tYes\tYes\t\tNo\t\tYes\t\t",
  "12 Test Ave\tApt 1\tNew Brunswick\t3\t1.5\t4\t3706\tForced Heat\tCentral Air\tNo\tNo\t3 passes\tNo\tNo Pets\t\t\t",
].join("\n");

let result: SyncResult;
let dir: string;
const cwd = process.cwd();
const realFetch = globalThis.fetch;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "rueasy-sync-"));
  mkdirSync(join(dir, "data"));
  writeFileSync(join(dir, "data", "units.tsv"), TABLE + "\n");
  writeFileSync(
    join(dir, "data", "direct.json"),
    JSON.stringify({ "47 Direct St": { available: "2027-06-15", furnished: true, photos: ["/images/direct.jpg"], description: "Call {phone}.", units: { "Unit A": {} } } }),
  );
  writeFileSync(join(dir, "data", "locations.json"), JSON.stringify({ "12 Test Ave": [40.11, -74.11], "47 Direct St": [40.22, -74.22] }));
  writeFileSync(join(dir, "data", "settings.json"), JSON.stringify({ moveIn: "2027-06-07" }));
  process.chdir(dir);
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === SITE) return new Response(grid);
    if (url.startsWith(`${SITE}?lid=`)) return new Response(detail(url.split("lid=")[1]));
    if (url === PORTAL) return new Response(`<script>var map = { markers: ${JSON.stringify(markers)} };</script>`);
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  result = await syncFromTvd({ contact: { phone: "(732) 832-3028", email: "roy@tvdhousing.com" } });
});

after(() => {
  globalThis.fetch = realFetch;
  process.chdir(cwd);
  rmSync(dir, { recursive: true, force: true });
});

const byId = (id: string) => result.rentals.find((r) => r.id === id);

test("a live unit takes tvdhousing.com's rent and keeps the table's amenities and tags", () => {
  const r = byId("10-live-st-apt-1")!;
  assert.equal(r.rent, 3100);
  assert.equal(r.legalOccupancy, 4);
  assert.equal(r.amenities?.heat, "Forced Heat");
  assert.equal(r.luxury, true);
  assert.equal(r.available, "2027-06-07", "the site-wide move-in date wins");
  assert.deepEqual([r.lat, r.lng], [40.5, -74.45]);
  assert.match(r.description ?? "", /732-832-3028/, "inquiries go to RutgersPads's number");
  assert.match(r.description ?? "", /roy@tvdhousing\.com/);
});

test("a unit taken down on tvdhousing.com comes off, and one never posted stays off", () => {
  assert.equal(byId("20-gone-st-apt-1"), undefined);
  assert.equal(byId("30-soon-st"), undefined);
  assert.ok(result.report.takenDown.includes("20 Gone St, Apt 1"));
  assert.ok(result.report.notPosted.includes("30 Soon St"));
});

test("a direct listing (the 47 Ray exception) shows without a tvdhousing.com listing", () => {
  const r = byId("47-direct-st-unit-a")!;
  assert.ok(r, "listed");
  assert.equal(r.direct, true);
  assert.equal(r.available, "2027-06-15", "its own move-in date beats the site-wide one");
  assert.equal(r.furnished, true);
  assert.equal(r.luxury, true);
  assert.deepEqual(r.photos, ["/images/direct.jpg"]);
  assert.equal(r.description, "Call 732-832-3028.");
  assert.deepEqual([r.lat, r.lng], [40.22, -74.22]);
  assert.ok(result.report.direct.includes("47 Direct St, Unit A"));
});

test("a June 1 listing that isn't in the table is added, as an apartment with unknown amenities", () => {
  const r = byId("99-new-st")!;
  assert.ok(r, "added");
  assert.equal(r.propertyType, "apartment");
  assert.equal(r.amenities, null);
  assert.equal(r.available, "2027-06-07");
  assert.ok(result.report.added.includes("99 New St — $2,500"));
});

test("other listings that aren't in the table are left off, and other towns are ignored", () => {
  assert.equal(byId("88-now-st"), undefined);
  assert.ok(result.report.notOnList.includes("88 Now St — $1,500"));
  assert.ok(!result.rentals.some((r) => r.address.includes("Elsewhere")));
});

test("a listing posted without a street finds its row through its description, and skips the city pin", () => {
  const r = byId("12-test-ave-apt-1")!;
  assert.ok(r, "matched to its table row");
  assert.equal(r.appfolioId, lid(7));
  assert.equal(r.amenities?.heat, "Forced Heat");
  assert.deepEqual([r.lat, r.lng], [40.11, -74.11], "the building's position, not AppFolio's city pin");
});
