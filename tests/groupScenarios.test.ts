import { test } from "node:test";
import assert from "node:assert/strict";
import snapshot from "../src/data/rentals.json";
import {
  MAX_ADDED,
  OVER_LIMIT,
  SHARE_RATES,
  SPLIT_FROM,
  SPLIT_WALK_MAX,
  TRADEOFFS,
  matchGroup,
  type GroupPlan,
  type Member,
  type RoomPref,
  type ShareRate,
  type Tradeoff,
} from "../src/lib/groupMatch";
import { walkTo, type Rental } from "../src/lib/rentals";

// Group match against the real New Brunswick listings (the saved snapshot) and a few awkward homes,
// for realistic Rutgers groups and thousands of random ones. Every scenario it offers must hold up:
// the shares add to the rent, nobody's over unless the scenario says so (and never past 10%), rooms
// fill the way the rules say, and the group gives up no more than it has to.

const listings = (snapshot as unknown as { rentals: Rental[] }).rentals;
const awkward = [
  { id: "studio", rent: 1250, beds: 0, legalOccupancy: 2 },
  { id: "unlisted-3bd", rent: 2700, beds: 3, legalOccupancy: 3, occupancyListed: false },
  { id: "one-fits-three", rent: 1900, beds: 1, legalOccupancy: 3 },
  { id: "big-cheap", rent: 3000, beds: 6, legalOccupancy: 8 },
].map((h) => ({ occupancyListed: true, photos: [], ...h }) as unknown as Rental);
const homes = [...listings, ...awkward];

type Options = { shareRate?: ShareRate; allow?: Tradeoff[] };
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const weightOf = (rate: ShareRate = "less") => SHARE_RATES.find((s) => s.id === rate)!.weight;

/** Every rule a plan has to keep. `label` says which group broke it. `whole` is false for one home of a split. */
function check(plan: GroupPlan, members: Member[], opts: Options, label: string, whole = true) {
  const allow = new Set(opts.allow ?? TRADEOFFS);
  const w = weightOf(opts.shareRate);
  const seen = new Set<string>();
  let lastCost = -Infinity;
  const cap = Math.max(...plan.people.map((p) => p.budget));

  for (const s of plan.scenarios) {
    const r = s.rental;
    const at = `${label} @ ${r.id}`;
    const people = s.people;
    const mine = people.filter((p) => !p.added);
    const added = people.filter((p) => p.added);
    const n = people.length;
    const rooms = Math.max(1, r.beds);
    const doubles = Math.max(0, n - rooms);

    assert.ok(!seen.has(r.id), `${at}: home listed twice`);
    seen.add(r.id);
    assert.ok(s.cost >= lastCost, `${at}: out of order`);
    lastCost = s.cost;

    // Money
    assert.equal(sum(people.map((p) => p.share)), r.rent, `${at}: shares don't add up to the rent`);
    assert.ok(people.every((p) => Number.isInteger(p.share) && p.share > 0), `${at}: a share isn't a positive whole dollar`);
    assert.deepEqual(mine.map((p) => [p.name, p.budget]), plan.people.map((p) => [p.name, p.budget]), `${at}: the group changed`);
    if (whole) assert.deepEqual(mine.map((p) => p.member), plan.people.map((_, i) => i), `${at}: positions in the group`);
    assert.ok(added.every((p) => p.member === null), `${at}: a new roommate has a place in the group`);

    // Rooms
    assert.ok(n <= r.legalOccupancy, `${at}: over legal occupancy`);
    assert.ok(doubles <= rooms, `${at}: someone's in a triple`);
    assert.equal(people.filter((p) => p.room === "shared").length, doubles * 2, `${at}: wrong number in shared rooms`);
    assert.equal(s.spareRooms, Math.max(0, rooms - n), `${at}: spare rooms`);
    people.forEach((p, i) => {
      if (p.room === "shared") {
        assert.ok(p.partner !== null && p.partner !== i, `${at}: ${p.name} shares with nobody`);
        assert.equal(people[p.partner!].partner, i, `${at}: partners don't point at each other`);
        assert.equal(people[p.partner!].room, "shared", `${at}: partner isn't in a shared room`);
      } else assert.equal(p.partner, null, `${at}: ${p.name} has a single and a roommate`);
    });

    // Giving up a single: only as many as the bedrooms force, and the lowest budgets
    const sharers = mine.filter((_, i) => plan.people[i].room === "share").length;
    const gaveUp = mine.filter((p) => p.gaveUpSingle);
    assert.equal(gaveUp.length, Math.max(0, doubles * 2 - added.length - sharers), `${at}: more people gave up singles than needed`);
    assert.equal(s.tradeoffs.includes("share"), gaveUp.length > 0, `${at}: share tradeoff`);
    mine.forEach((p, i) => assert.equal(p.gaveUpSingle, plan.people[i].room === "single" && p.room === "shared", `${at}: gaveUpSingle`));
    if (gaveUp.length) {
      assert.ok(mine.every((p, i) => plan.people[i].room !== "share" || p.room === "shared"), `${at}: someone who'd share kept a single while someone who wanted one shares`);
      const kept = mine.filter((p, i) => plan.people[i].room === "single" && p.room === "single");
      for (const g of gaveUp) for (const k of kept) assert.ok(g.budget! <= k.budget!, `${at}: ${g.name} shares though ${k.name} has less to spend`);
    }
    // Among people happy to share, the lower budgets take the shared beds.
    const shareFolks = mine.filter((_, i) => plan.people[i].room === "share");
    for (const a of shareFolks.filter((p) => p.room === "shared"))
      for (const b of shareFolks.filter((p) => p.room === "single")) assert.ok(a.budget! <= b.budget!, `${at}: sharer with more money took the single`);

    // Roommates to find
    assert.ok(added.length <= MAX_ADDED, `${at}: too many roommates added`);
    assert.equal(s.tradeoffs.includes("add"), added.length > 0, `${at}: add tradeoff`);
    for (const p of added) assert.ok(p.share <= cap, `${at}: a new roommate pays ${p.share}, more than anyone in the group could`);

    // Going over
    for (const p of mine) {
      assert.equal(p.over, Math.max(0, p.share - p.budget!), `${at}: over for ${p.name}`);
      assert.ok(p.over <= p.budget! * OVER_LIMIT, `${at}: ${p.name} is ${p.over} over, past ${OVER_LIMIT * 100}%`);
    }
    const over = sum(mine.map((p) => p.over));
    assert.equal(s.tradeoffs.includes("over"), over > 0, `${at}: over tradeoff`);
    const canPay = sum(plan.people.map((p) => p.budget)) + added.length * cap;
    if (over) assert.ok(mine.every((p) => p.share >= p.budget!) && canPay < r.rent, `${at}: someone's over while someone else has room`);
    else assert.ok(canPay >= r.rent, `${at}: nobody's over but the money doesn't cover the rent`);

    // Fairness: everyone paying neither their max nor over pays the same per unit of room (give or take rounding),
    // and anyone at their max would otherwise have paid more.
    const unit = (p: (typeof people)[number]) => p.share / (p.room === "shared" ? w : 1);
    const free = people.filter((p) => !p.atMax && !p.over && !(p.added && p.share === cap));
    if (free.length > 1) {
      const levels = free.map(unit);
      assert.ok(Math.max(...levels) - Math.min(...levels) <= 2.5, `${at}: uneven split among people with room in their budgets (${levels.map(Math.round)})`);
    }
    if (!over && free.length) {
      const level = Math.min(...free.map(unit));
      for (const p of people.filter((x) => x.atMax)) assert.ok(unit(p) <= level + 2.5, `${at}: ${p.name} pays their max though it's above everyone else's share`);
    }

    // What the group allowed, and what it costs
    assert.ok(s.tradeoffs.every((t) => allow.has(t)), `${at}: used a tradeoff the group turned off`);
    const stretched = sum(mine.map((p) => p.over / (p.budget! * OVER_LIMIT)));
    assert.ok(Math.abs(s.cost - (gaveUp.length * 3 + added.length * 2 + stretched)) < 1e-9, `${at}: cost`);
    if (s.saveWithOneMore !== null) assert.ok(allow.has("add") && s.saveWithOneMore >= 25, `${at}: one-more-roommate hint`);
  }

  if (!whole) return;

  // Two homes: only for big groups; everyone in exactly one of them; each home a sound scenario on its own.
  if (plan.people.length < SPLIT_FROM) assert.equal(plan.splits.length, 0, `${label}: split offered to a small group`);
  let lastRank = -Infinity;
  for (const sp of plan.splits) {
    const [a, b] = sp.homes.map((h) => h.rental);
    const at = `${label} @ ${a.id}+${b.id}`;
    assert.notEqual(a.id, b.id, `${at}: the same home twice`);
    assert.deepEqual(
      sp.homes.flatMap((h) => h.people.map((p) => p.member)).sort((x, y) => x! - y!),
      plan.people.map((_, i) => i),
      `${at}: not everyone has exactly one place`,
    );
    for (const h of sp.homes) {
      assert.ok(h.people.length >= 2, `${at}: someone's alone in a split`);
      assert.ok(h.people.every((p) => !p.added), `${at}: a split added a stranger`);
      // Each home on its own keeps the single-home rules.
      check({ ...plan, people: h.people.map((p) => plan.people[p.member!]), scenarios: [h], splits: [] }, members, opts, `${at} (${h.rental.id})`, false);
    }
    assert.deepEqual(sp.tradeoffs, TRADEOFFS.filter((t) => sp.homes.some((h) => h.tradeoffs.includes(t))), `${at}: tradeoffs`);
    assert.ok(!sp.tradeoffs.includes("add") && sp.tradeoffs.every((t) => allow.has(t)), `${at}: tradeoff not allowed`);
    assert.equal(sp.sameBuilding, a.address === b.address, `${at}: same building`);
    assert.equal(sp.walk, sp.sameBuilding ? 0 : walkTo(a, { lat: b.lat!, lng: b.lng! })!.minutes, `${at}: walk`);
    assert.ok(sp.walk <= SPLIT_WALK_MAX, `${at}: too far apart`);
    assert.ok(Math.abs(sp.cost - sp.homes[0].cost - sp.homes[1].cost) < 1e-9, `${at}: cost`);
    const rank = sp.cost + sp.walk / 5;
    assert.ok(rank >= lastRank - 1e-9, `${at}: out of order`);
    lastRank = rank;
  }

  // Exact fits, independently: legal, enough people happy to share for the shared beds, and enough money.
  const n = plan.people.length;
  const sharers = plan.people.filter((p) => p.room === "share").length;
  for (const r of homes) {
    const rooms = Math.max(1, r.beds);
    const doubles = Math.max(0, n - rooms);
    const exact = n > 0 && n <= r.legalOccupancy && doubles <= rooms && doubles * 2 <= sharers && sum(plan.people.map((p) => p.budget)) >= r.rent;
    const s = plan.scenarios.find((x) => x.rental.id === r.id);
    assert.equal(Boolean(s && !s.tradeoffs.length), exact, `${label} @ ${r.id}: exact fit is ${exact}`);
  }
}

/** Checks a group with every combination of the tradeoffs allowed, and that allowing more never loses a home. */
function checkAll(members: Member[], label: string, shareRate?: ShareRate) {
  const subsets = [[], ["share"], ["add"], ["over"], ["share", "add"], ["share", "over"], ["add", "over"], TRADEOFFS] as Tradeoff[][];
  const results = new Map<string, Set<string>>();
  for (const allow of subsets) {
    const plan = matchGroup(homes, members, { shareRate, allow });
    check(plan, members, { shareRate, allow }, `${label} [${allow.join("+") || "none"}${shareRate ? `, ${shareRate}` : ""}]`);
    results.set(allow.join("+"), new Set(plan.scenarios.map((s) => s.rental.id)));
    for (const t of TRADEOFFS) {
      const more = matchGroup(homes, members, { shareRate, allow: [...new Set([...allow, t])] });
      if (!allow.includes(t)) assert.equal(plan.needs[t], more.scenarios.length - plan.scenarios.length, `${label}: needs.${t}`);
      for (const s of plan.scenarios) assert.ok(more.scenarios.some((x) => x.rental.id === s.rental.id), `${label}: allowing ${t} lost ${s.rental.id}`);
    }
  }
  return results;
}

const g = (...people: [string, number, RoomPref?][]): Member[] => people.map(([name, budget, room = "single"]) => ({ name, budget, room }));

// Groups a leasing agent in New Brunswick actually sees.
const RUTGERS_GROUPS: [string, Member[]][] = [
  ["a grad student alone, wants a one-bedroom", g(["Priya", 1600])],
  ["a junior alone on a tight budget, will share", g(["Dev", 750, "share"])],
  ["a couple sharing a room", g(["Sam", 900, "share"], ["Alex", 900, "share"])],
  ["two friends who each want a room", g(["Maya", 1100], ["Zoe", 1050])],
  ["three sophomores, all singles, around $950", g(["Ana", 950], ["Bea", 975], ["Cal", 925])],
  ["four friends all wanting singles at $1,000", g(["A", 1000], ["B", 1000], ["C", 1000], ["D", 1000])],
  ["Roy's group: two will share, three want singles", g(["Roy", 800, "share"], ["Tom", 1080], ["Jack", 1080], ["Mike", 1100], ["Andy", 900, "share"])],
  ["five on a tight budget, all willing to share", g(["E1", 700, "share"], ["E2", 700, "share"], ["E3", 650, "share"], ["E4", 725, "share"], ["E5", 680, "share"])],
  ["six teammates, a wide budget spread", g(["T1", 1400], ["T2", 1200], ["T3", 1000], ["T4", 850, "share"], ["T5", 800, "share"], ["T6", 600, "share"])],
  ["seven for a whole house, mixed", g(["H1", 900], ["H2", 900], ["H3", 850], ["H4", 750, "share"], ["H5", 750, "share"], ["H6", 700, "share"], ["H7", 700, "share"])],
  ["eight, everyone wants a single (more than any home has)", g(...Array.from({ length: 8 }, (_, i) => [`S${i + 1}`, 1000] as [string, number]))],
  ["ten, too big for any one home", g(...Array.from({ length: 10 }, (_, i) => [`X${i + 1}`, 950, "share"] as [string, number, RoomPref]))],
  ["five where one person has far less", g(["Rich1", 1500], ["Rich2", 1500], ["Rich3", 1400], ["Rich4", 1400], ["Tight", 600])],
  ["four, same names twice", g(["Mike", 1000], ["Mike", 950, "share"], ["Chris", 1000], ["Chris", 900, "share"])],
  ["five with budgets that only just cover luxury", g(["L1", 1275], ["L2", 1275], ["L3", 1275], ["L4", 1275], ["L5", 1275])],
];

for (const [label, members] of RUTGERS_GROUPS) {
  test(`Rutgers group: ${label}`, () => {
    for (const rate of ["same", "less", "half"] as ShareRate[]) checkAll(members, label, rate);
    // Same input, same answer.
    assert.deepEqual(matchGroup(homes, members), matchGroup(homes, members));
  });
}

test("Rutgers groups: what a group too big for any home sees", () => {
  const ten = RUTGERS_GROUPS.find(([l]) => l.startsWith("ten"))![1];
  const plan = matchGroup(listings, ten);
  assert.equal(plan.scenarios.length, 0);
  assert.ok(plan.largest < 10);
});

/** A small seeded random generator, so a failure always reproduces. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("2,000 random groups: every scenario keeps every rule", () => {
  const rand = rng(20261114);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
  for (let k = 0; k < 2000; k++) {
    const size = 1 + Math.floor(rand() * 8);
    const members: Member[] = Array.from({ length: size }, (_, i) => ({
      name: rand() < 0.1 ? "Same" : `P${i}`,
      budget: rand() < 0.05 ? null : 500 + 25 * Math.floor(rand() * 45), // $500–$1,600; some left blank
      room: rand() < 0.55 ? "single" : "share",
    }));
    const shareRate = pick(["same", "less", "half"] as const);
    const allow = TRADEOFFS.filter(() => rand() < 0.7);
    const plan = matchGroup(homes, members, { shareRate, allow });
    check(plan, members, { shareRate, allow }, `random #${k} ${JSON.stringify({ members, shareRate, allow })}`);
  }
});
