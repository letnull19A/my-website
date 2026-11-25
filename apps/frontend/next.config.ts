import { withPayload } from "@payloadcms/next/withPayload";
import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // SSR-режим: Node-сервер (`next start`), Docker-образ на базе standalone.
  // Payload admin/REST живут в этом же Next-процессе (Local API).
  output: "standalone",
  experimental: {
    // Two root layouts ((site) and (payload)) need a dedicated global 404.
    globalNotFound: true,
  },
  // Monorepo: trace dependencies from the workspace root so the standalone
  // server includes hoisted node_modules and shared packages.
  outputFileTracingRoot: path.resolve(dirname, "../.."),
  images: {
    // Payload serves local uploads through /api/media/file/*; static site
    // assets keep their existing /images and /icons paths.
    localPatterns: [
      { pathname: "/api/media/file/**" },
      { pathname: "/images/**" },
      { pathname: "/icons/**" },
    ],
  },
  sassOptions: {
    // Современный SCSS API — @use / @forward, без legacy @import
    // includePaths позволяет писать `@use "variables"` вместо `@use "@/styles/variables"`
    includePaths: ["./src/styles", "./src"],
    silenceDeprecations: ["legacy-js-api", "import", "color-4-api"],
  },
  // Node-only parsers must stay outside the webpack bundle: they rely on
  // filesystem access and worker modules that Next cannot trace reliably.
  serverExternalPackages: ["unpdf", "mammoth", "@aws-sdk/client-s3"],
  webpack: (webpackConfig) => {
    // Payload ships ESM entry points that import `.js` specifiers pointing at
    // TypeScript sources in the monorepo. Mirror the official Payload template.
    webpackConfig.resolve.extensionAlias = {
      ".cjs": [".cts", ".cjs"],
      ".js": [".ts", ".tsx", ".js", ".jsx"],
      ".mjs": [".mts", ".mjs"],
    };

    return webpackConfig;
  },
  turbopack: {
    root: path.resolve(dirname, "../.."),
  },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
