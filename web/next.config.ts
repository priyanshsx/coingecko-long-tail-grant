import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The reference set and study are read from disk at request time
  outputFileTracingIncludes: {
    "/api/**/*": ["./data/**/*"],
    "/token/**/*": ["./data/**/*"],
    "/wallet/**/*": ["./data/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
