import { execSync } from "node:child_process";
import type { NextConfig } from "next";

// Commit of this build (Lab 10), shown in the footer and returned by /api/health.
function commitSha(): string {
  const fromCi = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
  if (fromCi) return fromCi;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "unknown";
  }
}

const nextConfig: NextConfig = {
  env: { APP_COMMIT_SHA: commitSha() },
  images: {
    // GitHub avatars of signed-in users (Lab 09), shown through next/image.
    remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com" }],
  },
};

export default nextConfig;
