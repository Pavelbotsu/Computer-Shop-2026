// Which commit is running (Lab 10). APP_COMMIT_SHA is inlined at build time by next.config.ts from
// VERCEL_GIT_COMMIT_SHA (Vercel Git build), GITHUB_SHA (GitHub Actions + `vercel build`) or
// `git rev-parse HEAD` (local build). The acceptance test compares it with the approved SHA.
export const COMMIT_SHA: string = process.env.APP_COMMIT_SHA ?? "unknown";
export const COMMIT_SHORT: string = /^[0-9a-f]{40}$/.test(COMMIT_SHA) ? COMMIT_SHA.slice(0, 7) : COMMIT_SHA;
