import type { Rental } from "./rentals";

/**
 * How rent is split per person:
 * - "shared": the unit is filled to its legal occupancy (some people share rooms).
 * - "singles": one person per bedroom, so everyone gets their own room.
 */
export type SplitBasis = "shared" | "singles";

/** Headcount when everyone gets their own bedroom — never above legal occupancy, and a studio still houses one. */
export function singlesHeadcount(r: Rental) {
  return Math.max(1, Math.min(r.beds, r.legalOccupancy));
}

/** Rent per person when everyone has their own bedroom. */
export function singlesPerPerson(r: Rental) {
  return Math.round(r.rent / singlesHeadcount(r));
}

/** True when filling the unit to its (stated) legal limit already gives everyone a single. */
export function isAllSingles(r: Rental) {
  return r.occupancyListed && singlesHeadcount(r) >= r.legalOccupancy;
}

export function headcount(r: Rental, basis: SplitBasis) {
  return basis === "singles" ? singlesHeadcount(r) : r.legalOccupancy;
}

export function perPerson(r: Rental, basis: SplitBasis) {
  return basis === "singles" ? singlesPerPerson(r) : r.perPerson;
}

/**
 * How a search splits rent. Once a group size is set, rent is split between that many people —
 * what each of them actually pays. Without one, it's split by the unit (legal occupancy, or a bedroom each).
 */
export interface Split {
  basis: SplitBasis;
  /** The group's size; for "5 or 6" the smaller number, so the price holds if the sixth never joins. */
  people: number | null;
  /** The larger number of a range ("5 or 6" → 6); null for a set size. */
  upTo: number | null;
}

export const UNIT_SPLIT: Split = { basis: "shared", people: null, upTo: null };

/** Rent per person under a search's split. */
export function splitRent(r: Rental, s: Split, people = s.people) {
  return people ? Math.round(r.rent / people) : perPerson(r, s.basis);
}

/** Priced for one person (alone, or "1 or 2"): their share is the whole rent. */
export const isSolo = (s: Split) => s.people === 1;
