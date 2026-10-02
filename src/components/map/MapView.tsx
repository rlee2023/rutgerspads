"use client";

import dynamic from "next/dynamic";
import type { LeafletMapProps } from "./LeafletMap";

// Leaflet touches `window` at import time, so it only ever loads in the browser.
const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-wash" />,
});

export default function MapView(props: LeafletMapProps) {
  return <LeafletMap {...props} />;
}
