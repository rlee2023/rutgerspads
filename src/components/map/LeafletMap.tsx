"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CAMPUS_POINTS, bedsLabel, fullAddress, mediumPhoto, plural, usd, type Rental } from "@/lib/rentals";
import { headcount, perPerson, type SplitBasis } from "@/lib/singles";

export interface LeafletMapProps {
  rentals: Rental[];
  activeId?: string | null;
  onHover?: (id: string | null) => void;
  priceMode?: "pp" | "total";
  basis?: SplitBasis;
  showCampus?: boolean;
  zoom?: number;
}

// OSM's standard tiles are fine for light traffic; set NEXT_PUBLIC_MAP_TILE_URL to a keyed provider for production.
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function fitView(map: L.Map, { pts, zoom }: { pts: L.LatLng[]; zoom?: number }) {
  const size = map.getSize();
  if (!pts.length || !size.x || !size.y) return;
  if (zoom && pts.length === 1) map.setView(pts[0], zoom);
  else map.fitBounds(L.latLngBounds(pts).pad(0.12), { maxZoom: 16 });
}

/**
 * Price pills only fit when buildings are far enough apart on screen. When any two
 * would overlap, the map switches to dots (hovered/active pins still expand to pills).
 */
function syncCrowding(map: L.Map, markers: { marker: L.Marker }[]) {
  const pts = markers.map(({ marker }) => map.latLngToContainerPoint(marker.getLatLng()));
  let crowded = false;
  for (let i = 0; i < pts.length && !crowded; i++)
    for (let j = i + 1; j < pts.length && !crowded; j++)
      crowded = Math.abs(pts[i].x - pts[j].x) < 90 && Math.abs(pts[i].y - pts[j].y) < 28;
  map.getContainer().classList.toggle("is-far", crowded);
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const NB_CENTER: L.LatLngTuple = [40.4995, -74.4525];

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
  if (units.length > 1) {
    const from = Math.min(...units.map((u) => (mode === "pp" ? perPerson(u, basis) : u.rent)));
    return `<div>${units.length} units <small>from ${usd(from)}</small></div>`;
  }
  const u = units[0];
  return mode === "pp" ? `<div>${usd(perPerson(u, basis))}<small>/pp</small></div>` : `<div>${usd(u.rent)}</div>`;
}

function popupHtml(units: Rental[], basis: SplitBasis) {
  const rows = units
    .map((u) => {
      const img = u.photos[0]
        ? `<img src="${esc(mediumPhoto(u.photos[0]))}" alt="" style="width:100%;height:100%;object-fit:cover" />`
        : `<div style="display:grid;place-items:center;height:100%;font-size:10px;color:#6b7079">No photos</div>`;
      return `<a href="/rental/${esc(u.id)}" data-nav style="display:flex;gap:10px;padding:10px 12px;text-decoration:none;color:inherit;border-top:1px solid #e3e5e9">
        <div style="flex:none;width:64px;height:52px;border-radius:6px;overflow:hidden;background:#f5f6f8">${img}</div>
        <div style="min-width:0">
          <div style="font-weight:600;font-size:13px;color:#16181d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(fullAddress(u))}</div>
          <div style="font-size:13px;margin-top:2px"><b>${usd(u.rent)}</b> <span style="color:#cc0033;font-weight:600">${usd(perPerson(u, basis))}/pp</span></div>
          <div style="font-size:12px;color:#6b7079;margin-top:1px">${bedsLabel(u.beds)} · ${u.baths} ba${basis === "singles" ? ` · ${plural(headcount(u, basis), "single")}` : u.occupancyListed ? ` · Fits ${u.legalOccupancy}` : ""}</div>
        </div>
      </a>`;
    })
    .join("");
  const cover = units[0].photos[0];
  const header = cover
    ? `<div style="height:110px;background:#f5f6f8"><img src="${esc(mediumPhoto(cover))}" alt="" style="width:100%;height:100%;object-fit:cover" /></div>`
    : "";
  return `${header}<div style="max-height:260px;overflow:auto">${rows}</div>`;
}

export default function LeafletMap({
  rentals,
  activeId = null,
  onHover,
  priceMode = "pp",
  basis = "shared",
  showCampus = false,
  zoom,
}: LeafletMapProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<{ marker: L.Marker; ids: string[] }[]>([]);
  const viewRef = useRef<{ pts: L.LatLng[]; zoom?: number }>({ pts: [] });
  const hoverRef = useRef(onHover);
  useEffect(() => {
    hoverRef.current = onHover;
  });

  const groups = useMemo(() => groupByBuilding(rentals), [rentals]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { center: NB_CENTER, zoom: 15, zoomControl: false, scrollWheelZoom: true });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION, maxZoom: 19 }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);

    map.on("zoomend", () => syncCrowding(map, markersRef.current));

    // Route popup links through the Next router instead of a full page load.
    map.on("popupopen", (e) => {
      e.popup
        .getElement()
        ?.querySelectorAll<HTMLAnchorElement>("a[data-nav]")
        .forEach((a) =>
          a.addEventListener("click", (ev) => {
            ev.preventDefault();
            router.push(a.getAttribute("href")!);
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
  }, [router]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    markersRef.current = [];

    for (const units of groups) {
      const marker = L.marker([units[0].lat!, units[0].lng!], {
        icon: L.divIcon({ className: "rue-pin", html: pinHtml(units, priceMode, basis), iconSize: [0, 0] }),
        riseOnHover: true,
      });
      marker.bindPopup(popupHtml(units, basis), { offset: [0, -26], autoPanPadding: [24, 24] });
      marker.on("mouseover", () => hoverRef.current?.(units[0].id));
      marker.on("mouseout", () => hoverRef.current?.(null));
      marker.addTo(layer);
      markersRef.current.push({ marker, ids: units.map((u) => u.id) });
    }

    if (showCampus) {
      for (const p of CAMPUS_POINTS) {
        L.marker([p.lat, p.lng], {
          icon: L.divIcon({ className: "rue-pin is-campus", html: `<div>${esc(p.short)}</div>`, iconSize: [0, 0] }),
          interactive: false,
        }).addTo(layer);
      }
    }

    const pts = groups.map((g) => L.latLng(g[0].lat!, g[0].lng!));
    // On a listing page, frame the unit together with College Ave and the train station.
    if (showCampus) pts.push(...CAMPUS_POINTS.slice(0, 2).map((p) => L.latLng(p.lat, p.lng)));
    viewRef.current = { pts, zoom };
    fitView(map, viewRef.current);
    syncCrowding(map, markersRef.current);
  }, [groups, priceMode, basis, showCampus, zoom]);

  useEffect(() => {
    for (const { marker, ids } of markersRef.current) {
      const on = activeId != null && ids.includes(activeId);
      const el = marker.getElement();
      el?.classList.toggle("is-active", on);
      marker.setZIndexOffset(on ? 1000 : 0);
    }
  }, [activeId, groups]);

  return <div ref={containerRef} className="rue-map h-full w-full" />;
}
