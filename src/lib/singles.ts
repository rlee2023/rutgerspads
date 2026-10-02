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
