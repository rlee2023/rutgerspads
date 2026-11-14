"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "@maplibre/maplibre-gl-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as LibreMap } from "maplibre-gl";
import { iconSvg } from "@/components/Icon";
import {
  BUS_STOPS,
  BUS_WALK_MAX,
  CAMPUSES,
  bedsLabel,
  fullAddress,
  kindLabel,
  mediumPhoto,
  plural,
  usd,
  walkableBusStop,
  walkTo,
  type Place,
  type Rental,
} from "@/lib/rentals";
import { rentalHref } from "@/lib/filters";
import { UNIT_SPLIT, headcount, isSolo, splitRent, type Split } from "@/lib/singles";

/*
 * @maplibre/maplibre-gl-leaflet (0.1.4, the latest) redraws after every zoom animation and resize
 * one animation frame late, then reads `this._map` without checking the layer is still on a map.
 * If the map is torn down inside that frame (leaving /rentals mid-zoom, or React's dev double
 * mount), it throws "Cannot read properties of null (reading 'getZoom')". Its own `_update`
 * already bails once detached; give the deferred paths the same guard. Patched on the prototype
 * before any layer exists, so the listeners the bridge registers in onAdd pick these up.
 */
type BridgeLayer = {
  _map: L.Map | null;
  _glMap: (LibreMap & { _actualCanvas: HTMLElement }) | null;
  _resizeContainer(): void;
  _zoomEnd(): void;
};
const bridge = (L as unknown as { MaplibreGL: { prototype: Record<string, unknown> } }).MaplibreGL.prototype;
bridge._transitionEnd = function (this: BridgeLayer) {
  L.Util.requestAnimFrame(function (this: BridgeLayer) {
    const map = this._map;
    const gl = this._glMap;
    if (!map || !gl) return;
    const zoom = map.getZoom();
    const center = map.getCenter();
    const offset = map.latLngToContainerPoint(map.getBounds().getNorthWest());
    this._resizeContainer();
    L.DomUtil.setTransform(gl._actualCanvas, offset, 1);
    gl.once("moveend", () => this._zoomEnd());
    gl.jumpTo({ center, zoom: zoom - 1 });
  }, this);
};
const bridgeZoomEnd = bridge._zoomEnd as (this: BridgeLayer) => void;
bridge._zoomEnd = function (this: BridgeLayer) {
  if (this._map && this._glMap) bridgeZoomEnd.call(this);
};

export interface LeafletMapProps {
  rentals: Rental[];
  activeId?: string | null;
  onHover?: (id: string | null) => void;
  priceMode?: "pp" | "total";
  /** How rent is split per person; by the unit's own occupancy unless a group size is set. */
  split?: Split;
  /** Close matches shown alongside the results, drawn lighter. */
  nearIds?: ReadonlySet<string>;
  /** Places to connect to a single listing with walking lines (the listing page). */
  places?: { place: Place; walk: { minutes: number } }[];
  zoom?: number;
  /** Hover cards and click-through on pins. Off where the map shows a single listing. */
  previews?: boolean;
}

// Vector basemap from OpenFreeMap (its "Liberty" style: building footprints, clear streets): free,
// keyless, commercial use allowed. Swap with NEXT_PUBLIC_MAP_STYLE_URL.
const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";
const VECTOR_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';
// Fallback for devices without WebGL.
const RASTER_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const RASTER_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function webglSupported() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Calm the basemap so the price pins lead: a softer river, hospital and school grounds in the same quiet
 * neutral as everything else (the style paints them pink and yellow, which read as meaningful).
 * Campuses are named by labels instead of a tint, which OpenStreetMap only fills in on College Ave.
 */
function calmBasemap(lib: LibreMap) {
  if (lib.getLayer("water")) lib.setPaintProperty("water", "fill-color", "#cddfee");
  for (const id of ["landuse_hospital", "landuse_school"])
    if (lib.getLayer(id)) lib.setPaintProperty(id, "fill-color", "hsl(35, 12%, 92%)");
  // RutgersPads draws the Rutgers bus stops itself; the style's own bus icons would show each one twice.
  if (lib.getLayer("poi_transit")) lib.setFilter("poi_transit", ["match", ["get", "class"], ["airport", "rail"], true, false]);
}

function addBasemap(map: L.Map) {
  if (!webglSupported()) {
    map.getContainer().classList.add("is-raster");
    L.tileLayer(RASTER_URL, { attribution: RASTER_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    return;
  }
  const gl = L.maplibreGL({ style: STYLE_URL, attributionControl: false }).addTo(map);
  map.attributionControl.addAttribution(VECTOR_ATTRIBUTION);
  const lib = gl.getMaplibreMap();
  lib.on("load", () => calmBasemap(lib));
}

function placeIcon(place: Place) {
  const icon = place.kind === "bus" ? "bus" : place.kind === "train" ? "train" : "school";
  return L.divIcon({
    className: `rue-place is-${place.kind}`,
    html: `<div title="${esc(place.kind === "bus" ? `Rutgers bus stop: ${place.name}` : place.name)}"><span>${iconSvg(icon, 13, 2)}</span>${esc(place.label)}</div>`,
    iconSize: [0, 0],
  });
}

/** Dashed walking line from a listing to a stop, with the minutes at its midpoint. */
function drawWalk(layer: L.LayerGroup, from: L.LatLng, to: L.LatLng, minutes: number) {
  L.polyline([from, to], {
    color: "#16181d",
    weight: 2.5,
    opacity: 0.7,
    dashArray: "1 7",
    lineCap: "round",
    interactive: false,
  }).addTo(layer);
  L.marker(L.latLng((from.lat + to.lat) / 2, (from.lng + to.lng) / 2), {
    icon: L.divIcon({ className: "rue-walk", html: `<div>${iconSvg("walk", 12, 2)}${minutes} min</div>`, iconSize: [0, 0] }),
    interactive: false,
    zIndexOffset: 900,
  }).addTo(layer);
}

const NB_CENTER: L.LatLngTuple = [40.4995, -74.4525];
// Shared empty default: a fresh [] each render would rebuild every marker on every hover.
const NO_PLACES: NonNullable<LeafletMapProps["places"]> = [];
/** Bubbles sit above their address: ~26px tall plus a 7px tail. */
const BUBBLE_TOP = -36;
const CARD = { width: 372, height: 150 };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ellipsis = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis";

/** "$3.5K" — the compact rent StreetEasy uses on its map. */
const compact = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(1).replace(/\.0$/, "")}K` : `$${n}`);

/**
 * Most units sit in a few blocks around College Ave, and one far-off unit would zoom the
 * map out until every bubble piles up. Frame the main cluster; outliers are a scroll away.
 */
/** What the map frames: every point (`all`), or the main cluster plus anything in `keep`. */
type View = { pts: L.LatLng[]; keep?: L.LatLng[]; zoom?: number; all?: boolean };

function corePoints(pts: L.LatLng[]) {
  if (pts.length < 5) return pts;
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const center = L.latLng(median(pts.map((p) => p.lat)), median(pts.map((p) => p.lng)));
  const dist = pts.map((p) => center.distanceTo(p));
  const limit = Math.max(600, 2.5 * median(dist));
  const core = pts.filter((_, i) => dist[i] <= limit);
  return core.length >= pts.length * 0.6 ? core : pts;
}

function fitView(map: L.Map, { pts, keep = [], zoom, all }: View) {
  const size = map.getSize();
  if (!pts.length || !size.x || !size.y) return;
  if (zoom && pts.length === 1) return map.setView(pts[0], zoom);
  const core = all ? pts : [...corePoints(pts), ...keep];
  const bounds = L.latLngBounds(core);
  // On the search map people orient by the bus stops, so the view takes in the ones these homes walk
  // to — only those, so narrowing to Cook/Douglass zooms there instead of keeping College Ave in frame.
  // (A listing page frames only the places it connects to.)
  if (!all)
    for (const s of BUS_STOPS)
      if (core.some((p) => (walkTo({ lat: p.lat, lng: p.lng }, s)?.minutes ?? Infinity) <= BUS_WALK_MAX)) bounds.extend([s.lat, s.lng]);
  map.fitBounds(bounds.pad(0.1), { maxZoom: 17 });
}

/** Campus names, set where each campus's bus stops cluster, so the map reads as Rutgers at a glance. */
function campusLabels(layer: L.LayerGroup) {
  for (const c of CAMPUSES) {
    const stops = BUS_STOPS.filter((s) => (c.stops as readonly string[]).includes(s.id));
    if (!stops.length) continue;
    const lat = stops.reduce((sum, s) => sum + s.lat, 0) / stops.length;
    const lng = stops.reduce((sum, s) => sum + s.lng, 0) / stops.length;
    L.marker([lat, lng], {
      icon: L.divIcon({ className: "rue-campus-label", html: `<div>${esc(c.label)}</div>`, iconSize: [0, 0] }),
      interactive: false,
      zIndexOffset: -1000,
    }).addTo(layer);
  }
}

function groupByBuilding(rentals: Rental[]) {
  const groups = new Map<string, Rental[]>();
  for (const r of rentals) {
    if (r.lat == null || r.lng == null) continue;
    const key = `${r.lat.toFixed(5)},${r.lng.toFixed(5)}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()];
}

function pinHtml(units: Rental[], mode: "pp" | "total", split: Split) {
  if (units.length > 1) return `<div>${iconSvg("building", 13, 2)}<span>${units.length} units</span></div>`;
  const u = units[0];
  return mode === "pp" ? `<div>${usd(splitRent(u, split))}<small>/pp</small></div>` : `<div>${compact(u.rent)}</div>`;
}

/** Per-person rent for a preview, or nothing when one person pays it all. */
function ppLine(units: Rental[], split: Split, prefix = "") {
  if (isSolo(split)) return "";
  const pp = Math.min(...units.map((x) => splitRent(x, split)));
  const note = split.basis === "singles" ? "/person · own room" : "/person";
  return `<div style="font-size:13px;font-weight:600;color:#cc0033">${prefix}${usd(pp)}${note}</div>`;
}

/** "3 singles" or "Fits 6", after beds and baths. */
function fitsText(u: Rental, split: Split) {
  if (split.basis === "singles") return plural(headcount(u, split.basis), "single");
  return u.occupancyListed ? `Fits ${u.legalOccupancy}` : "";
}

const range = (values: number[], fmt: (n: number) => string) => {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`;
};

const fact = (icon: Parameters<typeof iconSvg>[0], text: string) =>
  `<span style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap">${iconSvg(icon, 14)}${text}</span>`;
const shortBeds = (n: number) => (n === 0 ? "Studio" : `${n} bd`);
const luxuryTag = `<span style="color:#9a7a2f;font-weight:700">Luxury</span> · `;
const divider = `<span style="width:1px;height:14px;background:#e3e5e9"></span>`;
/** Marks a preview whose listing has a video (or 360°) tour, the same way the cards do. */
const tourTag = (label: string) =>
  `<span style="position:absolute;left:6px;bottom:6px;display:inline-flex;align-items:center;gap:4px;padding:3px 7px 3px 3px;border-radius:999px;background:rgba(13,14,16,.68);color:#fff;font-size:10px;font-weight:700;letter-spacing:.02em"><span style="display:grid;place-items:center;width:14px;height:14px;border-radius:999px;background:#cc0033"><svg viewBox="0 0 24 24" width="8" height="8" fill="#fff" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5L8 5.5Z"/></svg></span>${label}</span>`;

/** StreetEasy-style preview: photo on the left, the essentials on the right. */
function cardHtml(units: Rental[], split: Split) {
  const u = units[0];
  const multi = units.length > 1;
  const cover = units.find((x) => x.photos[0])?.photos[0];
  const photo = cover
    ? `<img src="${esc(mediumPhoto(cover))}" alt="" style="width:100%;height:100%;object-fit:cover;display:block" />`
    : `<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#6b7079;font-size:11px;font-weight:500;text-align:center">${iconSvg("camera", 22, 1.5)}Photos<br/>coming soon</div>`;
  const tour = units.some((x) => x.videoId) ? tourTag("Video") : units.some((x) => x.tours.length) ? tourTag("360°") : "";
  const fits = fitsText(u, split);
  const bus = walkableBusStop(u);
  const busLine = bus ? `${iconSvg("bus", 12, 2)}${bus.minutes} min walk to ${esc(bus.stop.name)} bus stop` : "";

  const body = multi
    ? `<div style="font-size:12px;color:#6b7079">${units.every((x) => x.luxury) ? luxuryTag : ""}${units.length} units in this building</div>
       <div style="font-size:15px;font-weight:700;color:#16181d;margin-top:2px;${ellipsis}">${esc(u.address)}</div>
       <div style="margin-top:6px;font-size:17px;font-weight:700;color:#16181d">${range(units.map((x) => x.rent), usd)}<span style="font-size:13px;font-weight:500;color:#6b7079"> /mo</span></div>
       ${ppLine(units, split, "from ")}
       <div style="display:flex;align-items:center;gap:8px;margin-top:9px;font-size:12px;color:#3b3f47">
         ${fact("bed", `${range(units.map((x) => x.beds), String)} bd`)}${divider}${fact("building", plural(units.length, "unit"))}
       </div>
       <div style="margin-top:7px;font-size:11px;color:#6b7079;display:flex;align-items:center;gap:4px">${busLine || "Click to see all units"}</div>`
    : `<div style="font-size:12px;color:#6b7079">${u.luxury ? luxuryTag : ""}${kindLabel(u)} in ${esc(u.town)}</div>
       <div style="font-size:15px;font-weight:700;color:#16181d;margin-top:2px;${ellipsis}">${esc(fullAddress(u))}</div>
       <div style="margin-top:6px;font-size:17px;font-weight:700;color:#16181d">${usd(u.rent)}<span style="font-size:13px;font-weight:500;color:#6b7079"> /mo</span></div>
       ${ppLine(units, split)}
       <div style="display:flex;align-items:center;gap:8px;margin-top:9px;font-size:12px;color:#3b3f47">
         ${fact("bed", shortBeds(u.beds))}${divider}${fact("bath", `${u.baths} ba`)}${fits ? `${divider}${fact("users", fits)}` : ""}
       </div>
       <div style="margin-top:7px;font-size:11px;color:#6b7079;display:flex;align-items:center;gap:4px">${busLine}</div>`;

  return `<div class="rue-card"><div style="position:relative;flex:none;width:124px;background:#f5f6f8">${photo}${tour}</div><div style="min-width:0;flex:1;padding:12px 14px 12px">${body}</div></div>`;
}

/** The full unit list for a building (click a multi-unit bubble). */
function popupHtml(units: Rental[], split: Split) {
  const rows = units
    .map((u) => {
      const img = u.photos[0]
        ? `<img src="${esc(mediumPhoto(u.photos[0]))}" alt="" style="width:100%;height:100%;object-fit:cover" />`
        : `<div style="display:grid;place-items:center;height:100%;font-size:10px;color:#6b7079">Coming soon</div>`;
      return `<a href="${esc(rentalHref(u.id, split))}" data-nav style="display:flex;gap:10px;padding:10px 12px;text-decoration:none;color:inherit;border-top:1px solid #e3e5e9">
        <div style="flex:none;width:64px;height:52px;border-radius:6px;overflow:hidden;background:#f5f6f8">${img}</div>
        <div style="min-width:0">
          <div style="font-weight:600;font-size:13px;color:#16181d;${ellipsis}">${esc(fullAddress(u))}</div>
          <div style="font-size:13px;margin-top:2px"><b>${usd(u.rent)}</b>${isSolo(split) ? "" : ` <span style="color:#cc0033;font-weight:600">${usd(splitRent(u, split))}/pp</span>`}</div>
          <div style="font-size:12px;color:#6b7079;margin-top:1px">${bedsLabel(u.beds)} · ${u.baths} ba${fitsText(u, split) ? ` · ${fitsText(u, split)}` : ""}</div>
        </div>
      </a>`;
    })
    .join("");
  return `<div style="padding:10px 12px;font-size:13px;font-weight:700;color:#16181d">${units.length} units at ${esc(units[0].address)}</div><div style="max-height:280px;overflow:auto">${rows}</div>`;
}

type Rect = { x1: number; y1: number; x2: number; y2: number };

const grow = (r: Rect, d: number): Rect => ({ x1: r.x1 - d, y1: r.y1 - d, x2: r.x2 + d, y2: r.y2 + d });
const overlaps = (a: Rect, b: Rect) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/** Whether the segment a→b passes through r (Liang–Barsky clipping). */
function crosses(a: L.Point, b: L.Point, r: Rect) {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - r.x1], [dx, r.x2 - a.x], [-dy, a.y - r.y1], [dy, r.y2 - a.y]]) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      t0 = Math.max(t0, t);
    } else {
      if (t < t0) return false;
      t1 = Math.min(t1, t);
    }
  }
  return true;
}

/**
 * Place the preview card where it never covers the walk to the nearest bus stop — the dashed line,
 * its minutes, or the stop itself — and stays on-screen, preferring the side away from the stop.
 * Every side is tried, centered and slid along it (a slid card hides its arrow, which would point past the pin).
 */
function placeCard(map: L.Map, marker: L.Marker, tooltip: L.Tooltip, stop?: Place) {
  const p = map.latLngToContainerPoint(marker.getLatLng());
  const size = map.getSize();
  const el = tooltip.getElement();
  const w = el?.offsetWidth || CARD.width;
  const h = el?.offsetHeight || CARD.height;
  const s = stop ? map.latLngToContainerPoint([stop.lat, stop.lng]) : null;
  // The walk as drawn, minus the stretch under the pin's own bubble (every placement touches that).
  const leaves = s ? p.add(s.subtract(p).multiplyBy(Math.min(1, 28 / Math.max(1, p.distanceTo(s))))) : null;
  // The stop's chip: icon at the stop, its name running right (see .rue-place).
  const chip: Rect | null = s && stop ? { x1: s.x - 12, y1: s.y - 13, x2: s.x + 14 + stop.label.length * 6.6, y2: s.y + 13 } : null;

  // Where Leaflet puts the card for a direction and offset; its arrow adds 6px on the pin's side.
  const rectFor = (direction: L.Direction, offset: L.Point): Rect => {
    const x = p.x + offset.x;
    const y = p.y + offset.y;
    if (direction === "top") return { x1: x - w / 2, y1: y - 6 - h, x2: x + w / 2, y2: y - 6 };
    if (direction === "bottom") return { x1: x - w / 2, y1: y + 6, x2: x + w / 2, y2: y + 6 + h };
    if (direction === "right") return { x1: x + 6, y1: y - h / 2, x2: x + 6 + w, y2: y + h / 2 };
    return { x1: x - 6 - w, y1: y - h / 2, x2: x - 6, y2: y + h / 2 };
  };
  const offscreen = (r: Rect, m = 8) =>
    Math.max(0, m - r.x1) + Math.max(0, r.x2 - (size.x - m)) + Math.max(0, m - r.y1) + Math.max(0, r.y2 - (size.y - m));

  // Above and below slide sideways, left and right slide up and down — in steps, and also just far
  // enough to meet the map's edge — so some spot is usually both clear of the walk and fully on-screen.
  const sides: [L.Direction, L.Point][] = [
    ["top", L.point(0, BUBBLE_TOP - 4)],
    ["bottom", L.point(0, 8)],
    ["right", L.point(48, -20)],
    ["left", L.point(-48, -20)],
  ];
  const candidates = sides.flatMap(([direction, offset], order) => {
    const level = direction === "top" || direction === "bottom";
    const range = level ? w / 2 - 28 : h / 2 - 24;
    const r = rectFor(direction, offset);
    const toEdge = level
      ? Math.max(0, 8 - r.x1) - Math.max(0, r.x2 - (size.x - 8))
      : Math.max(0, 8 - r.y1) - Math.max(0, r.y2 - (size.y - 8));
    const shifts = [0, -range / 2, range / 2, -range, range, ...(Math.abs(toEdge) <= range ? [toEdge] : [])];
    return shifts.map((d) => ({ direction, offset: offset.add(level ? [d, 0] : [0, d]), order, slid: d !== 0 }));
  });

  const score = (c: (typeof candidates)[number]) => {
    const r = rectFor(c.direction, c.offset);
    const blocks = s && leaves ? crosses(leaves, s, grow(r, 6)) || (chip != null && overlaps(grow(r, 6), chip)) : false;
    const away = s ? Math.hypot((r.x1 + r.x2) / 2 - s.x, (r.y1 + r.y2) / 2 - s.y) / 100 : 0;
    return (blocks ? 1e6 : 0) + offscreen(r) * 1000 + (c.slid ? 10 : 0) + c.order - away;
  };
  const best = candidates.reduce((a, b) => (score(b) < score(a) ? b : a));

  tooltip.options.direction = best.direction;
  tooltip.options.offset = best.offset;
  tooltip.update();
  el?.classList.toggle("is-slid", best.slid);
}

export default function LeafletMap({
  rentals,
  activeId = null,
  onHover,
  priceMode = "pp",
  split = UNIT_SPLIT,
  nearIds,
  places = NO_PLACES,
  zoom,
  previews = true,
}: LeafletMapProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const routeRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<{ marker: L.Marker; ids: string[] }[]>([]);
  const viewRef = useRef<View>({ pts: [] });
  const hoverRef = useRef(onHover);
  const routerRef = useRef(router);
  useEffect(() => {
    hoverRef.current = onHover;
    routerRef.current = router;
  });

  const groups = useMemo(() => groupByBuilding(rentals), [rentals]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    // Quarter-step zooms let the cluster fill the frame instead of snapping a whole level out.
    const map = L.map(containerRef.current, {
      center: NB_CENTER,
      zoom: 15,
      zoomControl: false,
      scrollWheelZoom: true,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
    });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    addBasemap(map);
    routeRef.current = L.layerGroup().addTo(map);
    layerRef.current = L.layerGroup().addTo(map);

    // Route popup links through the Next router instead of a full page load.
    map.on("popupopen", (e) => {
      e.popup
        .getElement()
        ?.querySelectorAll<HTMLAnchorElement>("a[data-nav]")
        .forEach((a) =>
          a.addEventListener("click", (ev) => {
            ev.preventDefault();
            routerRef.current.push(a.getAttribute("href")!);
          }),
        );
    });

    mapRef.current = map;
    // The mobile map mounts hidden at 0×0; fit the view once it actually has a size.
    let wasEmpty = true;
    const ro = new ResizeObserver(([entry]) => {
      const empty = entry.contentRect.width === 0 || entry.contentRect.height === 0;
      map.invalidateSize();
      if (wasEmpty && !empty) fitView(map, viewRef.current);
      wasEmpty = empty;
    });
    ro.observe(containerRef.current);
    return () => {
      ro.disconnect();
      // Leaflet 1.9.4 finishes a zoom animation on a bare 250 ms timer that remove() doesn't cancel,
      // so leaving mid-zoom would run it against the removed map. Marking the zoom done makes it bail.
      (map as unknown as { _animatingZoom: boolean })._animatingZoom = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    markersRef.current = [];
    // Touch screens can't hover, so a tap shows the card (which links to the listing).
    const canHover = window.matchMedia("(hover: hover)").matches;

    for (const units of groups) {
      const marker = L.marker([units[0].lat!, units[0].lng!], {
        icon: L.divIcon({
          className: units.every((u) => nearIds?.has(u.id)) ? "rue-pin is-near" : "rue-pin",
          html: pinHtml(units, priceMode, split),
          iconSize: [0, 0],
        }),
        riseOnHover: true,
        interactive: previews,
      });

      if (previews) {
        const single = units.length === 1;
        if (!single) marker.bindPopup(popupHtml(units, split), { offset: [0, BUBBLE_TOP], autoPanPadding: [24, 24] });
        else if (canHover) marker.on("click", () => routerRef.current.push(rentalHref(units[0].id, split)));
        else
          marker.bindPopup(`<a href="${esc(rentalHref(units[0].id, split))}" data-nav style="text-decoration:none;color:inherit">${cardHtml(units, split)}</a>`, {
            offset: [0, BUBBLE_TOP],
            autoPanPadding: [16, 16],
            className: "rue-card-popup",
          });

        if (canHover) {
          marker.bindTooltip(cardHtml(units, split), { direction: "top", opacity: 1, className: "rue-tip" });
          marker.on("tooltipopen", (e) => {
            // The full unit list replaces the preview while it's open.
            if (marker.isPopupOpen()) marker.closeTooltip();
            else {
              // Every unit in a building shares its walk, which is drawn for whichever one is hovered.
              placeCard(map, marker, e.tooltip, walkableBusStop(units[0])?.stop);
            }
          });
          marker.on("popupopen", () => marker.closeTooltip());
        }
        marker.on("mouseover", () => hoverRef.current?.(units[0].id));
        marker.on("mouseout", () => hoverRef.current?.(null));
      }
      marker.addTo(layer);
      markersRef.current.push({ marker, ids: units.map((u) => u.id) });
    }

    // The Rutgers bus stops and campus names are always on the map; a listing page adds its station and walking lines.
    campusLabels(layer);
    const shown = new Map<string, Place>(BUS_STOPS.map((s) => [s.id, s]));
    for (const { place } of places) shown.set(place.id, place);
    for (const place of shown.values())
      L.marker([place.lat, place.lng], { icon: placeIcon(place), interactive: false, zIndexOffset: -500 }).addTo(layer);

    const route = routeRef.current!;
    route.clearLayers();
    const home = groups[0] && L.latLng(groups[0][0].lat!, groups[0][0].lng!);
    if (home) for (const { place, walk } of places) drawWalk(route, home, L.latLng(place.lat, place.lng), walk.minutes);

    const pts = groups.map((g) => L.latLng(g[0].lat!, g[0].lng!));
    // On a listing page, frame the unit together with the places it connects to.
    if (places.length) pts.push(...places.map(({ place }) => L.latLng(place.lat, place.lng)));
    // The results themselves are never trimmed as outliers — only close matches can be.
    const keep = groups.filter((g) => !g.every((u) => nearIds?.has(u.id))).map((g) => L.latLng(g[0].lat!, g[0].lng!));
    viewRef.current = { pts, keep: nearIds?.size ? keep : [], zoom, all: places.length > 0 };
    fitView(map, viewRef.current);
  }, [groups, priceMode, split, nearIds, places, zoom, previews]);

  // Highlight the active listing's bubble; hovering a card in the list also opens its preview,
  // and a dashed line shows the walk to its nearest bus stop (when that's a realistic walk).
  useEffect(() => {
    const route = routeRef.current;
    if (route && !places.length) {
      route.clearLayers();
      const active = activeId ? groups.flat().find((r) => r.id === activeId) : null;
      const bus = active && walkableBusStop(active);
      if (active && bus)
        drawWalk(route, L.latLng(active.lat!, active.lng!), L.latLng(bus.stop.lat, bus.stop.lng), bus.minutes);
    }
    for (const { marker, ids } of markersRef.current) {
      const on = activeId != null && ids.includes(activeId);
      marker.getElement()?.classList.toggle("is-active", on);
      marker.setZIndexOffset(on ? 1000 : 0);
      if (!previews || !marker.getTooltip()) continue;
      if (on && !marker.isPopupOpen()) marker.openTooltip();
      else if (!on) marker.closeTooltip();
    }
  }, [activeId, groups, previews, places]);

  return <div ref={containerRef} className="rue-map h-full w-full" />;
}
