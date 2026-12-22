import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Paket native dijalankan di server Node, tidak dibundel webpack.
  serverExternalPackages: ["onnxruntime-node", "sharp", "bcryptjs", "@prisma/client"],
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
  typedRoutes: false,
};

export default nextConfig;
