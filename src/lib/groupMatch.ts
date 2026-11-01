import type { Rental } from "./rentals";

/** One person in the group and the most they can pay per month. */
export interface Member {
  name: string;
  budget: number | null;
}

export interface GroupHome {
  rental: Rental;
  /** Rent split evenly across the group. */
  even: number;
  /** Who an even split would put over their budget. */
  overEven: string[];
  /**
   * Everyone pays the same share, except anyone whose budget is below it, who pays their max; the
   * rest cover the difference evenly. Within the combined budget, nobody pays more than their max.
   */
  shares: { name: string; share: number; atMax: boolean }[];
  /** Combined budget minus rent; negative is over. */
  leftover: number;
  /** A bedroom for each person. */
  ownRooms: boolean;
}

export interface GroupResult {
  people: { name: string; budget: number }[];
  total: number;
  /** The most an even split can be without putting anyone over. */
  evenMax: number;
  /** Fit everyone's budget: an even split works for the first ones; the rest need the capped split. */
  matches: GroupHome[];
  /** Just over the combined budget (within 10%), closest first. */
  close: GroupHome[];
}

/**
 * An even split, capped at each budget: the lowest budgets top out at their max one at a time, and
 * whoever's left splits the remaining rent evenly — in whole dollars that add back up to the rent.
 * (Same room, same price, unless someone truly can't pay it.)
 */
function evenCapped(rent: number, people: { name: string; budget: number }[]) {
  const byBudget = people.map((p, i) => ({ ...p, i })).sort((a, b) => a.budget - b.budget);
  const shares = people.map((p) => ({ name: p.name, share: 0, atMax: false }));
  let left = rent;
  let k = 0;
  for (; k < byBudget.length; k++) {
    const level = left / (byBudget.length - k);
    if (byBudget[k].budget >= level) break;
    shares[byBudget[k].i] = { name: byBudget[k].name, share: byBudget[k].budget, atMax: true };
    left -= byBudget[k].budget;
  }
  const rest = byBudget.slice(k);
  if (!rest.length) return shares;
  const each = Math.floor(left / rest.length);
  let extra = left - each * rest.length;
  // Any leftover dollars go to the biggest budgets.
  for (const p of [...rest].reverse()) {
    shares[p.i] = { name: p.name, share: each + (extra > 0 ? 1 : 0), atMax: false };
    extra--;
  }
  return shares;
}

/**
 * The homes that fit a group: big enough for everyone (legally, or with a bedroom each when
 * `ownRooms` is asked for) and within what they can pay together.
 */
export function matchGroup(rentals: Rental[], members: Member[], { ownRooms = false } = {}): GroupResult {
  const people = members
    .map((m, i) => ({ name: m.name.trim() || `Person ${i + 1}`, budget: m.budget ?? 0 }))
    .filter((p) => p.budget > 0);
  const n = people.length;
  const total = people.reduce((sum, p) => sum + p.budget, 0);
  const evenMax = n ? Math.min(...people.map((p) => p.budget)) : 0;
  if (!n) return { people, total, evenMax, matches: [], close: [] };

  const homes = rentals
    .filter((r) => r.legalOccupancy >= n && (!ownRooms || r.beds >= n))
    .map((r): GroupHome => {
      const even = Math.round(r.rent / n);
      return {
        rental: r,
        even,
        overEven: people.filter((p) => even > p.budget).map((p) => p.name),
        shares: evenCapped(r.rent, people),
        leftover: total - r.rent,
        ownRooms: r.beds >= n,
      };
    });

  const matches = homes
    .filter((h) => h.leftover >= 0)
    // Homes an even split works for come first — the simplest deal for a group — then cheapest per person.
    .sort((a, b) => Number(a.overEven.length > 0) - Number(b.overEven.length > 0) || a.even - b.even);
  const close = homes
    .filter((h) => h.leftover < 0 && -h.leftover <= total * 0.1)
    .sort((a, b) => b.leftover - a.leftover);
  return { people, total, evenMax, matches, close };
}
