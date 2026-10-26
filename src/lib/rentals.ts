import landlord from "@/data/landlord.json";

export interface Pets {
  cats: boolean;
  dogs: "none" | "small" | "any";
}

/** What units.tsv knows about a unit; tvdhousing.com doesn't publish these. */
export interface Amenities {
  heat: string | null;
  cooling: string | null;
  laundry: boolean | null;
  hasDriveway: boolean;
  drivewaySpots: number | null;
  streetParking: string | null;
  utilitiesIncluded: boolean;
}

export interface Rental {
  id: string;
  address: string;
  unit: string | null;
  propertyType: "apartment" | "house";
  /** Marked in units.tsv's `luxury` column. */
  luxury: boolean;
  town: string;
  state: string;
  zip: string;
  beds: number;
  baths: number;
  /** Legal occupancy, or one person per bedroom when the listing doesn't state it. */
  legalOccupancy: number;
  occupancyListed: boolean;
  rent: number;
  perPerson: number;
  /** Null when the unit isn't in units.tsv yet. */
  amenities: Amenities | null;
  pets: Pets | null;
  /** ISO date, "now", or null when the listing doesn't say. */
  available: string | null;
  lat: number | null;
  lng: number | null;
  photos: string[];
  videoId: string | null;
  /** 360° walkthroughs (Kuula), opened from the gallery. */
  tours: Tour[];
  description: string | null;
  deposit: number | null;
  appfolioId: string | null;
  /** Listed on RUEasy directly from data/direct.json, not synced from tvdhousing.com. */
  direct: boolean;
  /** Furniture included (set in data/direct.json). */
  furnished: boolean;
}

export interface Tour {
  label: string;
  url: string;
}

/** Has a real listing (on tvdhousing.com or entered directly), as opposed to "coming soon". */
export const isListed = (r: Rental) => Boolean(r.appfolioId) || r.direct;

// Contact details live in landlord.json so the listings import uses the same ones.
export const LANDLORD = {
  ...landlord,
  phoneHref: `tel:+1${landlord.phone.replace(/\D/g, "")}`,
  smsHref: `sms:+1${landlord.phone.replace(/\D/g, "")}`,
};

export function buildingUnits(rentals: Rental[], rental: Rental) {
  return rentals.filter((r) => r.address === rental.address && r.id !== rental.id);
}

export function similarRentals(rentals: Rental[], rental: Rental, count = 4) {
  return rentals
    .filter((r) => r.id !== rental.id && r.address !== rental.address && Math.abs(r.beds - rental.beds) <= 1)
    .sort((a, b) => Math.abs(a.perPerson - rental.perPerson) - Math.abs(b.perPerson - rental.perPerson))
    .slice(0, count);
}

// ── formatting ───────────────────────────────────────────────────────────────

export const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export const bedsLabel = (n: number) => (n === 0 ? "Studio" : plural(n, "bed"));
export const bathsLabel = (n: number) => plural(n, "bath");

export const fullAddress = (r: Rental) => (r.unit ? `${r.address}, ${r.unit}` : r.address);

export const kindLabel = (r: Rental) => (r.propertyType === "house" ? "House" : "Apartment");

export function availableLabel(r: Rental, style: "short" | "long" = "short") {
  if (!r.available) return null;
  if (r.available === "now") return "Available now";
  const d = new Date(`${r.available}T12:00:00`);
  return `Available ${d.toLocaleDateString("en-US", {
    month: style === "short" ? "short" : "long",
    day: "numeric",
    year: "numeric",
  })}`;
}

export function petsLabel(p: Pets | null) {
  if (!p) return "Ask about pets";
  if (!p.cats && p.dogs === "none") return "No pets";
  const parts = [p.cats && "Cats", p.dogs === "small" && "small dogs", p.dogs === "any" && "dogs"].filter(Boolean);
  return `${parts.join(" & ").replace(/^./, (c) => c.toUpperCase())} OK`;
}

export function drivewayLabel(a: Amenities) {
  if (!a.hasDriveway) return "None";
  return a.drivewaySpots ? plural(a.drivewaySpots, "car") : "Yes";
}

export function streetParkingLabel(a: Amenities) {
  if (!a.streetParking) return "None included";
  return /^yes$/i.test(a.streetParking) ? "Permits available" : a.streetParking;
}

export const mediumPhoto = (url: string) => url.replace(/\/large\.([a-z]*)$/, "/medium.$1");

// ── commute ──────────────────────────────────────────────────────────────────

export interface Place {
  id: string;
  name: string;
  /** Short label for map markers. */
  label: string;
  kind: "bus" | "train" | "campus";
  lat: number;
  lng: number;
}

/**
 * Rutgers bus stops near the listings. College Ave positions are from OpenStreetMap. The Cook/Douglass
 * stops and positions are from Rutgers' live bus system (Passio GO), checked against OpenStreetMap's
 * Rutgers campus bus network (October 2026).
 */
export const BUS_STOPS: Place[] = [
  { id: "yard", name: "The Yard", label: "The Yard", kind: "bus", lat: 40.499556, lng: -74.448343 },
  {
    id: "casc",
    name: "College Ave Student Center",
    label: "Student Center",
    kind: "bus",
    lat: 40.503286,
    lng: -74.452097,
  },
  { id: "college-hall", name: "College Hall", label: "College Hall", kind: "bus", lat: 40.485509, lng: -74.437198 },
  { id: "red-oak-lane", name: "Red Oak Lane", label: "Red Oak Lane", kind: "bus", lat: 40.482987, lng: -74.437535 },
  { id: "lipman-hall", name: "Lipman Hall", label: "Lipman Hall", kind: "bus", lat: 40.481294, lng: -74.436266 },
  { id: "biel-road", name: "Biel Road", label: "Biel Road", kind: "bus", lat: 40.48, lng: -74.432522 },
  { id: "gibbons", name: "Gibbons", label: "Gibbons", kind: "bus", lat: 40.48523, lng: -74.43194 },
  { id: "henderson", name: "Henderson", label: "Henderson", kind: "bus", lat: 40.48095, lng: -74.42872 },
];

/** The College Ave stops the home page's "Closest to a bus stop" board has a tab for. */
export const BOARD_STOP_IDS = ["yard", "casc"];

export const OTHER_PLACES: Place[] = [
  { id: "train", name: "New Brunswick Station (NJ Transit)", label: "NB Station", kind: "train", lat: 40.49684, lng: -74.44619 },
  { id: "douglass", name: "Douglass Student Center", label: "Douglass", kind: "campus", lat: 40.4847, lng: -74.43667 },
  // Positions from OpenStreetMap.
  { id: "cook", name: "Cook Student Center", label: "Cook", kind: "campus", lat: 40.47913, lng: -74.43147 },
];

/** A campus area counts as near within this walk of any of its points. Every listing is near one or the other. */
export const CAMPUS_WALK_MAX = 20;

/** The campus areas students filter by: College Ave by its bus stops, Cook/Douglass by its two student centers. */
export const CAMPUSES = [
  { id: "ca", label: "College Ave", places: ["yard", "casc"], stops: ["yard", "casc"] },
  {
    id: "cd",
    label: "Cook/Douglass",
    places: ["douglass", "cook"],
    stops: ["college-hall", "red-oak-lane", "lipman-hall", "biel-road", "gibbons", "henderson"],
  },
] as const;

export type CampusId = (typeof CAMPUSES)[number]["id"];

/** The walk to the nearest point of a campus area, or null without a location. */
export function campusWalk(r: Pick<Rental, "lat" | "lng">, id: CampusId) {
  const campus = CAMPUSES.find((c) => c.id === id)!;
  const minutes = [...BUS_STOPS, ...OTHER_PLACES]
    .filter((p) => (campus.places as readonly string[]).includes(p.id))
    .map((p) => walkTo(r, p)?.minutes)
    .filter((m): m is number => m != null);
  return minutes.length ? Math.min(...minutes) : null;
}

export const nearCampus = (r: Pick<Rental, "lat" | "lng">, id: CampusId) => (campusWalk(r, id) ?? Infinity) <= CAMPUS_WALK_MAX;

/** Bus-stop distances only show where the stop is a realistic walk. */
export const BUS_WALK_MAX = 15;
/** "Near a bus stop" filter and highlight. */
export const BUS_NEAR_MAX = 12;

function meters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Estimated walk: straight-line distance × 1.3 street-grid factor at 80 m/min. */
export function walkTo(r: Pick<Rental, "lat" | "lng">, place: Pick<Place, "lat" | "lng">) {
  if (r.lat == null || r.lng == null) return null;
  const m = meters(r.lat, r.lng, place.lat, place.lng) * 1.3;
  return { minutes: Math.max(1, Math.round(m / 80)), miles: m / 1609.34 };
}

/** The nearest Rutgers bus stop (College Ave or Cook/Douglass). */
export function nearestBusStop(r: Pick<Rental, "lat" | "lng">) {
  let best: { stop: Place; minutes: number; miles: number } | null = null;
  for (const stop of BUS_STOPS) {
    const w = walkTo(r, stop);
    if (w && (!best || w.minutes < best.minutes)) best = { stop, ...w };
  }
  return best;
}

/** The nearest bus stop, but only when it's a realistic walk (≤ BUS_WALK_MAX minutes). */
export function walkableBusStop(r: Pick<Rental, "lat" | "lng">) {
  const near = nearestBusStop(r);
  return near && near.minutes <= BUS_WALK_MAX ? near : null;
}

/**
 * What's worth listing under "Getting to campus": the closest few bus stops, stations and student
 * centers within a 20-minute walk — or just the closest place when nothing is that near.
 */
export function commutePlaces(r: Rental) {
  const all = [...BUS_STOPS, ...OTHER_PLACES]
    .map((place) => ({ place, walk: walkTo(r, place) }))
    .filter((x): x is { place: Place; walk: { minutes: number; miles: number } } => x.walk != null)
    .sort((a, b) => a.walk.minutes - b.walk.minutes);
  const near = all.filter((x) => x.walk.minutes <= 20).slice(0, 4);
  return near.length ? near : all.slice(0, 1);
}

/** The move-in date most units share; cards only call out dates that differ from it. */
export function usualAvailable(rentals: Rental[]) {
  const counts = new Map<string, number>();
  for (const r of rentals) if (r.available && r.available !== "now") counts.set(r.available, (counts.get(r.available) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
