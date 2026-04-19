import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["192.168.68.54"],
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
