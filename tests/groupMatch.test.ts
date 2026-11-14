import { test } from "node:test";
import assert from "node:assert/strict";
import { matchGroup, type Member, type RoomPref } from "../src/lib/groupMatch";
import type { Rental } from "../src/lib/rentals";

// Group match as a leasing agent does it: lay the group out in each home's bedrooms, split the rent,
// and say what would have to give when a home doesn't work exactly as asked.

const home = (id: string, rent: number, beds: number, legalOccupancy: number) =>
  ({ id, rent, beds, legalOccupancy, photos: [] }) as unknown as Rental;

const group = (...people: [string, number, RoomPref?][]): Member[] =>
  people.map(([name, budget, room = "single"]) => ({ name, budget, room }));

const shares = (s: { people: { name: string; share: number }[] }) => Object.fromEntries(s.people.map((p) => [p.name, p.share]));

test("a home that works exactly as asked: everyone in their room, within budget", () => {
  const [s] = matchGroup([home("four", 4000, 4, 4)], group(["A", 1100], ["B", 1100], ["C", 1100], ["D", 1100])).scenarios;
  assert.deepEqual(s.tradeoffs, []);
  assert.deepEqual(Object.values(shares(s)), [1000, 1000, 1000, 1000]);
  assert.ok(s.people.every((p) => p.room === "single"));
});

test("people happy to share take the shared bedroom, and pay less for it", () => {
  // Singles can go to $1,100; the two sharing to $900. A 3-bedroom for 4 means one shared room.
  const people = group(["Tom", 1100], ["Jack", 1100], ["Roy", 900, "share"], ["Andy", 900, "share"]);
  const [s] = matchGroup([home("three", 3300, 3, 5)], people).scenarios;
  assert.deepEqual(s.tradeoffs, []);
  const roy = s.people.find((p) => p.name === "Roy")!;
  assert.equal(roy.room, "shared");
  assert.equal(roy.with, "Andy");
  // Shared rooms pay 20% less by default: $917 for a single, $733 for each of the two sharing.
  assert.deepEqual(shares(s), { Tom: 917, Jack: 917, Roy: 733, Andy: 733 });
  assert.equal(Object.values(shares(s)).reduce((a, b) => a + b), 3300, "the shares add up to the rent");
});

test("how much less a shared room pays is the group's call", () => {
  const people = group(["Solo", 1500], ["Pat", 1500, "share"], ["Sam", 1500, "share"]);
  const homes = [home("two", 2000, 2, 3)];
  assert.deepEqual(shares(matchGroup(homes, people, { shareRate: "half" }).scenarios[0]), { Solo: 1000, Pat: 500, Sam: 500 });
  assert.deepEqual(Object.values(shares(matchGroup(homes, people, { shareRate: "same" }).scenarios[0])).sort(), [666, 667, 667]);
});

test("when there aren't enough bedrooms, the lowest budgets among those who wanted singles share", () => {
  const people = group(["A", 1100], ["B", 1000], ["C", 950], ["D", 900]);
  const [s] = matchGroup([home("three", 3200, 3, 4)], people).scenarios;
  assert.deepEqual(s.tradeoffs, ["share"]);
  assert.deepEqual(s.people.filter((p) => p.gaveUpSingle).map((p) => p.name).sort(), ["C", "D"]);
});

test("over an even split, the lowest budgets top out at their max and the rest split evenly", () => {
  const people = group(["Pete", 1200], ["Andrew", 1200], ["Mike", 1200], ["Andy", 900], ["Roy", 750]);
  const [dix] = matchGroup([home("28-dix", 4601, 5, 7)], people).scenarios;
  const by = Object.fromEntries(dix.people.map((p) => [p.name, p]));
  assert.equal(by.Roy.share, 750);
  assert.equal(by.Andy.share, 900);
  assert.ok(by.Roy.atMax && by.Andy.atMax);
  for (const name of ["Pete", "Andrew", "Mike"]) assert.ok([983, 984].includes(by[name].share), `${name} pays about $984`);
  assert.equal(dix.people.reduce((sum, p) => sum + p.share, 0), 4601);
});

test("a little over budget (up to 10%) is a stretch; more than that isn't offered", () => {
  const people = group(["A", 1000], ["B", 1000]);
  const [s] = matchGroup([home("stretch", 2100, 2, 2)], people).scenarios;
  assert.deepEqual(s.tradeoffs, ["over"]);
  assert.deepEqual(s.people.map((p) => p.over), [50, 50]);
  assert.equal(matchGroup([home("too-much", 2300, 2, 2)], people).scenarios.length, 0);
});

test("a home that's too much for the group can work with another roommate, who pays their share", () => {
  const [s] = matchGroup([home("three", 2400, 3, 3)], group(["A", 800], ["B", 800])).scenarios;
  assert.deepEqual(s.tradeoffs, ["add"]);
  const added = s.people.filter((p) => p.added);
  assert.equal(added.length, 1);
  assert.equal(added[0].share, 800);
});

test("tradeoffs the group won't make are left out, and it says how many homes they'd open up", () => {
  const homes = [home("three", 2400, 3, 3), home("two", 1500, 2, 2)];
  const plan = matchGroup(homes, group(["A", 800], ["B", 800]), { allow: ["share", "over"] });
  assert.deepEqual(plan.scenarios.map((s) => s.rental.id), ["two"]);
  assert.equal(plan.needs.add, 1);
});

test("a spare bedroom shows what one more roommate would save everyone", () => {
  const [s] = matchGroup([home("three", 3000, 3, 3)], group(["A", 1500], ["B", 1500])).scenarios;
  assert.deepEqual(s.tradeoffs, []);
  assert.equal(s.spareRooms, 1);
  assert.equal(s.saveWithOneMore, 500);
});

test("homes that can't legally hold the group aren't offered", () => {
  assert.equal(matchGroup([home("small", 2000, 2, 3)], group(["A", 900], ["B", 900], ["C", 900], ["D", 900])).scenarios.length, 0);
});

test("people without a budget don't count, and unnamed people get a placeholder", () => {
  const plan = matchGroup([home("h", 1000, 2, 2)], [
    { name: "", budget: 600, room: "single" },
    { name: "Sam", budget: null, room: "single" },
    { name: "Ty", budget: 600, room: "share" },
  ]);
  assert.deepEqual(plan.people.map((p) => p.name), ["Person 1", "Ty"]);
  assert.equal(plan.total, 1200);
});

// ── edge cases ──────────────────────────────────────────────────────────────

const homeWith = (id: string, rent: number, beds: number, legalOccupancy: number, occupancyListed = true) =>
  ({ id, rent, beds, legalOccupancy, occupancyListed, photos: [] }) as unknown as Rental;

test("someone alone: a studio or a one-bedroom works as asked; a bigger place shows what a roommate would save", () => {
  const plan = matchGroup([home("studio", 1200, 0, 1), home("one", 1400, 1, 2), home("two", 1500, 2, 2)], group(["Sol", 1500]));
  const by = Object.fromEntries(plan.scenarios.map((s) => [s.rental.id, s]));
  assert.deepEqual(by.studio.tradeoffs, []);
  assert.deepEqual(by.one.tradeoffs, []);
  assert.deepEqual(by.two.tradeoffs, []);
  assert.equal(by.two.spareRooms, 1);
  assert.equal(by.two.saveWithOneMore, 750, "a roommate would halve it");
});

test("two people with the same name are still paired into the right rooms", () => {
  const [s] = matchGroup([home("three", 3300, 3, 5)], group(["Mike", 1100], ["Mike", 900, "share"], ["Ana", 1100], ["Bo", 900, "share"])).scenarios;
  const shared = s.people.map((p, i) => ({ ...p, i })).filter((p) => p.room === "shared");
  assert.equal(shared.length, 2);
  for (const p of shared) assert.equal(s.people[p.partner!].partner, p.i, "partners point at each other");
  assert.deepEqual(shared.map((p) => p.budget), [900, 900], "the two who'll share are the ones who said so");
});

test("a roommate the group would add never pays more than anyone in the group could", () => {
  // Two people at $500 can't take a $6,375 five-bedroom by "finding" roommates to pay $2,687 each.
  assert.equal(matchGroup([home("ray", 6375, 5, 5)], group(["A", 500], ["B", 500])).scenarios.length, 0);
  // At $1,600 each, two more people at that rate make it work.
  const [s] = matchGroup([home("ray", 6375, 5, 5)], group(["A", 1600], ["B", 1600])).scenarios;
  assert.deepEqual(s.tradeoffs, ["add"]);
  for (const p of s.people.filter((x) => x.added)) assert.ok(p.share <= 1600, `a new roommate pays ${p.share}`);
});

test("when the group is short, the shortfall never lands on a roommate it hasn't found yet", () => {
  // Three at $1,000 plus a new roommate capped at $1,000 is $4,000 against $4,200: the group stretches, not the stranger.
  const [s] = matchGroup([home("four", 4200, 4, 4)], group(["A", 1000], ["B", 1000], ["C", 1000])).scenarios;
  assert.deepEqual(s.tradeoffs, ["add", "over"]);
  const added = s.people.find((p) => p.added)!;
  assert.equal(added.share, 1000);
  assert.deepEqual(s.people.filter((p) => !p.added).map((p) => p.over), [67, 67, 66]);
});

test("budgets that add up to exactly the rent: everyone pays their max, nobody's over", () => {
  const [s] = matchGroup([home("two", 1900, 2, 2)], group(["A", 1000], ["B", 900])).scenarios;
  assert.deepEqual(s.tradeoffs, []);
  assert.deepEqual(shares(s), { A: 1000, B: 900 });
  assert.ok(s.people.every((p) => p.atMax));
});

test("exactly 10% over is a stretch; a dollar more isn't offered", () => {
  const two = group(["A", 1000], ["B", 1000]);
  assert.deepEqual(matchGroup([home("ten", 2200, 2, 2)], two).scenarios[0].tradeoffs, ["over"]);
  assert.equal(matchGroup([home("ten-plus", 2202, 2, 2)], two).scenarios.length, 0);
});

test("rent that doesn't divide evenly still adds up to the dollar", () => {
  const [s] = matchGroup([home("three", 1000, 3, 3)], group(["A", 900], ["B", 900], ["C", 900])).scenarios;
  assert.deepEqual(Object.values(shares(s)).sort(), [333, 333, 334]);
});

test("everyone happy to share, with a bedroom each available: everyone gets their own", () => {
  const [s] = matchGroup([home("four", 2600, 4, 6)], group(["A", 900, "share"], ["B", 900, "share"], ["C", 900, "share"])).scenarios;
  assert.deepEqual(s.tradeoffs, []);
  assert.ok(s.people.filter((p) => !p.added).every((p) => p.room === "single"));
});

test("two happy to share can take a studio together", () => {
  const [s] = matchGroup([home("studio", 1600, 0, 2)], group(["A", 900, "share"], ["B", 900, "share"])).scenarios;
  assert.deepEqual(s.tradeoffs, []);
  assert.ok(s.people.every((p) => p.room === "shared"));
});

test("where legal occupancy isn't listed (one per bedroom), nobody doubles", () => {
  const plan = matchGroup([homeWith("unlisted", 2000, 2, 2, false)], group(["A", 900, "share"], ["B", 900, "share"], ["C", 900, "share"]));
  assert.equal(plan.scenarios.length, 0);
});

test("no triples: three people never go in one bedroom, even where it's legal", () => {
  assert.equal(matchGroup([home("one-for-three", 1800, 1, 3)], group(["A", 900, "share"], ["B", 900, "share"], ["C", 900, "share"])).scenarios.length, 0);
});

test("a group bigger than every home gets nothing back, and how big the biggest is", () => {
  const nine = group(...Array.from({ length: 9 }, (_, i) => [`P${i}`, 1000] as [string, number]));
  const plan = matchGroup([home("seven", 5000, 5, 7), home("six", 4000, 4, 6)], nine);
  assert.equal(plan.scenarios.length, 0);
  assert.equal(plan.largest, 7);
});

test("with every tradeoff off, only exact fits are left", () => {
  const people = group(["A", 1000], ["B", 1000], ["C", 900, "share"], ["D", 900, "share"]);
  const homes = [home("exact", 3400, 3, 4), home("needs-share", 3000, 2, 4), home("needs-add", 4400, 4, 5), home("needs-over", 3900, 4, 4)];
  const plan = matchGroup(homes, people, { allow: [] });
  assert.deepEqual(plan.scenarios.map((s) => s.rental.id), ["exact"]);
  assert.ok(plan.needs.share >= 1 && plan.needs.over >= 1);
});

test("the order people are entered in doesn't change what they pay", () => {
  const people = group(["Tom", 1080], ["Roy", 800, "share"], ["Mike", 1100], ["Andy", 900, "share"], ["Jack", 1050]);
  const homes = [home("a", 3897, 4, 5), home("b", 3581, 3, 6), home("c", 4975, 4, 5)];
  const forward = matchGroup(homes, people).scenarios.map((s) => [s.rental.id, s.tradeoffs, shares(s)]);
  const backward = matchGroup(homes, [...people].reverse()).scenarios.map((s) => [s.rental.id, s.tradeoffs, shares(s)]);
  assert.deepEqual(backward, forward);
});

test("people who said they'd share, share with each other — a new roommate takes the room that's left", () => {
  // A couple at $900 each in a two-bedroom that fits three: they share, and the roommate they'd find gets the single.
  const [s] = matchGroup([home("two-fits-three", 2228, 2, 3)], group(["Sam", 900, "share"], ["Alex", 900, "share"])).scenarios;
  assert.deepEqual(s.tradeoffs, ["add"]);
  const sam = s.people.find((p) => p.name === "Sam")!;
  assert.equal(sam.with, "Alex");
  assert.equal(s.people.find((p) => p.added)!.room, "single");
});

// ── two homes for big groups ────────────────────────────────────────────────

const unit = (id: string, address: string, unitName: string | null, rent: number, beds: number, legalOccupancy: number, lat = 40.5, lng = -74.45) =>
  ({ id, address, unit: unitName, rent, beds, legalOccupancy, occupancyListed: true, lat, lng, photos: [] }) as unknown as Rental;

const crowd = (n: number, budget: number, room: RoomPref = "single") => group(...Array.from({ length: n }, (_, i) => [`P${i + 1}`, budget, room] as [string, number, RoomPref]));

test("a group too big for any one home splits between two units in the same building", () => {
  const homes = [unit("a1", "200 Hamilton St", "Apt 1", 3600, 4, 6), unit("a2", "200 Hamilton St", "Apt 2", 3600, 4, 6)];
  const plan = matchGroup(homes, crowd(8, 1000));
  assert.equal(plan.scenarios.length, 0);
  const [s] = plan.splits;
  assert.ok(s.sameBuilding);
  assert.equal(s.walk, 0);
  assert.deepEqual(s.tradeoffs, []);
  assert.deepEqual(s.homes.map((h) => h.people.length), [4, 4]);
  assert.ok(s.homes.every((h) => h.people.every((p) => p.share === 900 && p.room === "single")));
});

test("two homes more than a 10-minute walk apart aren't offered together", () => {
  const homes = [unit("near", "1 Near St", null, 3600, 4, 4), unit("far", "9 Far St", null, 3600, 4, 4, 40.53, -74.45)];
  assert.equal(matchGroup(homes, crowd(8, 1000)).splits.length, 0);
});

test("groups under six don't get two-home options", () => {
  const homes = [unit("a1", "200 Hamilton St", "Apt 1", 2000, 3, 3), unit("a2", "200 Hamilton St", "Apt 2", 2000, 3, 3)];
  assert.equal(matchGroup(homes, crowd(5, 1000)).splits.length, 0);
});

test("in a split, the pricier home goes to the bigger budgets", () => {
  const homes = [unit("big", "5 Elm St", "Apt 1", 3600, 3, 3), unit("small", "5 Elm St", "Apt 2", 2250, 3, 3)];
  const people = group(["Hi1", 1300], ["Lo1", 800], ["Hi2", 1300], ["Lo2", 800], ["Hi3", 1300], ["Lo3", 800]);
  const [s] = matchGroup(homes, people).splits;
  assert.deepEqual(s.tradeoffs, []);
  const pricier = s.homes.find((h) => h.rental.id === "big")!;
  assert.deepEqual(pricier.people.map((p) => p.name), ["Hi1", "Hi2", "Hi3"]);
});

test("identical units in one building show once, with how many others work the same", () => {
  const ray = ["A", "B", "C", "D"].map((u) => unit(`ray-${u}`, "47 Ray St", `Unit ${u}`, 6375, 5, 5));
  const splits = matchGroup(ray, crowd(10, 1300)).splits;
  assert.equal(splits.length, 1);
  assert.equal(splits[0].alike, 5);
});

test("a split never adds strangers, and staying in one building beats a short walk when it asks the same", () => {
  const homes = [
    unit("s1", "10 Same St", "Apt 1", 3600, 4, 4),
    unit("s2", "10 Same St", "Apt 2", 3600, 4, 4),
    unit("n1", "12 Next St", null, 3600, 4, 4, 40.5015, -74.45),
  ];
  const splits = matchGroup(homes, crowd(8, 1000)).splits;
  assert.ok(splits.every((s) => s.homes.every((h) => h.people.every((p) => !p.added))));
  assert.ok(splits[0].sameBuilding);
});
