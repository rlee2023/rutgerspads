import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The listings sync reads these at runtime, so they ship with the server bundle.
  outputFileTracingIncludes: {
    "/**": ["./data/units.tsv", "./data/direct.json", "./data/locations.json", "./data/settings.json"],
  },
  // Pages re-render every 5 minutes while people browse; after a quiet stretch, never serve
  // a page older than 6 hours — re-render it first so taken-down listings don't linger.
  expireTime: 6 * 60 * 60,
};

export default nextConfig;
