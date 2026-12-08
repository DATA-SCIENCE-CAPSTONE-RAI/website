import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["node:sqlite"],
  // A hosted demo ships a copy of the results database and of the backend's option lists (both
  // gitignored; DEPLOY.md) with the build; without this, the server bundle leaves the files out.
  outputFileTracingIncludes: {
    "/": ["./data/results.sqlite"],
    "/api/export": ["./data/results.sqlite"],
    "/api/backend/[...path]": ["./data/backend-snapshot.json"],
  },
  // Ask search engines and other crawlers not to index or follow anything, downloads included: the
  // pages and the raw data export show evaluation prompts and model replies. With the robots meta
  // tag (app/layout.tsx) and public/robots.txt. A request only: it does not stop anyone with the link.
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] }];
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      config.externals.push("node:sqlite");
    }
    return config;
  },
};

export default nextConfig;
