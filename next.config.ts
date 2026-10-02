import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The listings sync reads units.tsv at runtime, so it has to ship with the server bundle.
  outputFileTracingIncludes: {
    "/**": ["./data/units.tsv"],
  },
};

export default nextConfig;
