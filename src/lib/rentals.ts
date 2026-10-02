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
  description: string | null;
  deposit: number | null;
  appfolioId: string | null;
}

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

export const CAMPUS_POINTS = [
  { id: "cave", name: "College Ave Student Center", short: "College Ave", lat: 40.50263, lng: -74.45251 },
  { id: "train", name: "New Brunswick Station (NJ Transit)", short: "NB Station", lat: 40.49684, lng: -74.44619 },
  { id: "douglass", name: "Douglass Student Center", short: "Douglass", lat: 40.4847, lng: -74.43667 },
] as const;

function meters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Estimated walk: straight-line distance × 1.3 street-grid factor at 80 m/min. */
export function walkTo(r: Rental, point: (typeof CAMPUS_POINTS)[number]) {
  if (r.lat == null || r.lng == null) return null;
  const m = meters(r.lat, r.lng, point.lat, point.lng) * 1.3;
  return { minutes: Math.max(1, Math.round(m / 80)), miles: m / 1609.34 };
}

export function walkToCollegeAve(r: Rental) {
  return walkTo(r, CAMPUS_POINTS[0])?.minutes ?? null;
}
