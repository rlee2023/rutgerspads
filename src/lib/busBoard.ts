import { BOARD_STOP_IDS, BUS_NEAR_MAX, BUS_STOPS, bedsLabel, bathsLabel, fullAddress, isListed, walkTo, type Rental } from "./rentals";

export interface BoardRow {
  id: string;
  minutes: number;
  address: string;
  facts: string;
  perPerson: number;
  tour: "Video" | "360°" | null;
  /** Other units at the same building, which the row stands in for. */
  moreUnits: number;
}

export interface BoardStop {
  id: string;
  name: string;
  label: string;
  /** Homes within the "near a bus stop" walk of this stop. */
  within: number;
  rows: BoardRow[];
  closest: {
    id: string;
    address: string;
    photo: string;
    minutes: number;
    rent: number;
    perPerson: number;
    facts: string;
  } | null;
}

const fits = (r: Rental) => (r.occupancyListed ? `Fits ${r.legalOccupancy}` : null);
const facts = (r: Rental) => [bedsLabel(r.beds), fits(r)].filter(Boolean).join(" · ");
const fullFacts = (r: Rental) => [bedsLabel(r.beds), bathsLabel(r.baths), fits(r)].filter(Boolean).join(" · ");

/** For each Rutgers bus stop: the nearest homes by walk (one row per building) and the closest one with photos. */
export function busBoard(rentals: Rental[], rowsPerStop = 5): BoardStop[] {
  return BUS_STOPS.filter((s) => BOARD_STOP_IDS.includes(s.id)).map((stop) => {
    const near = rentals
      .filter(isListed)
      .flatMap((r) => {
        const w = walkTo(r, stop);
        return w ? [{ r, minutes: w.minutes }] : [];
      })
      .sort((a, b) => a.minutes - b.minutes || a.r.perPerson - b.r.perPerson);

    const buildings = new Map<string, { r: Rental; minutes: number; units: number }>();
    for (const x of near) {
      const b = buildings.get(x.r.address);
      if (b) b.units += 1;
      else buildings.set(x.r.address, { ...x, units: 1 });
    }
    const rows = [...buildings.values()].slice(0, rowsPerStop).map(({ r, minutes, units }) => ({
      id: r.id,
      minutes,
      address: units > 1 ? r.address : fullAddress(r),
      facts: facts(r),
      perPerson: r.perPerson,
      tour: r.videoId ? ("Video" as const) : r.tours.length ? ("360°" as const) : null,
      moreUnits: units - 1,
    }));

    const best = near.find((x) => x.r.photos.length);
    return {
      id: stop.id,
      name: stop.name,
      label: stop.label,
      within: near.filter((x) => x.minutes <= BUS_NEAR_MAX).length,
      rows,
      closest: best
        ? {
            id: best.r.id,
            address: fullAddress(best.r),
            photo: best.r.photos[0],
            minutes: best.minutes,
            rent: best.r.rent,
            perPerson: best.r.perPerson,
            facts: fullFacts(best.r),
          }
        : null,
    };
  });
}
