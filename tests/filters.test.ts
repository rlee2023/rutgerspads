import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_FILTERS,
  activeFilterCount,
  applyFilters,
  closeMatches,
  countMatches,
  loosenings,
  parseFilters,
  rentalHref,
  serializeFilters,
  splitFromParams,
  splitOf,
  type Filters,
} from "../src/lib/filters";
import { splitRent } from "../src/lib/singles";
import type { Rental } from "../src/lib/rentals";

// The search's rules: a group's price, Singles only, the campus filter, must-haves, close matches,
// the counts behind "Show N homes", and the group carried from a search to a listing.

const YARD = { lat: 40.4996, lng: -74.4483 };
const COOK = { lat: 40.4791, lng: -74.4316 };

function home(id: string, o: Partial<Rental> = {}): Rental {
  const beds = o.beds ?? 3;
  const legalOccupancy = o.legalOccupancy ?? beds;
  const rent = o.rent ?? 3000;
  return {
    id,
    address: `${id} St`,
    unit: null,
    propertyType: "apartment",
    luxury: false,
    town: "New Brunswick",
    state: "NJ",
    zip: "08901",
    beds,
    baths: 1,
    legalOccupancy,
    occupancyListed: true,
    rent,
    perPerson: Math.round(rent / legalOccupancy),
    amenities: { heat: null, cooling: null, laundry: true, hasDriveway: false, drivewaySpots: null, streetParking: null, utilitiesIncluded: false },
    pets: null,
    available: null,
    ...YARD,
    photos: ["/a.jpg"],
    videoId: null,
    tours: [],
    description: null,
    deposit: null,
    appfolioId: null,
    direct: false,
    furnished: false,
    ...o,
  };
}

const search = (f: Partial<Filters>): Filters => ({ ...DEFAULT_FILTERS, ...f });
const ids = (list: Rental[]) => list.map((r) => r.id);

test("a group's price is rent split across the group, and a range is priced for the smaller number", () => {
  const r = home("a", { beds: 5, legalOccupancy: 7, rent: 4600 });
  assert.equal(splitRent(r, splitOf(search({}))), 657, "no group: split to legal occupancy");
  assert.equal(splitRent(r, splitOf(search({ group: { min: 5, max: 5 } }))), 920);
  assert.equal(splitRent(r, splitOf(search({ group: { min: 5, max: 6 } }))), 920, "5 or 6 is priced for 5");
  assert.equal(splitRent(r, splitOf(search({ group: { min: 1, max: 1 } }))), 4600, "alone, you pay it all");
});

test("homes have to legally fit the top of a group's range, and the budget is checked against the group's price", () => {
  const fits5 = home("fits5", { beds: 5, legalOccupancy: 5, rent: 4500 });
  const fits6 = home("fits6", { beds: 5, legalOccupancy: 6, rent: 4500 });
  assert.deepEqual(ids(applyFilters([fits5, fits6], search({ group: { min: 5, max: 6 } }))), ["fits6"]);
  // $4,500 split 5 ways is $900 each: inside a $900 budget, outside $850.
  assert.equal(countMatches([fits6], search({ group: { min: 5, max: 6 }, max: 900 })), 1);
  assert.equal(countMatches([fits6], search({ group: { min: 5, max: 6 }, max: 850 })), 0);
});

test("Singles only asks for a bedroom each; one bedroom short is a close match, and it can be loosened", () => {
  const three = home("three", { beds: 3, legalOccupancy: 6 });
  const four = home("four", { beds: 4, legalOccupancy: 4 });
  const f = search({ group: { min: 4, max: 4 }, singles: true });
  assert.deepEqual(ids(applyFilters([three, four], f)), ["four"]);
  assert.deepEqual(
    closeMatches([three, four], f).map((c) => c.miss),
    ["3 beds for 4 of you"],
  );
  assert.deepEqual(
    loosenings([three, four], f).map((l) => [l.label, l.count]),
    [["Singles only", 2]],
  );
});

test("a group's legal fit is never offered as a filter to remove", () => {
  const small = home("small", { beds: 2, legalOccupancy: 2 });
  assert.deepEqual(loosenings([small], search({ group: { min: 5, max: 5 } })), []);
});

test("the campus filter keeps homes near either campus picked, and suggests the ones a short walk past", () => {
  const ca = home("ca", YARD);
  const cd = home("cd", COOK);
  assert.deepEqual(ids(applyFilters([ca, cd], search({ campus: ["ca"] }))), ["ca"]);
  assert.deepEqual(ids(applyFilters([ca, cd], search({ campus: ["cd"] }))), ["cd"]);
  assert.deepEqual(ids(applyFilters([ca, cd], search({ campus: ["ca", "cd"] }))).sort(), ["ca", "cd"], "both, not either/or");
  const between = home("between", { lat: 40.487, lng: -74.437 });
  const miss = closeMatches([between], search({ campus: ["ca"] }))[0]?.miss ?? "";
  assert.match(miss, /min walk to College Ave/);
});

test("must-haves only pass on a clear yes; unknowns read as 'ask'", () => {
  const yes = home("yes", { pets: { cats: true, dogs: "none" } });
  const unknown = home("unknown", { amenities: null, pets: null });
  assert.deepEqual(ids(applyFilters([yes, unknown], search({ laundry: true, pets: true }))), ["yes"]);
  assert.deepEqual(closeMatches([unknown], search({ laundry: true })).map((c) => c.miss), ["Ask about laundry"]);
});

test("close matches miss exactly one thing, by a little", () => {
  const over50 = home("over50", { rent: 3150 });
  const over300 = home("over300", { rent: 3900 });
  const twoMisses = home("two", { rent: 3150, amenities: null });
  const f = search({ group: { min: 3, max: 3 }, max: 1000, laundry: true });
  assert.deepEqual(
    closeMatches([over50, over300, twoMisses], f).map((c) => [c.rental.id, c.miss]),
    [["over50", "$50 over budget"]],
  );
});

test("the counts match the results, and only filters that narrow are counted", () => {
  const list = [home("a"), home("b", { amenities: null }), home("c", COOK)];
  const f = search({ laundry: true, campus: ["ca"], singles: true, sort: "price_asc" });
  assert.equal(countMatches(list, f), applyFilters(list, f).length);
  assert.equal(countMatches(list, f), 1);
  assert.equal(activeFilterCount(f), 2, "laundry and campus; Singles only and sort don't narrow");
});

test("filters survive the address bar, and a listing link carries the group", () => {
  const f = search({ group: { min: 5, max: 6 }, singles: true, campus: ["cd"], driveway: true, max: 1100 });
  assert.deepEqual(parseFilters(Object.fromEntries(new URLSearchParams(serializeFilters(f)))), f);

  const split = splitOf(f);
  const href = rentalHref("28-dix", split);
  assert.equal(href, "/rental/28-dix?singles=1&group=5-6");
  assert.deepEqual(splitFromParams(new URLSearchParams(href.split("?")[1])), split);
  assert.equal(rentalHref("28-dix", splitOf(search({}))), "/rental/28-dix", "no group, plain link");
});
