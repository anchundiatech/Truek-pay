import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Los metadatos van siempre en <head>, para cualquier crawler (Telegram
  // incluido, que no está en la lista por defecto de Next).
  htmlLimitedBots: /.*/,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      { source: "/", destination: "/dashboard", permanent: false },
      { source: "/configuracion", destination: "/profile", permanent: false },
    ];
  },
};

export default nextConfig;
