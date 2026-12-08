// Authentication settings read from the environment (Lab 09). Pure and free of `server-only`, so the
// runtime config (lib/auth.ts), the CLI config (auth.ts) and the tests validate them the same way.
// None of these variables may carry the NEXT_PUBLIC_ prefix: they never reach the browser bundle.

export interface AuthEnv {
  /** BETTER_AUTH_SECRET - signs session cookies and encrypts OAuth state. */
  secret: string;
  /** BETTER_AUTH_URL - public base URL of the app; the GitHub callback is <baseURL>/api/auth/callback/github. */
  baseURL: string;
  github: {
    clientId: string;
    /** Server-only OAuth secret. */
    clientSecret: string;
  };
}

export class AuthEnvError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid authentication configuration:\n  - ${problems.join("\n  - ")}\nSee .env.example.`);
    this.name = "AuthEnvError";
  }
}

const MIN_SECRET_LENGTH = 32;

type EnvSource = Record<string, string | undefined>;

/**
 * Validates the variables instead of casting `process.env.X as string`: a missing or weak value stops
 * the configuration with a list of every problem, rather than failing later inside an OAuth redirect.
 */
export function readAuthEnv(env: EnvSource = process.env): AuthEnv {
  const problems: string[] = [];
  const value = (name: string) => {
    const raw = env[name]?.trim();
    if (!raw) problems.push(`${name} is not set`);
    return raw ?? "";
  };

  const secret = value("BETTER_AUTH_SECRET");
  if (secret && secret.length < MIN_SECRET_LENGTH) {
    problems.push(`BETTER_AUTH_SECRET must have at least ${MIN_SECRET_LENGTH} characters (e.g. openssl rand -base64 32)`);
  }
  if (secret && new Set(secret).size < 10) {
    problems.push("BETTER_AUTH_SECRET looks low-entropy; generate a random value");
  }

  const baseURL = value("BETTER_AUTH_URL");
  if (baseURL) {
    let url: URL | null = null;
    try {
      url = new URL(baseURL);
    } catch {
      problems.push(`BETTER_AUTH_URL is not a valid URL: "${baseURL}"`);
    }
    if (url && !["http:", "https:"].includes(url.protocol)) problems.push("BETTER_AUTH_URL must use http or https");
    if (url && (url.pathname !== "/" || url.search || url.hash)) {
      problems.push("BETTER_AUTH_URL must be the origin only, e.g. http://localhost:3000");
    }
  }

  const clientId = value("GITHUB_CLIENT_ID");
  const clientSecret = value("GITHUB_CLIENT_SECRET");

  for (const name of Object.keys(env)) {
    if (/^NEXT_PUBLIC_(BETTER_AUTH|GITHUB_CLIENT|DATABASE_URL)/.test(name)) {
      problems.push(`${name} must not use the NEXT_PUBLIC_ prefix - it would be sent to the browser`);
    }
  }

  if (problems.length > 0) throw new AuthEnvError(problems);
  return { secret, baseURL: baseURL.replace(/\/$/, ""), github: { clientId, clientSecret } };
}
