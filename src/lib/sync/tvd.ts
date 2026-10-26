// Syncs RUEasy's listings from tvdhousing.com.
//
// data/units.tsv is the list: RUEasy shows those units, plus any New Brunswick listing on
// tvdhousing.com with a June 1 move-in (a new listing for next year) that isn't in the table yet.
// Those come in with only what the site publishes — no heat, cooling, laundry, parking or
// utilities until the unit gets a row in the table, which then takes over. (A row can leave all
// of those columns blank — e.g. just to mark it luxury — and they still show as unknown.) Each unit
// posted on tvdhousing.com takes everything the site publishes — rent, beds, baths,
// availability, legal occupancy, pets, photos, video tour, description and deposit —
// and the site wins where it disagrees with the table. tvdhousing.com decides availability:
// a unit shows only while it's posted there, so one that's taken down (rented) disappears, and
// one that isn't posted yet appears on its own once it is. Heat, cooling, laundry, parking and
// utilities always come from the table. Map coordinates come from the AppFolio portal
// that feeds tvdhousing.com.
//
// The one exception (Roy's call): a unit listed directly. data/direct.json gives it a description,
// photos, move-in date, location and 360° tours, keyed by the row's address (and unit) — 47 Ray St,
// which isn't on tvdhousing.com. If tvdhousing.com later posts it, that listing takes over and only
// the tours, furnished flag and move-in date carry on; once that listing is taken down, the unit
// comes off RUEasy like any other.
// Buildings with no AppFolio map pin take their position from data/locations.json.
//
// data/settings.json can set one move-in date (`moveIn`) for every unit, overriding tvdhousing.com;
// a building in data/direct.json with its own `available` date keeps that instead.
//
// Plain TypeScript with type-only imports, so `node scripts/sync.mjs` can run it directly.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Amenities, Pets, Rental, Tour } from "../rentals";

const SITE = "https://tvdhousing.com/central-jersey-homes-for-rent/";
const PORTAL = "https://tverdov.appfolio.com/listings";
const IN_SCOPE = /new\s+brunswick/i;
// tvdhousing.com's server rejects bot-looking agents (e.g. "compatible"); keep this one plain.
const HEADERS = { "User-Agent": "Mozilla/5.0 (RUEasy)" };
const OLD_PHONE = /\(?732\)?[ .-]?344[ .-]?0701/g;
const OLD_EMAIL = /lease@tvdhousing\.com/gi;

export interface SyncReport {
  /** Units from units.tsv that have a listing on tvdhousing.com. */
  posted: number;
  /** Units from units.tsv with no tvdhousing.com listing — left off RUEasy until one is posted. */
  notPosted: string[];
  /** Units listed directly from data/direct.json because tvdhousing.com doesn't have them. */
  direct: string[];
  /** Units known to have been listed that are no longer on tvdhousing.com — removed from RUEasy. */
  takenDown: string[];
  /** New Brunswick listings with a June 1 move-in that aren't in units.tsv — added to RUEasy. */
  added: string[];
  /** Other New Brunswick listings on tvdhousing.com that aren't in units.tsv — left off RUEasy. */
  notOnList: string[];
  /** Places tvdhousing.com overrode a different value in units.tsv. */
  overridden: string[];
  /** Units whose listing doesn't state legal occupancy (per-person is priced per bedroom). */
  occupancyMissing: string[];
  /** Matches that needed a guess (identical listings with no unit number). */
  ambiguous: string[];
  /** Detail pages that failed to load (photos/description kept from the last sync). */
  detailFailures: string[];
}

export interface SyncResult {
  syncedAt: string;
  rentals: Rental[];
  report: SyncReport;
}

export interface SyncOptions {
  contact: { phone: string; email: string };
  /** Last good sync — used when a unit's detail page or coordinates can't be loaded. */
  previous?: Rental[];
  /** Loads one listing's detail page; the site passes a cached version, so a sync is a couple of requests, not dozens. */
  detail?: (lid: string) => Promise<Detail>;
}

interface Card {
  lid: string;
  street: string;
  unit: string | null;
  zip: string;
  rent: number;
  beds: number;
  baths: number;
  available: string | null;
  /** AppFolio posted it without a street, so it was read from the listing copy (and its map pin is wrong). */
  streetFromCopy?: boolean;
}

export interface Detail {
  headline: string;
  legalFor: number | null;
  pets: Pets | null;
  photos: string[];
  videoId: string | null;
  description: string | null;
  deposit: number | null;
}

type Row = Record<string, string>;

// ── parsing helpers ──────────────────────────────────────────────────────────

const decode = (s: string) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#0*39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .trim();

const money = (s: string | undefined) => (s ? Number(s.replace(/[^\d.]/g, "")) || null : null);

const normStreet = (s: string) =>
  s.toLowerCase().replace(/\bstreet\b/g, "st").replace(/\bavenue\b/g, "ave").replace(/\s+/g, " ").trim();

const tidyStreet = (s: string) =>
  s.trim().replace(/\s+/g, " ").replace(/\bStreet\b/i, "St").replace(/\bAvenue\b/i, "Ave");

// A street address in listing copy, e.g. "56 Easton Ave Apt 1 features…" → "56 Easton Ave".
const STREET_IN_TEXT =
  /\b\d+[A-Za-z]?\s+(?:[NSEW]\.?\s+)?(?:(?:[A-Z][a-z]+|\d+(?:st|nd|rd|th))\.?\s+){1,3}(?:St|Street|Ave|Avenue|Rd|Road|Pl|Place|Dr|Drive|Ct|Court|Ln|Lane|Blvd|Ter|Terrace)\b/;

/** Listings posted for a June 1 move-in are next year's new listings. */
const isNewListing = (c: Card) => /-06-01$/.test(c.available ?? "");

const unitToken = (s: string | null | undefined) => s?.match(/(?:apt|unit|#)\s*([a-z0-9]+)/i)?.[1]?.toLowerCase() ?? null;

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function parseDate(s: string | undefined) {
  if (!s) return null;
  if (/now/i.test(s)) return "now";
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return null;
  const year = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

function petsFromPolicy(policy: string[]): Pets | null {
  if (!policy.length) return null;
  const has = (re: RegExp) => policy.some((p) => re.test(p));
  return {
    cats: has(/^cats allowed/i),
    dogs: has(/^small dogs allowed/i) ? "small" : has(/^dogs allowed/i) ? "any" : "none",
  };
}

function petsFromTable(raw: string): Pets | null {
  const s = raw.toLowerCase().trim();
  if (!s) return null;
  if (/no pets/.test(s)) return { cats: false, dogs: "none" };
  return { cats: /cat/.test(s), dogs: /small dog/.test(s) ? "small" : /dog/.test(s) ? "any" : "none" };
}

const petsText = (p: Pets | null) =>
  !p
    ? "none listed"
    : !p.cats && p.dogs === "none"
      ? "no pets"
      : [p.cats && "cats", p.dogs !== "none" && `${p.dogs === "small" ? "small " : ""}dogs`].filter(Boolean).join(" + ");

async function fetchText(url: string) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
  // tvdhousing.com's host (SiteGround) answers suspected bots with a 202 challenge page instead of the content.
  if (res.status === 202) throw new Error(`tvdhousing.com sent a bot check instead of ${url}`);
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.text();
}

/** Runs `fn` over `items` with at most `limit` in flight — polite to tvdhousing.com. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

// ── tvdhousing.com ───────────────────────────────────────────────────────────

/** "200 Hamilton St, Apt 3, New Brunswick, NJ 08901" | "16 Hartwell St - Unit 1, New Brunswick, NJ 08901" */
function parseAddress(raw: string) {
  const parts = raw.split(",").map((p) => p.trim());
  const [street, dashUnit] = parts[0].split(/\s+-\s+/);
  const commaUnit = /^(apt|unit|#)/i.test(parts[1] ?? "") ? parts[1] : null;
  return {
    street: tidyStreet(street),
    unit: (dashUnit ?? commaUnit)?.trim() || null,
    zip: raw.match(/\b(\d{5})\b/)?.[1] ?? "08901",
  };
}

async function loadCards() {
  const html = await fetchText(SITE);
  const chunks = html.split('<div class="list-img">');
  const cards: Card[] = [];
  for (let i = 1; i < chunks.length; i++) {
    // Each card's ?lid= link sits just before its list-img div, at the end of the previous chunk.
    const lid = [...chunks[i - 1].matchAll(/\?lid=([a-f0-9-]{36})/g)].pop()?.[1];
    const pick = (re: RegExp) => decode(chunks[i].match(re)?.[1] ?? "");
    const address = pick(/class="address">([^<]+)</);
    if (!lid || !IN_SCOPE.test(address)) continue;
    const bedsText = pick(/class="beds">([^<]+)</);
    cards.push({
      lid,
      ...parseAddress(address),
      rent: money(pick(/class="rent-price">([^<]+)</)) ?? 0,
      beds: /studio/i.test(bedsText) ? 0 : Number(bedsText.match(/[\d.]+/)?.[0] ?? 0),
      baths: Number(pick(/class="baths">([^<]+)</).match(/[\d.]+/)?.[0] ?? 0),
      available: parseDate(pick(/class="lstng-avail">([^<]+)</)),
    });
  }
  // An empty grid almost certainly means the page layout changed — never publish that.
  if (!cards.length)
    throw new Error(
      /sgcaptcha|captcha/i.test(html)
        ? "tvdhousing.com sent a bot check instead of its listings"
        : "No New Brunswick listings found on tvdhousing.com",
    );
  return cards;
}

export async function loadDetail(lid: string): Promise<Detail> {
  const html = await fetchText(`${SITE}?lid=${lid}`);
  // The gallery lists photos and the video tour in display order.
  const gallery = [...html.matchAll(/data-href="([^"]+)" data-id="apfl_gal_img_\d+"/g)].map((m) => decode(m[1]));
  const headline = decode(html.match(/<p class="desctitle">([\s\S]*?)<\/p>/)?.[1] ?? "");
  const description = decode(html.match(/<p class="desc">([\s\S]*?)<\/p>/)?.[1] ?? "");
  const terms = [...(html.match(/<h4>Rental Terms<\/h4><ul>([\s\S]*?)<\/ul>/)?.[1] ?? "").matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(
    (m) => decode(m[1]),
  );
  const legalFor = `${headline} ${description}`.match(/legal(?:ly)? for (\d+)/i)?.[1];
  return {
    headline,
    legalFor: legalFor ? Number(legalFor) : null,
    pets: petsFromPolicy([...html.matchAll(/js-pet-policy-item">([\s\S]*?)<\/li>/g)].map((m) => decode(m[1]))),
    photos: [...new Set(gallery.filter((u) => u.includes("images.cdn.appfolio.com/")))],
    videoId: gallery.map((u) => u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/)?.[1]).find(Boolean) ?? null,
    description: description || null,
    deposit: money(terms.find((t) => /deposit/i.test(t))),
  };
}

/** AppFolio's map markers carry the coordinates tvdhousing.com doesn't publish. */
async function loadMarkers() {
  const html = await fetchText(PORTAL);
  const json = html.match(/markers:\s*(\[[\s\S]*?\}\])/)?.[1];
  const markers: { latitude: number; longitude: number; address: string; detail_page_url: string }[] = json
    ? JSON.parse(json)
    : [];
  return markers.map((m) => ({
    lid: m.detail_page_url.split("/").pop()!,
    street: normStreet(parseAddress(decode(m.address)).street),
    lat: m.latitude,
    lng: m.longitude,
  }));
}

// ── units.tsv ────────────────────────────────────────────────────────────────

export function loadTable(): Row[] {
  const [header, ...lines] = readFileSync(join(process.cwd(), "data", "units.tsv"), "utf8").trimEnd().split("\n");
  const cols = header.split("\t").map((c) => c.trim());
  return lines.filter((l) => l.trim()).map((l) => Object.fromEntries(l.split("\t").map((v, i) => [cols[i], v.trim()])));
}

/** What data/direct.json can say about a building; `units` overrides it per unit. */
interface DirectListing {
  available?: string;
  /** Furniture is included. */
  furnished?: boolean;
  zip?: string;
  photos?: string[];
  videoId?: string;
  tours?: Tour[];
  /** `{phone}` and `{email}` become RUEasy's contact details. */
  description?: string;
  units?: Record<string, Omit<DirectListing, "units">>;
}

function readData<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), "data", file), "utf8"));
  } catch {
    return fallback;
  }
}

export const loadDirect = () => readData<Record<string, DirectListing>>("direct.json", {});

/** [lat, lng] by address, for buildings tvdhousing.com hasn't posted (so there's no AppFolio pin). */
export const loadLocations = () => readData<Record<string, [number, number]>>("locations.json", {});

/** Site-wide settings. `moveIn` (ISO date) replaces every unit's move-in date when set. */
export const loadSettings = () => readData<{ moveIn?: string }>("settings.json", {});

function directFor(direct: Record<string, DirectListing>, row: Row): Omit<DirectListing, "units"> | null {
  const building = direct[row.address];
  if (!building) return null;
  const { units, ...shared } = building;
  return { ...shared, ...(/^house$/i.test(row.type) ? {} : units?.[row.type]) };
}

const rowLabel = (r: Row) => (/^house$/i.test(r.type) ? r.address : `${r.address} ${r.type}`);
const yesNo = (s: string) => (/^yes$/i.test(s) ? true : /^no$/i.test(s) ? false : null);

const AMENITY_COLUMNS = ["heat", "cooling", "laundry", "driveway", "street_parking", "utilities_included"];

/** A row with every amenity column blank has no amenity details (unknown, not "none"). */
function amenitiesFrom(row: Row): Amenities | null {
  if (AMENITY_COLUMNS.every((c) => !row[c])) return null;
  const spots = row.driveway.match(/(\d+)\s*car/i)?.[1];
  const hasDriveway = Boolean(row.driveway) && !/^no/i.test(row.driveway);
  return {
    heat: row.heat ? row.heat.replace(/\bradiators\b/i, "Radiator") : null,
    cooling: row.cooling || null,
    laundry: yesNo(row.laundry),
    hasDriveway,
    drivewaySpots: hasDriveway && spots ? Number(spots) : null,
    streetParking: row.street_parking && !/^no$/i.test(row.street_parking) ? row.street_parking : null,
    utilitiesIncluded: yesNo(row.utilities_included) === true,
  };
}

/**
 * Pairs each card with its table row. A row's `appfolio_id` pins it to a listing; rows
 * without one (or whose pinned listing was taken down) are matched by street, then unit
 * number, beds and rent — so a re-posted listing finds its row again on its own.
 */
function matchRows(cards: Card[], rows: Row[], ambiguous: string[]) {
  const live = new Set(cards.map((c) => c.lid));
  const matched = new Map<string, Row>();
  const used = new Set<Row>();
  for (const c of cards) {
    const row = rows.find((r) => r.appfolio_id === c.lid);
    if (row) {
      matched.set(c.lid, row);
      used.add(row);
    }
  }
  for (const c of cards) {
    if (matched.has(c.lid)) continue;
    const token = unitToken(c.unit);
    const scored = rows
      .filter((r) => !used.has(r) && r.appfolio_id !== "-" && (!r.appfolio_id || !live.has(r.appfolio_id)))
      .filter((r) => normStreet(r.address) === normStreet(c.street) && Number(r.beds) === c.beds)
      .filter((r) => !(token && unitToken(r.type) && unitToken(r.type) !== token))
      .map((r) => ({ r, score: (token && unitToken(r.type) === token ? 2 : 0) + (Number(r.rent) === c.rent ? 1 : 0) }))
      .sort((a, b) => b.score - a.score);
    if (!scored.length) continue;
    if (scored[1] && scored[1].score === scored[0].score)
      ambiguous.push(`${c.street}: ${scored.length} identical rows — guessed ${rowLabel(scored[0].r)}; pin it with appfolio_id ${c.lid}`);
    matched.set(c.lid, scored[0].r);
    used.add(scored[0].r);
  }
  return { matched, used };
}

// ── sync ─────────────────────────────────────────────────────────────────────

export async function syncFromTvd({ contact, previous = [], detail: getDetail = loadDetail }: SyncOptions): Promise<SyncResult> {
  const report: SyncReport = {
    posted: 0,
    notPosted: [],
    direct: [],
    takenDown: [],
    added: [],
    notOnList: [],
    overridden: [],
    occupancyMissing: [],
    ambiguous: [],
    detailFailures: [],
  };
  const rows = loadTable();
  const directs = loadDirect();
  const locations = loadLocations();
  const { moveIn } = loadSettings();
  const [cards, markers] = await Promise.all([loadCards(), loadMarkers().catch(() => [])]);

  // AppFolio sometimes drops the street ("New Brunswick - Apt 1"); the listing copy names it.
  // Fill it in before matching, so the card can find its row.
  const prefetched = new Map<string, Detail | null>();
  await pool(
    cards.filter((c) => !/^\d/.test(c.street)),
    4,
    async (c) => {
      const detail = await getDetail(c.lid).catch(() => null);
      prefetched.set(c.lid, detail);
      const street = detail?.description?.match(STREET_IN_TEXT)?.[0] ?? previous.find((p) => p.appfolioId === c.lid)?.address;
      if (street) Object.assign(c, { street: tidyStreet(street), streetFromCopy: true });
    },
  );
  const { matched } = matchRows(cards, rows, report.ambiguous);

  const cardFor = new Map<Row, Card>();
  const fresh: Card[] = [];
  const cardLabel = (c: Card) => `${c.street}${c.unit ? `, ${c.unit}` : ""} — $${c.rent.toLocaleString("en-US")}`;
  for (const card of cards) {
    const row = matched.get(card.lid);
    if (row) cardFor.set(row, card);
    else if (isNewListing(card)) fresh.push(card);
    else report.notOnList.push(cardLabel(card));
  }
  report.posted = cardFor.size;

  // Only fetch detail pages for units on the list and the new listings joining it.
  const listed = [...cardFor.values(), ...fresh];
  const loaded = await pool(listed, 4, async (c) =>
    prefetched.get(c.lid) ??
    getDetail(c.lid).catch((err: Error) => {
      report.detailFailures.push(`${c.street}${c.unit ? `, ${c.unit}` : ""}: ${err.message}`);
      return null;
    }),
  );
  const details = new Map(listed.map((c, i) => [c.lid, loaded[i]]));

  // New listings join as rows of their own, with blank amenities (shown as unknown, not "No").
  const autoRows = new Set<Row>();
  for (const card of fresh) {
    if (!/^\d/.test(card.street)) {
      report.notOnList.push(`${cardLabel(card)} (no street address on the listing)`);
      continue;
    }
    const address = card.street;
    const token = unitToken(card.unit);
    const twin = rows.find((r) => normStreet(r.address) === normStreet(address) && unitToken(r.type) === token);
    if (twin) {
      report.ambiguous.push(`${address}${card.unit ? `, ${card.unit}` : ""}: new listing looks like ${rowLabel(twin)} but doesn't match it — pin it with appfolio_id ${card.lid}`);
      continue;
    }
    const row: Row = {
      address,
      // No unit number doesn't mean a house — tvdhousing.com leaves it off apartments too — so it isn't
      // called one (or listed under Whole houses) until the table says so.
      type: card.unit ?? "",
      beds: String(card.beds),
      baths: String(card.baths),
      rent: String(card.rent),
      appfolio_id: card.lid,
    };
    autoRows.add(row);
    cardFor.set(row, card);
    report.added.push(`${address}${card.unit ? `, ${card.unit}` : ""} — $${card.rent.toLocaleString("en-US")}`);
  }

  const prevById = new Map(previous.map((p) => [p.id, p]));
  const phone = contact.phone.replace(/^\((\d{3})\) /, "$1-");
  const ids = new Set<string>();

  const rentals: Rental[] = [];
  for (const row of [...rows, ...autoRows]) {
    const card = cardFor.get(row);
    const isHouse = /^house$/i.test(row.type);
    const unit = isHouse ? null : row.type || null;
    const label = unit ? `${row.address}, ${unit}` : row.address;

    let id = slugify(label);
    if (ids.has(id)) id = `${id}-${ids.size}`;
    ids.add(id);

    const prev = prevById.get(id);
    // Not on tvdhousing.com: not available, so not on RUEasy — unless it's listed directly and has
    // never been posted. (Listed before means pinned in the table or live at the last saved sync.)
    const direct = directFor(directs, row);
    const wasListed = (Boolean(row.appfolio_id) && row.appfolio_id !== "-") || Boolean(prev?.appfolioId);
    if (!card && (wasListed || !direct)) {
      (wasListed ? report.takenDown : report.notPosted).push(label);
      continue;
    }
    const detail = card ? (details.get(card.lid) ?? null) : null;
    // If this listing's detail page failed to load, keep what the last sync got from it.
    const stale = card && !detail && prev?.appfolioId === card.lid ? prev : null;

    const beds = card?.beds ?? Number(row.beds);
    const rent = card?.rent ?? Number(row.rent);
    const tableLegal = Number(row.legal_occ) || null;
    const siteLegal = detail?.legalFor ?? (stale?.occupancyListed ? stale.legalOccupancy : null);
    const legalOccupancy = siteLegal ?? tableLegal ?? Math.max(1, beds);

    if (siteLegal == null && tableLegal == null) report.occupancyMissing.push(label);
    if (!card) report.direct.push(label);
    else {
      const diff = (what: string, site: string | number, table: string | number) =>
        String(site) !== String(table) && report.overridden.push(`${label} — ${what}: site ${site}, table ${table}`);
      diff("rent", card.rent, Number(row.rent));
      diff("beds", card.beds, Number(row.beds));
      diff("baths", card.baths, Number(row.baths));
      if (siteLegal != null && tableLegal != null) diff("legal occupancy", siteLegal, tableLegal);
      const tablePets = petsFromTable(row.pets ?? "");
      if (detail?.pets && tablePets && petsText(detail.pets) !== petsText(tablePets))
        report.overridden.push(`${label} — pets: site ${petsText(detail.pets)}, table "${row.pets}"`);
    }

    // A listing without a usable AppFolio pin borrows its building's from another listing at the same
    // address — including listings AppFolio posted without a street (their pin is just "New Brunswick").
    const street = normStreet(row.address);
    const marker =
      (card && !card.streetFromCopy && markers.find((m) => m.lid === card.lid)) ||
      markers.find((m) => m.lid === cards.find((c) => !c.streetFromCopy && normStreet(c.street) === street)?.lid) ||
      markers.find((m) => m.street === street);

    const synced = detail?.description ?? stale?.description ?? null;
    // RUEasy routes inquiries to its own contact, not the office line in the AppFolio copy.
    const description = synced
      ? synced.replace(OLD_PHONE, phone).replace(OLD_EMAIL, contact.email)
      : (direct?.description?.replaceAll("{phone}", phone).replaceAll("{email}", contact.email) ?? null);
    rentals.push({
      id,
      address: row.address,
      unit,
      propertyType: isHouse ? "house" : "apartment",
      luxury: yesNo(row.luxury ?? "") === true,
      town: "New Brunswick",
      state: "NJ",
      zip: card?.zip ?? direct?.zip ?? "08901",
      beds,
      baths: card?.baths ?? Number(row.baths),
      legalOccupancy,
      occupancyListed: siteLegal != null || tableLegal != null,
      rent,
      perPerson: Math.round(rent / legalOccupancy),
      amenities: amenitiesFrom(row),
      pets: detail?.pets ?? stale?.pets ?? petsFromTable(row.pets ?? ""),
      available: direct?.available ?? moveIn ?? card?.available ?? null,
      lat: marker?.lat ?? locations[row.address]?.[0] ?? prev?.lat ?? null,
      lng: marker?.lng ?? locations[row.address]?.[1] ?? prev?.lng ?? null,
      photos: detail?.photos ?? stale?.photos ?? (card ? [] : (direct?.photos ?? [])),
      videoId: detail?.videoId ?? stale?.videoId ?? (card ? null : (direct?.videoId ?? null)),
      tours: direct?.tours ?? [],
      description,
      deposit: detail?.deposit ?? stale?.deposit ?? null,
      appfolioId: card?.lid ?? null,
      direct: !card && Boolean(direct),
      furnished: direct?.furnished ?? false,
    });
  }

  return { syncedAt: new Date().toISOString(), rentals, report };
}
