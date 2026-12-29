import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["node:sqlite", "unpdf", "pdf-lib"],
  outputFileTracingIncludes: {
    "/**": ["./src/db/pyq-corpus.json.gz"],
  },
  outputFileTracingExcludes: {
    "/**": ["./JEE-Mains-Complete-Vault/**", "./data/**", "./data-archive/**"],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || [];
      if (Array.isArray(config.externals)) {
        config.externals.push("node:sqlite");
      }
    }
    return config;
  },
};

export default nextConfig;
