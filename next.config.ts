import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Keep the Node-only local database drivers out of the Cloudflare bundle.
      const ext = Array.isArray(config.externals) ? config.externals : [config.externals].filter(Boolean);
      config.externals = [
        ...ext,
        ({ request }: { request?: string }, callback: (err?: unknown, result?: string) => void) => {
          if (request === "@electric-sql/pglite" || request === "pg") return callback(undefined, `commonjs ${request}`);
          callback();
        },
      ];
      config.resolve.alias = {
        ...config.resolve.alias,
        "@xrplf/isomorphic/ws": path.resolve(process.cwd(), "cf/xrpl-ws-browser.cjs"),
        "@xrplf/isomorphic/ripemd160": path.resolve(process.cwd(), "cf/xrpl-ripemd160-browser.cjs"),
        "@xrplf/isomorphic/sha256": path.resolve(process.cwd(), "cf/xrpl-sha256-browser.cjs"),
        "@xrplf/isomorphic/sha512": path.resolve(process.cwd(), "cf/xrpl-sha512-browser.cjs"),
      };
    }
    return config;
  },
};

export default nextConfig;
