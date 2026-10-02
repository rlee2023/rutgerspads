import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The listings sync reads units.tsv at runtime, so it has to ship with the server bundle.
  outputFileTracingIncludes: {
    "/**": ["./data/units.tsv"],
  },
  // Pages re-render every 5 minutes while people browse; after a quiet stretch, never serve
  // a page older than 6 hours — re-render it first so taken-down listings don't linger.
  expireTime: 6 * 60 * 60,
};

export default nextConfig;
