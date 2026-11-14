import type { Rental } from "./rentals";

/**
 * Group match works the way a leasing agent does the math. Everyone says the most they can pay and
 * whether they need their own bedroom. For each home, it lays the group out in its bedrooms, splits
 * the rent, and — when the home doesn't work exactly as asked — says what would have to give:
 * someone who wanted a single shares, someone stretches their budget a little, or the group adds a
 * roommate or two. The point is every way the group can make housing work, not just exact fits.
 */

export type RoomPref = "single" | "share";

/** One person in the group: the most they can pay per month, and whether they need their own room. */
export interface Member {
  name: string;
  budget: number | null;
  room: RoomPref;
}

/** How much less someone sharing a bedroom pays than someone with their own, as a weight on their share. */
export type ShareRate = "same" | "less" | "half";
export const SHARE_RATES: { id: ShareRate; label: string; weight: number }[] = [
  { id: "same", label: "Same", weight: 1 },
  { id: "less", label: "20% less", weight: 0.8 },
  { id: "half", label: "Half", weight: 0.5 },
];
export const DEFAULT_SHARE_RATE: ShareRate = "less";

/** What a home can ask of the group: someone who wanted a single shares, someone goes over, or more roommates. */
export type Tradeoff = "share" | "over" | "add";
export const TRADEOFFS: Tradeoff[] = ["share", "add", "over"];

/** Someone can go this far over their own budget (a share of it) in a "stretch" scenario. */
export const OVER_LIMIT = 0.1;
/** The most roommates a scenario adds. */
export const MAX_ADDED = 2;

export interface Placement {
  name: string;
  /** Null for a roommate the group would still need to find. */
  budget: number | null;
  room: "single" | "shared";
  /** Who they'd share a bedroom with, by name and by their place in `people`. */
  with: string | null;
  partner: number | null;
  share: number;
  /** How far over their budget this share is; 0 within it. */
  over: number;
  /** Paying their whole budget so everyone else stays within theirs. */
  atMax: boolean;
  /** Wanted a single, but shares in this home. */
  gaveUpSingle: boolean;
  /** A roommate the group would add. */
  added: boolean;
}

export interface Scenario {
  rental: Rental;
  people: Placement[];
  tradeoffs: Tradeoff[];
  /** Bedrooms nobody's in. */
  spareRooms: number;
  /** How far this is from what the group asked for; 0 is exactly as asked. */
  cost: number;
  /** With one more roommate (and nothing else given up), what each of the group would save per month. */
  saveWithOneMore: number | null;
}

export interface GroupPlan {
  people: { name: string; budget: number; room: RoomPref }[];
  total: number;
  /** The best way each home works under the tradeoffs allowed; closest to what was asked first. */
  scenarios: Scenario[];
  /** Per tradeoff: homes shown that need it (when allowed), or the homes allowing it would add (when not). */
  needs: Record<Tradeoff, number>;
  /** The most people any home legally fits. */
  largest: number;
}

type Person = { name: string; budget: number; room: RoomPref; added: boolean; weight: number };

/** A roommate the group would still need to find pays their fair share, but never more than anyone in the group could. */
const addedBudget = (group: Person[]) => Math.max(...group.map((p) => p.budget));

/**
 * Splits the rent by weight (1 for a single, less for a shared bedroom), capped at budgets: anyone
 * whose fair share is over their max pays their max and the rest cover the difference. If the budgets
 * together fall short, everyone pays at least their max, and the shortfall falls on whoever's paying
 * least next to their fair share — never on a roommate the group hasn't found yet, who pays their cap.
 */
function split(rent: number, people: Person[]): number[] {
  const total = people.reduce((sum, p) => sum + p.budget, 0);
  const short = total < rent;
  const fixed = new Set<number>(short ? people.flatMap((p, i) => (p.added ? [i] : [])) : []);
  let left = rent - [...fixed].reduce((sum, i) => sum + people[i].budget, 0);
  let weight = people.reduce((sum, p, i) => sum + (fixed.has(i) ? 0 : p.weight), 0);
  // Short: the highest budgets (for their weight) are fixed at their max first; otherwise the lowest are.
  const order = people
    .map((p, i) => i)
    .filter((i) => !fixed.has(i))
    .sort((a, b) => (people[a].budget / people[a].weight - people[b].budget / people[b].weight) * (short ? -1 : 1));
  for (const i of order) {
    const level = (left / weight) * people[i].weight;
    if (short ? people[i].budget <= level : people[i].budget >= level) break;
    fixed.add(i);
    left -= people[i].budget;
    weight -= people[i].weight;
  }
  const raw = people.map((p, i) => (fixed.has(i) ? p.budget : (left / weight) * p.weight));
  // Whole dollars that add back up to the rent: round down, then hand out the leftover dollars.
  const shares = raw.map(Math.floor);
  let extra = rent - shares.reduce((a, b) => a + b, 0);
  const byFraction = raw.map((v, i) => i).filter((i) => !fixed.has(i)).sort((a, b) => raw[b] - Math.floor(raw[b]) - (raw[a] - Math.floor(raw[a])));
  for (const i of byFraction) {
    if (extra <= 0) break;
    shares[i]++;
    extra--;
  }
  return shares;
}

/** The group, plus `extra` roommates to find, laid out in a home's bedrooms; null if it can't hold them. */
function arrange(r: Rental, group: Person[], extra: number, shareWeight: number): Scenario | null {
  const n = group.length + extra;
  const rooms = Math.max(1, r.beds); // a studio is one room
  if (n > r.legalOccupancy) return null;
  const doubles = Math.max(0, n - rooms);
  if (doubles > rooms) return null;

  const added: Person[] = Array.from({ length: extra }, (_, i) => ({
    name: extra > 1 ? `Roommate ${i + 1}` : "New roommate",
    budget: addedBudget(group),
    room: "share",
    added: true,
    weight: 1,
  }));
  // Who takes the shared beds: people in the group happy to share (with each other, not a stranger), then
  // new roommates, then — only if there's no other way — people who wanted singles. Lowest budgets first
  // each time, since a shared bed costs less.
  const byBudget = (a: Person, b: Person) => a.budget - b.budget;
  const queue = [...group.filter((p) => p.room === "share").sort(byBudget), ...added, ...group.filter((p) => p.room === "single").sort(byBudget)];
  const sharing = queue.slice(0, doubles * 2);
  const partner = new Map<Person, Person>();
  for (let i = 0; i < sharing.length; i += 2) {
    partner.set(sharing[i], sharing[i + 1]);
    partner.set(sharing[i + 1], sharing[i]);
  }

  const everyone = [...group, ...added].map((p) => ({ ...p, weight: partner.has(p) ? shareWeight : 1 }));
  const people = [...group, ...added];
  const shares = split(r.rent, everyone);
  const placements: Placement[] = people.map((p, i) => {
    const share = shares[i];
    const budget = p.added ? null : p.budget;
    return {
      name: p.name,
      budget,
      room: partner.has(p) ? "shared" : "single",
      with: partner.get(p)?.name ?? null,
      partner: partner.has(p) ? people.indexOf(partner.get(p)!) : null,
      share,
      over: budget === null ? 0 : Math.max(0, share - budget),
      atMax: budget !== null && share === budget,
      gaveUpSingle: p.room === "single" && partner.has(p),
      added: p.added,
    };
  });

  if (placements.some((p) => p.budget !== null && p.over > p.budget * OVER_LIMIT)) return null;
  const gaveUp = placements.filter((p) => p.gaveUpSingle).length;
  const over = placements.reduce((sum, p) => sum + p.over, 0);
  const tradeoffs: Tradeoff[] = [...(gaveUp ? ["share" as const] : []), ...(extra ? ["add" as const] : []), ...(over ? ["over" as const] : [])];
  return {
    rental: r,
    people: placements,
    tradeoffs,
    spareRooms: Math.max(0, rooms - n),
    // Giving up a single weighs most, then finding a roommate; going over counts by how much.
    cost: gaveUp * 3 + extra * 2 + over / 50,
    saveWithOneMore: null,
  };
}

const average = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The way a home works for the group that gives up the least, using only the tradeoffs allowed. */
function best(r: Rental, group: Person[], shareWeight: number, allow: Set<Tradeoff>): Scenario | null {
  let pick: Scenario | null = null;
  for (let extra = 0; extra <= (allow.has("add") ? MAX_ADDED : 0); extra++) {
    const s = arrange(r, group, extra, shareWeight);
    if (s && s.tradeoffs.every((t) => allow.has(t)) && (!pick || s.cost < pick.cost)) pick = s;
  }
  if (!pick) return null;

  // A spare bed is a chance to save: with one more roommate, and nothing else given up, what would each pay?
  const extra = pick.people.filter((p) => p.added).length;
  const more = allow.has("add") && extra < MAX_ADDED ? arrange(r, group, extra + 1, shareWeight) : null;
  if (more && !more.tradeoffs.includes("over") && more.people.filter((p) => p.gaveUpSingle).length <= pick.people.filter((p) => p.gaveUpSingle).length) {
    const mine = (s: Scenario) => s.people.filter((p) => !p.added).map((p) => p.share);
    const save = Math.round(average(mine(pick)) - average(mine(more)));
    if (save >= 25) pick.saveWithOneMore = save;
  }
  return pick;
}

function plan(rentals: Rental[], group: Person[], shareWeight: number, allow: Set<Tradeoff>) {
  return rentals.flatMap((r) => best(r, group, shareWeight, allow) ?? []);
}

/**
 * Every home the group could make work, each laid out with who's in which room and what they'd pay,
 * closest to what the group asked for first. `allow` is the tradeoffs the group is open to.
 */
export function matchGroup(
  rentals: Rental[],
  members: Member[],
  { shareRate = DEFAULT_SHARE_RATE, allow = TRADEOFFS }: { shareRate?: ShareRate; allow?: Tradeoff[] } = {},
): GroupPlan {
  const people = members
    .map((m, i) => ({ name: m.name.trim() || `Person ${i + 1}`, budget: m.budget ?? 0, room: m.room }))
    .filter((p) => p.budget > 0);
  const total = people.reduce((sum, p) => sum + p.budget, 0);
  const largest = rentals.reduce((max, r) => Math.max(max, r.legalOccupancy), 0);
  const needs: Record<Tradeoff, number> = { share: 0, over: 0, add: 0 };
  if (!people.length) return { people, total, scenarios: [], needs, largest };

  const group: Person[] = people.map((p) => ({ ...p, added: false, weight: 1 }));
  const weight = SHARE_RATES.find((s) => s.id === shareRate)!.weight;
  const allowed = new Set(allow);
  const scenarios = plan(rentals, group, weight, allowed).sort(
    (a, b) => a.cost - b.cost || a.rental.rent / a.people.length - b.rental.rent / b.people.length,
  );
  for (const t of TRADEOFFS) {
    needs[t] = allowed.has(t)
      ? scenarios.filter((s) => s.tradeoffs.includes(t)).length
      : plan(rentals, group, weight, new Set([...allowed, t])).length - scenarios.length;
  }
  return { people, total, scenarios, needs, largest };
}
