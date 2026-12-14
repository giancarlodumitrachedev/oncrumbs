import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  agentRules: false,
  allowedDevOrigins: ["10.224.3.87"],
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
