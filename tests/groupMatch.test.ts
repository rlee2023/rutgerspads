import { test } from "node:test";
import assert from "node:assert/strict";
import { matchGroup } from "../src/lib/groupMatch.ts";
import type { Rental } from "../src/lib/rentals.ts";

const home = (id: string, rent: number, beds: number, legalOccupancy: number) =>
  ({ id, rent, beds, legalOccupancy, photos: [] }) as unknown as Rental;

const group = (...people: [string, number][]) => people.map(([name, budget]) => ({ name, budget }));

test("an even split comes first when it fits every budget", () => {
  const res = matchGroup([home("pricier", 4500, 5, 6), home("cheap", 3500, 4, 5)], group(["A", 800], ["B", 1000], ["C", 1000], ["D", 1000], ["E", 900]));
  assert.deepEqual(res.matches.map((h) => h.rental.id), ["cheap", "pricier"]);
  assert.equal(res.matches[0].overEven.length, 0); // $700 each works for everyone
  assert.deepEqual(res.matches[1].overEven, ["A"]); // $900 each is too much for A
});

test("over an even split, the lowest budgets top out at their max and the rest split evenly", () => {
  const people = group(["Pete", 1200], ["Andrew", 1200], ["Mike", 1200], ["Andy", 900], ["Roy", 750]);
  const [dix] = matchGroup([home("28-dix", 4601, 5, 7)], people).matches;
  const share = Object.fromEntries(dix.shares.map((s) => [s.name, s]));
  assert.equal(share.Roy.share, 750);
  assert.equal(share.Andy.share, 900);
  assert.ok(share.Roy.atMax && share.Andy.atMax);
  for (const name of ["Pete", "Andrew", "Mike"]) {
    assert.ok(share[name].share === 983 || share[name].share === 984, `${name} pays about $984`);
    assert.equal(share[name].atMax, false);
  }
  assert.equal(dix.shares.reduce((sum, s) => sum + s.share, 0), 4601, "the shares add up to the rent");
  for (const s of dix.shares) assert.ok(s.share <= people.find((p) => p.name === s.name)!.budget, `${s.name} stays within budget`);
});

test("a home has to fit everyone, and Singles only needs a bedroom each", () => {
  const homes = [home("fits-4", 3000, 3, 4), home("five-sharing", 3500, 3, 5), home("five-singles", 3600, 5, 5)];
  const five = group(["A", 900], ["B", 900], ["C", 900], ["D", 900], ["E", 900]);
  assert.deepEqual(matchGroup(homes, five).matches.map((h) => h.rental.id), ["five-sharing", "five-singles"]);
  assert.deepEqual(matchGroup(homes, five, { ownRooms: true }).matches.map((h) => h.rental.id), ["five-singles"]);
});

test("homes within 10% over the combined budget are close matches, closest first", () => {
  const res = matchGroup([home("over-5", 2100, 2, 2), home("over-1", 2020, 2, 2), home("way-over", 2600, 2, 2)], group(["A", 1000], ["B", 1000]));
  assert.equal(res.matches.length, 0);
  assert.deepEqual(res.close.map((h) => h.rental.id), ["over-1", "over-5"]);
});

test("people without a budget don't count, and unnamed people get a placeholder", () => {
  const res = matchGroup([home("h", 1000, 2, 2)], [{ name: "", budget: 600 }, { name: "Sam", budget: null }, { name: "Ty", budget: 600 }]);
  assert.deepEqual(res.people, [{ name: "Person 1", budget: 600 }, { name: "Ty", budget: 600 }]);
  assert.equal(res.total, 1200);
});
