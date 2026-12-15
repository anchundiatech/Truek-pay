import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // El SDK de Orca lee un .wasm desde disco: Node debe cargarlo sin empaquetar.
  serverExternalPackages: ["@orca-so/whirlpools"],
  // Los crawlers reciben los metadatos en <head>: la lista por defecto de Next
  // más Telegram. Con /.*/ también los navegadores, y /c/[slug] no lograba
  // generar su parte estática.
  htmlLimitedBots:
    /[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot/i,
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
      { source: "/configuracion", destination: "/profile", permanent: false },
    ];
  },
};

export default nextConfig;
