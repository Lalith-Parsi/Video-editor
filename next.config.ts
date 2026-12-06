import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      // Public editor profiles live at /@handle; the route is /e/[handle].
      { source: "/@:handle", destination: "/e/:handle" },
    ];
  },
};

export default nextConfig;
