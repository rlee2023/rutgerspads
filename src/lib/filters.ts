import { BUS_NEAR_MAX, CAMPUSES, nearCampus, nearestBusStop, type CampusId, type Rental } from "./rentals";
import { headcount, perPerson, type SplitBasis } from "./singles";

export type PriceMode = "pp" | "total";
export type SortKey = "recommended" | "pp_asc" | "price_asc" | "price_desc" | "walk_asc" | "beds_desc";

export interface Filters {
  /** Everyone gets their own bedroom: per-person rent and group size are counted by bedrooms. */
  singles: boolean;
  mode: PriceMode;
  min: number | null;
  max: number | null;
  /** Exact bedroom counts; 5 means 5+. Empty = any. */
  beds: number[];
  baths: number | null;
  /** Minimum headcount — legal occupancy, or bedrooms when `singles` is on. */
  group: number | null;
  laundry: boolean;
  centralAir: boolean;
  driveway: boolean;
  cats: boolean;
  dogs: boolean;
  house: boolean;
  luxury: boolean;
  /** Within BUS_NEAR_MAX minutes' walk of a College Ave bus stop. */
  bus: boolean;
  /** Near any of these campus areas; empty = anywhere. Not either/or: both can be on. */
  campus: CampusId[];
  sort: SortKey;
}

export const DEFAULT_FILTERS: Filters = {
  singles: false,
  mode: "pp",
  min: null,
  max: null,
  beds: [],
  baths: null,
  group: null,
  laundry: false,
  centralAir: false,
  driveway: false,
  cats: false,
  dogs: false,
  house: false,
  luxury: false,
  bus: false,
  campus: [],
  sort: "recommended",
};

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "recommended", label: "Recommended" },
  { key: "pp_asc", label: "Price per person: low to high" },
  { key: "price_asc", label: "Total rent: low to high" },
  { key: "price_desc", label: "Total rent: high to low" },
  { key: "walk_asc", label: "Closest to a bus stop" },
  { key: "beds_desc", label: "Most bedrooms" },
];

/** The cheapest and priciest listing, as a guide next to the price inputs. */
export function priceRange(rentals: Rental[], mode: PriceMode, basis: SplitBasis): [number, number] | null {
  if (!rentals.length) return null;
  const prices = rentals.map((r) => (mode === "pp" ? perPerson(r, basis) : r.rent));
  return [Math.min(...prices), Math.max(...prices)];
}

/** Round amounts to suggest under the price inputs, spanning the listings: $100 steps per person, $500 total. */
export function priceSuggestions(rentals: Rental[], mode: PriceMode, basis: SplitBasis): number[] {
  const range = priceRange(rentals, mode, basis);
  if (!range) return [];
  const by = mode === "pp" ? 100 : 500;
  const from = Math.floor(range[0] / by) * by;
  const to = Math.ceil(range[1] / by) * by;
  return Array.from({ length: (to - from) / by + 1 }, (_, i) => from + i * by);
}

/** 0 = studio, 5 = 5+. */
export const BED_OPTIONS = [0, 1, 2, 3, 4, 5];
export const BATH_OPTIONS = [1, 1.5, 2, 2.5, 3];
export const GROUP_OPTIONS = [2, 3, 4, 5, 6, 7, 8];

export const AMENITY_FILTERS = [
  { key: "bus", label: `Near a bus stop (${BUS_NEAR_MAX} min walk or less)` },
  { key: "laundry", label: "Laundry" },
  { key: "centralAir", label: "Central air" },
  { key: "driveway", label: "Driveway parking" },
  { key: "cats", label: "Cats allowed" },
  { key: "dogs", label: "Dogs allowed" },
  { key: "house", label: "Whole house" },
  { key: "luxury", label: "Luxury" },
] as const satisfies readonly { key: keyof Filters; label: string }[];

type Params = Record<string, string | string[] | undefined>;

const num = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function parseFilters(params: Params): Filters {
  const flag = (k: string) => params[k] === "1";
  const sort = String(params.sort ?? "");
  return {
    singles: flag("singles"),
    mode: params.mode === "total" ? "total" : "pp",
    min: num(params.min),
    max: num(params.max),
    beds: String(params.beds ?? "")
      .split(",")
      .filter(Boolean)
      .map(Number)
      .filter((n) => BED_OPTIONS.includes(n)),
    baths: num(params.baths),
    group: num(params.group),
    laundry: flag("laundry"),
    centralAir: flag("ac"),
    driveway: flag("parking"),
    cats: flag("cats"),
    dogs: flag("dogs"),
    house: flag("house"),
    luxury: flag("luxury"),
    bus: flag("bus"),
    campus: CAMPUSES.map((c) => c.id).filter((id) => String(params.campus ?? "").split(",").includes(id)),
    sort: SORT_OPTIONS.some((o) => o.key === sort) ? (sort as SortKey) : "recommended",
  };
}

export function serializeFilters(f: Filters) {
  const q = new URLSearchParams();
  if (f.singles) q.set("singles", "1");
  if (f.mode !== "pp") q.set("mode", f.mode);
  if (f.min) q.set("min", String(f.min));
  if (f.max) q.set("max", String(f.max));
  if (f.beds.length) q.set("beds", [...f.beds].sort().join(","));
  if (f.baths) q.set("baths", String(f.baths));
  if (f.group) q.set("group", String(f.group));
  if (f.laundry) q.set("laundry", "1");
  if (f.centralAir) q.set("ac", "1");
  if (f.driveway) q.set("parking", "1");
  if (f.cats) q.set("cats", "1");
  if (f.dogs) q.set("dogs", "1");
  if (f.house) q.set("house", "1");
  if (f.luxury) q.set("luxury", "1");
  if (f.bus) q.set("bus", "1");
  if (f.campus.length) q.set("campus", f.campus.join(","));
  if (f.sort !== "recommended") q.set("sort", f.sort);
  return q.toString();
}

export const basisOf = (f: Filters): SplitBasis => (f.singles ? "singles" : "shared");

/** Filters that narrow results. Singles, price mode and sort change how prices read, so they aren't counted. */
export function activeFilterCount(f: Filters) {
  return [
    f.min || f.max,
    f.beds.length,
    f.baths,
    f.group,
    f.laundry,
    f.centralAir,
    f.driveway,
    f.cats,
    f.dogs,
    f.house,
    f.luxury,
    f.bus,
    f.campus.length,
  ].filter(Boolean).length;
}

export function applyFilters(list: Rental[], f: Filters) {
  const basis = basisOf(f);
  const pp = (r: Rental) => perPerson(r, basis);
  const price = (r: Rental) => (f.mode === "pp" ? pp(r) : r.rent);
  const walk = (r: Rental) => nearestBusStop(r)?.minutes ?? Infinity;

  const out = list.filter(
    (r) =>
      (!f.min || price(r) >= f.min) &&
      (!f.max || price(r) <= f.max) &&
      (!f.beds.length || f.beds.some((b) => (b === 5 ? r.beds >= 5 : r.beds === b))) &&
      (!f.baths || r.baths >= f.baths) &&
      (!f.group || headcount(r, basis) >= f.group) &&
      (!f.laundry || r.amenities?.laundry === true) &&
      (!f.centralAir || /central/i.test(r.amenities?.cooling ?? "")) &&
      (!f.driveway || r.amenities?.hasDriveway === true) &&
      (!f.cats || r.pets?.cats === true) &&
      (!f.dogs || (r.pets != null && r.pets.dogs !== "none")) &&
      (!f.house || r.propertyType === "house") &&
      (!f.luxury || r.luxury) &&
      (!f.bus || walk(r) <= BUS_NEAR_MAX) &&
      (!f.campus.length || f.campus.some((c) => nearCampus(r, c))),
  );

  const by: Record<SortKey, (a: Rental, b: Rental) => number> = {
    // Live listings with photos first, then best value.
    recommended: (a, b) => Number(!a.photos.length) - Number(!b.photos.length) || pp(a) - pp(b),
    pp_asc: (a, b) => pp(a) - pp(b),
    price_asc: (a, b) => a.rent - b.rent,
    price_desc: (a, b) => b.rent - a.rent,
    walk_asc: (a, b) => walk(a) - walk(b),
    beds_desc: (a, b) => b.beds - a.beds || pp(a) - pp(b),
  };
  return out.sort(by[f.sort]);
}
