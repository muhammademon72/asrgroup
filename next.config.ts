import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Bundle .env.local + .env into the standalone output so the standalone
  // runtime (which does NOT auto-load .env files) can read the Turso
  // credentials. The postbuild copy script (scripts/copy-env-to-standalone.js)
  // is the primary mechanism; this is a belt-and-suspenders inclusion.
  experimental: {
    outputFileTracingIncludes: {
      "/": ["./.env.local", "./.env"],
    },
  },
};

export default nextConfig;
