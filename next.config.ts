import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // GitHub avatars of signed-in users (Lab 09), shown through next/image.
    remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com" }],
  },
};

export default nextConfig;
