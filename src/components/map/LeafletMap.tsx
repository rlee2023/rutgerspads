"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { iconSvg } from "@/components/Icon";
import {
  CAMPUS_POINTS,
  bedsLabel,
  fullAddress,
  kindLabel,
  mediumPhoto,
  plural,
  usd,
  walkToCollegeAve,
  type Rental,
} from "@/lib/rentals";
import { headcount, perPerson, type SplitBasis } from "@/lib/singles";

export interface LeafletMapProps {
  rentals: Rental[];
  activeId?: string | null;
  onHover?: (id: string | null) => void;
  priceMode?: "pp" | "total";
  basis?: SplitBasis;
  showCampus?: boolean;
  zoom?: number;
  /** Hover cards and click-through on pins. Off where the map shows a single listing. */
  previews?: boolean;
}

// OSM's standard tiles are fine for light traffic; set NEXT_PUBLIC_MAP_TILE_URL to a keyed provider for production.
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const NB_CENTER: L.LatLngTuple = [40.4995, -74.4525];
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
function corePoints(pts: L.LatLng[]) {
  if (pts.length < 5) return pts;
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const center = L.latLng(median(pts.map((p) => p.lat)), median(pts.map((p) => p.lng)));
  const dist = pts.map((p) => center.distanceTo(p));
  const limit = Math.max(600, 2.5 * median(dist));
  const core = pts.filter((_, i) => dist[i] <= limit);
  return core.length >= pts.length * 0.6 ? core : pts;
}

function fitView(map: L.Map, { pts, zoom, all }: { pts: L.LatLng[]; zoom?: number; all?: boolean }) {
  const size = map.getSize();
  if (!pts.length || !size.x || !size.y) return;
  if (zoom && pts.length === 1) map.setView(pts[0], zoom);
  else map.fitBounds(L.latLngBounds(all ? pts : corePoints(pts)).pad(0.1), { maxZoom: 17 });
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

function pinHtml(units: Rental[], mode: "pp" | "total", basis: SplitBasis) {
  if (units.length > 1) return `<div>${iconSvg("building", 13, 2)}<span>${units.length} units</span></div>`;
  const u = units[0];
  return mode === "pp" ? `<div>${usd(perPerson(u, basis))}<small>/pp</small></div>` : `<div>${compact(u.rent)}</div>`;
}

const range = (values: number[], fmt: (n: number) => string) => {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return lo === hi ? fmt(lo) : `${fmt(lo)}–${fmt(hi)}`;
};

const fact = (icon: Parameters<typeof iconSvg>[0], text: string) =>
  `<span style="display:inline-flex;align-items:center;gap:4px;white-space:nowrap">${iconSvg(icon, 14)}${text}</span>`;
const shortBeds = (n: number) => (n === 0 ? "Studio" : `${n} bd`);
const divider = `<span style="width:1px;height:14px;background:#e3e5e9"></span>`;

/** StreetEasy-style preview: photo on the left, the essentials on the right. */
function cardHtml(units: Rental[], basis: SplitBasis) {
  const u = units[0];
  const multi = units.length > 1;
  const cover = units.find((x) => x.photos[0])?.photos[0];
  const photo = cover
    ? `<img src="${esc(mediumPhoto(cover))}" alt="" style="width:100%;height:100%;object-fit:cover;display:block" />`
    : `<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#6b7079;font-size:11px;font-weight:500;text-align:center">${iconSvg("camera", 22, 1.5)}Photos<br/>coming soon</div>`;
  const pp = units.map((x) => perPerson(x, basis));
  const ppNote = basis === "singles" ? "/person · own room" : "/person";
  const walk = walkToCollegeAve(u);

  const body = multi
    ? `<div style="font-size:12px;color:#6b7079">${units.length} units in this building</div>
       <div style="font-size:15px;font-weight:700;color:#16181d;margin-top:2px;${ellipsis}">${esc(u.address)}</div>
       <div style="margin-top:6px;font-size:17px;font-weight:700;color:#16181d">${range(units.map((x) => x.rent), usd)}<span style="font-size:13px;font-weight:500;color:#6b7079"> /mo</span></div>
       <div style="font-size:13px;font-weight:600;color:#cc0033">from ${usd(Math.min(...pp))}${ppNote}</div>
       <div style="display:flex;align-items:center;gap:8px;margin-top:9px;font-size:12px;color:#3b3f47">
         ${fact("bed", `${range(units.map((x) => x.beds), String)} bd`)}${divider}${fact("building", plural(units.length, "unit"))}
       </div>
       <div style="margin-top:7px;font-size:11px;color:#6b7079">Click to see all units</div>`
    : `<div style="font-size:12px;color:#6b7079">${kindLabel(u)} in ${esc(u.town)}</div>
       <div style="font-size:15px;font-weight:700;color:#16181d;margin-top:2px;${ellipsis}">${esc(fullAddress(u))}</div>
       <div style="margin-top:6px;font-size:17px;font-weight:700;color:#16181d">${usd(u.rent)}<span style="font-size:13px;font-weight:500;color:#6b7079"> /mo</span></div>
       <div style="font-size:13px;font-weight:600;color:#cc0033">${usd(pp[0])}${ppNote}</div>
       <div style="display:flex;align-items:center;gap:8px;margin-top:9px;font-size:12px;color:#3b3f47">
         ${fact("bed", shortBeds(u.beds))}${divider}${fact("bath", `${u.baths} ba`)}${
           basis === "singles"
             ? `${divider}${fact("users", plural(headcount(u, basis), "single"))}`
             : u.occupancyListed
               ? `${divider}${fact("users", `Fits ${u.legalOccupancy}`)}`
               : ""
         }
       </div>
       <div style="margin-top:7px;font-size:11px;color:#6b7079">${
         u.appfolioId ? (walk != null ? `${walk} min walk to College Ave` : "") : "Listing coming soon"
       }</div>`;

  return `<div class="rue-card"><div style="flex:none;width:124px;background:#f5f6f8">${photo}</div><div style="min-width:0;flex:1;padding:12px 14px 12px">${body}</div></div>`;
}

/** The full unit list for a building (click a multi-unit bubble). */
function popupHtml(units: Rental[], basis: SplitBasis) {
  const rows = units
    .map((u) => {
      const img = u.photos[0]
        ? `<img src="${esc(mediumPhoto(u.photos[0]))}" alt="" style="width:100%;height:100%;object-fit:cover" />`
        : `<div style="display:grid;place-items:center;height:100%;font-size:10px;color:#6b7079">Coming soon</div>`;
      return `<a href="/rental/${esc(u.id)}" data-nav style="display:flex;gap:10px;padding:10px 12px;text-decoration:none;color:inherit;border-top:1px solid #e3e5e9">
        <div style="flex:none;width:64px;height:52px;border-radius:6px;overflow:hidden;background:#f5f6f8">${img}</div>
        <div style="min-width:0">
          <div style="font-weight:600;font-size:13px;color:#16181d;${ellipsis}">${esc(fullAddress(u))}</div>
          <div style="font-size:13px;margin-top:2px"><b>${usd(u.rent)}</b> <span style="color:#cc0033;font-weight:600">${usd(perPerson(u, basis))}/pp</span></div>
          <div style="font-size:12px;color:#6b7079;margin-top:1px">${bedsLabel(u.beds)} · ${u.baths} ba${basis === "singles" ? ` · ${plural(headcount(u, basis), "single")}` : u.occupancyListed ? ` · Fits ${u.legalOccupancy}` : ""}</div>
        </div>
      </a>`;
    })
    .join("");
  return `<div style="padding:10px 12px;font-size:13px;font-weight:700;color:#16181d">${units.length} units at ${esc(units[0].address)}</div><div style="max-height:280px;overflow:auto">${rows}</div>`;
}

/** Keep the preview card on-screen: above the bubble, or below / beside it near the map's edges. */
function placeCard(map: L.Map, marker: L.Marker, tooltip: L.Tooltip) {
  const p = map.latLngToContainerPoint(marker.getLatLng());
  const size = map.getSize();
  let direction: L.Direction = "top";
  let offset = L.point(0, BUBBLE_TOP - 4);
  if (p.y < CARD.height - BUBBLE_TOP + 16) [direction, offset] = ["bottom", L.point(0, 8)];
  if (p.x < CARD.width / 2 + 12) [direction, offset] = ["right", L.point(48, -20)];
  else if (p.x > size.x - CARD.width / 2 - 12) [direction, offset] = ["left", L.point(-48, -20)];
  tooltip.options.direction = direction;
  tooltip.options.offset = offset;
  tooltip.update();
}

export default function LeafletMap({
  rentals,
  activeId = null,
  onHover,
  priceMode = "pp",
  basis = "shared",
  showCampus = false,
  zoom,
  previews = true,
}: LeafletMapProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<{ marker: L.Marker; ids: string[] }[]>([]);
  const viewRef = useRef<{ pts: L.LatLng[]; zoom?: number; all?: boolean }>({ pts: [] });
  const hoverRef = useRef(onHover);
  const routerRef = useRef(router);
  useEffect(() => {
    hoverRef.current = onHover;
    routerRef.current = router;
  });

  const groups = useMemo(() => groupByBuilding(rentals), [rentals]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: NB_CENTER, zoom: 15, zoomControl: false, scrollWheelZoom: true });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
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
        icon: L.divIcon({ className: "rue-pin", html: pinHtml(units, priceMode, basis), iconSize: [0, 0] }),
        riseOnHover: true,
        interactive: previews,
      });

      if (previews) {
        const single = units.length === 1;
        if (!single) marker.bindPopup(popupHtml(units, basis), { offset: [0, BUBBLE_TOP], autoPanPadding: [24, 24] });
        else if (canHover) marker.on("click", () => routerRef.current.push(`/rental/${units[0].id}`));
        else
          marker.bindPopup(`<a href="/rental/${esc(units[0].id)}" data-nav style="text-decoration:none;color:inherit">${cardHtml(units, basis)}</a>`, {
            offset: [0, BUBBLE_TOP],
            autoPanPadding: [16, 16],
            className: "rue-card-popup",
          });

        if (canHover) {
          marker.bindTooltip(cardHtml(units, basis), { direction: "top", opacity: 1, className: "rue-tip" });
          marker.on("tooltipopen", (e) => {
            // The full unit list replaces the preview while it's open.
            if (marker.isPopupOpen()) marker.closeTooltip();
            else placeCard(map, marker, e.tooltip);
          });
          marker.on("popupopen", () => marker.closeTooltip());
        }
        marker.on("mouseover", () => hoverRef.current?.(units[0].id));
        marker.on("mouseout", () => hoverRef.current?.(null));
      }
      marker.addTo(layer);
      markersRef.current.push({ marker, ids: units.map((u) => u.id) });
    }

    if (showCampus) {
      for (const p of CAMPUS_POINTS) {
        L.marker([p.lat, p.lng], {
          icon: L.divIcon({
            className: "rue-pin is-campus",
            html: `<div>${iconSvg(p.id === "train" ? "train" : "school", 13, 2)}<span>${esc(p.short)}</span></div>`,
            iconSize: [0, 0],
          }),
          interactive: false,
        }).addTo(layer);
      }
    }

    const pts = groups.map((g) => L.latLng(g[0].lat!, g[0].lng!));
    // On a listing page, frame the unit together with College Ave and the train station.
    if (showCampus) pts.push(...CAMPUS_POINTS.slice(0, 2).map((p) => L.latLng(p.lat, p.lng)));
    viewRef.current = { pts, zoom, all: showCampus };
    fitView(map, viewRef.current);
  }, [groups, priceMode, basis, showCampus, zoom, previews]);

  // Highlight the active listing's bubble; hovering a card in the list also opens its preview.
  useEffect(() => {
    for (const { marker, ids } of markersRef.current) {
      const on = activeId != null && ids.includes(activeId);
      marker.getElement()?.classList.toggle("is-active", on);
      marker.setZIndexOffset(on ? 1000 : 0);
      if (!previews || !marker.getTooltip()) continue;
      if (on && !marker.isPopupOpen()) marker.openTooltip();
      else if (!on) marker.closeTooltip();
    }
  }, [activeId, groups, previews]);

  return <div ref={containerRef} className="rue-map h-full w-full" />;
}
