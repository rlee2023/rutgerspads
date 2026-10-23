import type { NextConfig } from "next";

/** The site's one address; the others send visitors (and search engines) here, path and all. */
const HOME = "rurenteasy.co";
// rueasy.vercel.app joins this list once rurenteasy.co resolves (its DNS was still propagating).
const OLD_HOSTS = ["www.rurenteasy.co"];

const nextConfig: NextConfig = {
  // The listings sync reads these at runtime, so they ship with the server bundle.
  outputFileTracingIncludes: {
    "/**": ["./data/units.tsv", "./data/direct.json", "./data/locations.json", "./data/settings.json"],
  },
  // Pages re-render every 5 minutes while people browse; after a quiet stretch, never serve
  // a page older than 6 hours — re-render it first so taken-down listings don't linger.
  expireTime: 6 * 60 * 60,
  // 115 Central Ave was listed as 119 Central Ave until the October 2026 table; keep old links working.
  async redirects() {
    return [
      ...OLD_HOSTS.map((host) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `https://${HOME}/:path*`,
        permanent: true,
      })),
      { source: "/rental/119-central-ave-:unit", destination: "/rental/115-central-ave-:unit", permanent: true },
    ];
  },
};

export default nextConfig;
