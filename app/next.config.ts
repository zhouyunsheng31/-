import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sharp 是原生依赖，必须留给运行时的 node_modules，不能被打包进 bundle
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
