import {
  BUS_NEAR_MAX,
  BUS_WALK_MAX,
  CAMPUSES,
  CAMPUS_WALK_MAX,
  bathsLabel,
  bedsLabel,
  campusWalk,
  nearestBusStop,
  people,
  usd,
  type CampusId,
  type Rental,
} from "./rentals";
import { headcount, isSolo, splitRent, type Split } from "./singles";

export type PriceMode = "pp" | "total";
export type SortKey = "recommended" | "pp_asc" | "price_asc" | "price_desc" | "walk_asc" | "beds_desc";

/** A group's size, or a range for groups still deciding ("5 or 6"). 8 means 8 or more. */
export interface GroupSize {
  min: number;
  max: number;
}

export interface Filters {
  /** Everyone gets their own bedroom: a group needs a bedroom each, and without one, rent is split per bedroom. */
  singles: boolean;
  mode: PriceMode;
  min: number | null;
  max: number | null;
  /** Exact bedroom counts; 5 means 5+. Empty = any. */
  beds: number[];
  baths: number | null;
  /** Who's moving in: homes fit `max` (legally, or a bedroom each with `singles`); rent is split `min` ways. */
  group: GroupSize | null;
  laundry: boolean;
  centralAir: boolean;
  driveway: boolean;
  /** Cats or dogs allowed. */
  pets: boolean;
  cats: boolean;
  dogs: boolean;
  house: boolean;
  luxury: boolean;
  /** Within BUS_NEAR_MAX minutes' walk of a Rutgers bus stop. */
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
  pets: false,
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

// ── who's moving in ──────────────────────────────────────────────────────────

/** 8 means 8 or more. */
export const GROUP_SIZES = [1, 2, 3, 4, 5, 6, 7, 8];
/** A group size as it reads: 8 is "8+". */
export const sizeLabel = (g: number) => (g === 8 ? "8+" : String(g));

export function whoLabel(size: GroupSize | null) {
  if (!size) return null;
  if (size.min !== size.max) return `${size.min}–${sizeLabel(size.max)} people`;
  return size.max === 8 ? "8+ people" : people(size.max);
}

/** Tap one number for a size; tap a second to make a range; tap again to start over. */
export function tapSize(size: GroupSize | null, g: number): GroupSize | null {
  if (!size) return { min: g, max: g };
  if (size.min === size.max) return g === size.min ? null : { min: Math.min(g, size.min), max: Math.max(g, size.min) };
  return { min: g, max: g };
}

/** Moving in alone has its own bedroom anyway, so Singles only applies to groups. */
export const ownRooms = (f: Filters) => f.singles && f.group?.max !== 1;

export function splitOf(f: Filters): Split {
  const g = f.group;
  return {
    basis: ownRooms(f) ? "singles" : "shared",
    people: g?.min ?? null,
    upTo: g && g.max !== g.min ? g.max : null,
  };
}

/** Per person reads as the whole rent for one person, so solo searches are priced in total rent. */
export const priceModeOf = (f: Filters): PriceMode => (isSolo(splitOf(f)) ? "total" : f.mode);

// ── price ────────────────────────────────────────────────────────────────────

const priceIn = (mode: PriceMode, split: Split) => (r: Rental) => (mode === "pp" ? splitRent(r, split) : r.rent);

/** The cheapest and priciest listing, as a guide next to the price inputs. */
export function priceRange(rentals: Rental[], mode: PriceMode, split: Split): [number, number] | null {
  if (!rentals.length) return null;
  const prices = rentals.map(priceIn(mode, split));
  return [Math.min(...prices), Math.max(...prices)];
}

/** Round amounts to suggest under the price inputs, spanning the listings: $100 steps per person, $500 total. */
export function priceSuggestions(rentals: Rental[], mode: PriceMode, split: Split): number[] {
  const range = priceRange(rentals, mode, split);
  if (!range) return [];
  const by = mode === "pp" ? 100 : 500;
  const from = Math.floor(range[0] / by) * by;
  const to = Math.ceil(range[1] / by) * by;
  return Array.from({ length: (to - from) / by + 1 }, (_, i) => from + i * by);
}

export function whereLabel(f: Filters) {
  if (f.campus.length === CAMPUSES.length) return "Both campuses";
  return CAMPUSES.find((c) => c.id === f.campus[0])?.label ?? null;
}

export function budgetLabel(f: Filters) {
  const unit = priceModeOf(f) === "pp" ? "/person" : "/mo";
  if (f.min && f.max) return `${usd(f.min)}–${usd(f.max)}${unit}`;
  if (f.max) return `Up to ${usd(f.max)}${unit}`;
  if (f.min) return `${usd(f.min)}+${unit}`;
  return null;
}

// ── options ──────────────────────────────────────────────────────────────────

/** 0 = studio, 5 = 5+. */
export const BED_OPTIONS = [0, 1, 2, 3, 4, 5];
export const BATH_OPTIONS = [1, 1.5, 2, 2.5, 3];

/** "Studio, 2 bd" */
function bedsChoice(beds: number[]) {
  const sorted = [...beds].sort();
  const counts = sorted.filter((b) => b > 0).map((b) => (b === 5 ? "5+" : String(b)));
  return [sorted.includes(0) && "Studio", counts.length && `${counts.join(", ")} bd`].filter(Boolean).join(", ");
}

/** "Studio, 2 bd · 1.5+ ba", or null for any. */
export function bedsBathsLabel(f: Filters) {
  const parts = [f.beds.length ? bedsChoice(f.beds) : null, f.baths ? `${f.baths}+ ba` : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

type Flag = "laundry" | "driveway" | "pets" | "centralAir" | "cats" | "dogs" | "house" | "luxury" | "bus";

const walk = (r: Rental) => nearestBusStop(r)?.minutes ?? Infinity;

/** Yes/no filters: what each one asks for, and how a home that lacks it falls short. */
export const FLAGS: Record<Flag, { label: string; pass: (r: Rental) => boolean; miss: (r: Rental) => string | null }> = {
  laundry: {
    label: "Laundry",
    pass: (r) => r.amenities?.laundry === true,
    miss: (r) => (r.amenities?.laundry === false ? "No laundry" : "Ask about laundry"),
  },
  driveway: { label: "Parking", pass: (r) => r.amenities?.hasDriveway === true, miss: () => "No driveway parking" },
  pets: {
    label: "Pets OK",
    pass: (r) => r.pets != null && (r.pets.cats || r.pets.dogs !== "none"),
    miss: (r) => (r.pets ? "No pets" : "Ask about pets"),
  },
  centralAir: { label: "Central air", pass: (r) => /central/i.test(r.amenities?.cooling ?? ""), miss: () => "No central air" },
  cats: { label: "Cats allowed", pass: (r) => r.pets?.cats === true, miss: (r) => (r.pets ? "No cats" : "Ask about pets") },
  dogs: {
    label: "Dogs allowed",
    pass: (r) => r.pets != null && r.pets.dogs !== "none",
    miss: (r) => (r.pets ? "No dogs" : "Ask about pets"),
  },
  house: { label: "Whole house", pass: (r) => r.propertyType === "house", miss: () => "Apartment, not a house" },
  luxury: { label: "Luxury", pass: (r) => r.luxury, miss: () => "Not luxury" },
  bus: {
    label: `Near a bus stop (${BUS_NEAR_MAX} min walk or less)`,
    pass: (r) => walk(r) <= BUS_NEAR_MAX,
    miss: (r) => (walk(r) <= BUS_WALK_MAX ? `${walk(r)} min walk to a bus` : null),
  },
};

/** The must-haves people reach for first, StreetEasy-style: chips right in the bar. */
export const MUST_HAVES = ["laundry", "driveway", "pets"] as const satisfies readonly Flag[];
/** The rest, under "More". */
export const MORE_FILTERS = ["bus", "centralAir", "cats", "dogs", "house", "luxury"] as const satisfies readonly Flag[];

// ── URL ──────────────────────────────────────────────────────────────────────

type Params = Record<string, string | string[] | undefined>;

const num = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** "5", or "5-6" for a range. */
function parseGroup(v: string | string[] | undefined): GroupSize | null {
  const m = String(Array.isArray(v) ? v[0] : (v ?? "")).match(/^(\d+)(?:-(\d+))?$/);
  if (!m) return null;
  const clamp = (x: number) => Math.min(Math.max(x, 1), 8);
  const a = clamp(Number(m[1]));
  const b = clamp(Number(m[2] ?? m[1]));
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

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
    group: parseGroup(params.group),
    laundry: flag("laundry"),
    centralAir: flag("ac"),
    driveway: flag("parking"),
    pets: flag("pets"),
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
  if (f.group) q.set("group", f.group.min === f.group.max ? String(f.group.max) : `${f.group.min}-${f.group.max}`);
  if (f.laundry) q.set("laundry", "1");
  if (f.centralAir) q.set("ac", "1");
  if (f.driveway) q.set("parking", "1");
  if (f.pets) q.set("pets", "1");
  if (f.cats) q.set("cats", "1");
  if (f.dogs) q.set("dogs", "1");
  if (f.house) q.set("house", "1");
  if (f.luxury) q.set("luxury", "1");
  if (f.bus) q.set("bus", "1");
  if (f.campus.length) q.set("campus", f.campus.join(","));
  if (f.sort !== "recommended") q.set("sort", f.sort);
  return q.toString();
}

/** A listing's link, carrying the search's group so the listing prices it the same way. */
export function rentalHref(id: string, split: Split) {
  const q = serializeFilters({
    ...DEFAULT_FILTERS,
    group: split.people ? { min: split.people, max: split.upTo ?? split.people } : null,
    singles: split.basis === "singles",
  });
  return q ? `/rental/${id}?${q}` : `/rental/${id}`;
}

/** The split a listing link carried (`?group=5-6&singles=1`); the unit's own without one. */
export const splitFromParams = (params: URLSearchParams) => splitOf(parseFilters(Object.fromEntries(params)));

/** The filters under the phone Filters button and desktop's chips, Beds and More — not Where, Who or Budget. */
export function refineCount(f: Filters) {
  return [f.beds.length, f.baths, ...MUST_HAVES.map((k) => f[k]), ...MORE_FILTERS.map((k) => f[k])].filter(Boolean).length;
}

/** Filters that narrow results. Singles, price mode and sort change how prices read, so they aren't counted. */
export function activeFilterCount(f: Filters) {
  return refineCount(f) + [f.min || f.max, f.group, f.campus.length].filter(Boolean).length;
}

// ── matching ─────────────────────────────────────────────────────────────────

/** A price this far over (or under) the budget, as a share of it, still counts as a close match. */
const NEAR_BUDGET = 0.1;
/** A home this many minutes' walk from the chosen campus still counts as a close match. */
const NEAR_CAMPUS_WALK = 30;

/** One thing a search asks for. */
export interface Criterion {
  /** What it asks for, as the filter reads ("Laundry", "Up to $900/person"), for suggestions to remove it. */
  label: string;
  /** The filters with this one taken off; null when it can't be (a home has to legally fit everyone). */
  without: Partial<Filters> | null;
  pass: (r: Rental) => boolean;
  /** How a home that misses only this falls short, e.g. "$20 over budget"; null when it isn't close. */
  miss: (r: Rental) => string | null;
}

const bedsWanted = (beds: number[]) =>
  [...beds]
    .sort()
    .map((b) => (b === 0 ? "studio" : b === 5 ? "5+" : String(b)))
    .join(" or ");

export function criteria(f: Filters): Criterion[] {
  const split = splitOf(f);
  const price = priceIn(priceModeOf(f), split);
  const out: Criterion[] = [];

  if (f.min || f.max)
    out.push({
      label: budgetLabel(f)!,
      without: { min: null, max: null },
      pass: (r) => (!f.min || price(r) >= f.min) && (!f.max || price(r) <= f.max),
      miss: (r) => {
        const p = price(r);
        if (f.max && p > f.max) return p - f.max <= f.max * NEAR_BUDGET ? `${usd(p - f.max)} over budget` : null;
        if (f.min && p < f.min) return f.min - p <= f.min * NEAR_BUDGET ? `${usd(f.min - p)} under your minimum` : null;
        return null;
      },
    });

  if (f.group) {
    const g = f.group.max;
    const rooms = ownRooms(f);
    out.push({
      label: rooms ? "Singles only" : whoLabel(f.group)!,
      // A home has to legally fit everyone; a bedroom each is the one part of this that can give.
      without: rooms ? { singles: false } : null,
      pass: (r) => headcount(r, rooms ? "singles" : "shared") >= g,
      // One bedroom short (two of you share) is close; more than that isn't.
      miss: (r) => (rooms && r.legalOccupancy >= g && r.beds >= g - 1 ? `${bedsLabel(r.beds)} for ${sizeLabel(g)} of you` : null),
    });
  }

  if (f.beds.length) {
    const fits = (beds: number) => f.beds.some((b) => (b === 5 ? beds >= 5 : beds === b));
    out.push({
      label: bedsChoice(f.beds),
      without: { beds: [] },
      pass: (r) => fits(r.beds),
      miss: (r) => (fits(r.beds - 1) || fits(r.beds + 1) ? `${bedsLabel(r.beds)}, not ${bedsWanted(f.beds)}` : null),
    });
  }

  if (f.baths) {
    const baths = f.baths;
    out.push({
      label: `${baths}+ ba`,
      without: { baths: null },
      pass: (r) => r.baths >= baths,
      miss: (r) => (r.baths >= baths - 0.5 ? `${bathsLabel(r.baths)}, not ${baths}+` : null),
    });
  }

  for (const key of [...MUST_HAVES, ...MORE_FILTERS])
    if (f[key]) out.push({ ...FLAGS[key], label: FLAGS[key].label.replace(/ \(.*\)$/, ""), without: { [key]: false } });

  if (f.campus.length) {
    const walks = (r: Rental) =>
      f.campus
        .map((id) => ({ id, minutes: campusWalk(r, id) ?? Infinity }))
        .sort((a, b) => a.minutes - b.minutes)[0];
    out.push({
      label: `Near ${whereLabel(f) === "Both campuses" ? "either campus" : whereLabel(f)}`,
      without: { campus: [] },
      pass: (r) => walks(r).minutes <= CAMPUS_WALK_MAX,
      miss: (r) => {
        const w = walks(r);
        return w.minutes <= NEAR_CAMPUS_WALK ? `${w.minutes} min walk to ${CAMPUSES.find((c) => c.id === w.id)!.label}` : null;
      },
    });
  }
  return out;
}

function sorter(f: Filters): (a: Rental, b: Rental) => number {
  const split = splitOf(f);
  const pp = (r: Rental) => splitRent(r, split);
  const by: Record<SortKey, (a: Rental, b: Rental) => number> = {
    // Listings with photos first, then best value.
    recommended: (a, b) => Number(!a.photos.length) - Number(!b.photos.length) || pp(a) - pp(b),
    pp_asc: (a, b) => pp(a) - pp(b),
    price_asc: (a, b) => a.rent - b.rent,
    price_desc: (a, b) => b.rent - a.rent,
    walk_asc: (a, b) => walk(a) - walk(b),
    beds_desc: (a, b) => b.beds - a.beds || pp(a) - pp(b),
  };
  return by[f.sort];
}

/** How many homes match, without sorting them — for the counts in the filter panels. */
export function countMatches(list: Rental[], f: Filters) {
  const cs = criteria(f);
  return list.filter((r) => cs.every((c) => c.pass(r))).length;
}

export function applyFilters(list: Rental[], f: Filters) {
  const cs = criteria(f);
  return list.filter((r) => cs.every((c) => c.pass(r))).sort(sorter(f));
}

export interface CloseMatch {
  rental: Rental;
  /** The one thing it misses, e.g. "$20 over budget". */
  miss: string;
}

/** Homes that miss exactly one thing, and only by a little, in the search's own order. */
export function closeMatches(list: Rental[], f: Filters, limit = 6): CloseMatch[] {
  const cs = criteria(f);
  const sort = sorter(f);
  return list
    .flatMap((rental) => {
      const missed = cs.filter((c) => !c.pass(rental));
      const miss = missed.length === 1 ? missed[0].miss(rental) : null;
      return miss ? [{ rental, miss }] : [];
    })
    .sort((a, b) => sort(a.rental, b.rental))
    .slice(0, limit);
}

/** Each filter that's holding results back, with how many homes there'd be without it; most first. */
export function loosenings(list: Rental[], f: Filters) {
  const now = countMatches(list, f);
  return criteria(f)
    .flatMap((c) => (c.without ? [{ label: c.label, next: { ...f, ...c.without }, count: countMatches(list, { ...f, ...c.without }) }] : []))
    .filter((x) => x.count > now)
    .sort((a, b) => b.count - a.count);
}
