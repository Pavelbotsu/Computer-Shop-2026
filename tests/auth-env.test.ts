import { describe, expect, it } from "vitest";
import { AuthEnvError, readAuthEnv } from "@/lib/auth-env";

const valid = {
  BETTER_AUTH_SECRET: "q8Zr2vN0x5LkP1sT7yWcE4hJ9mA3dF6gB",
  BETTER_AUTH_URL: "http://localhost:3000",
  GITHUB_CLIENT_ID: "Ov23liExampleClientId",
  GITHUB_CLIENT_SECRET: "0123456789abcdef0123456789abcdef01234567",
};

function problems(env: Record<string, string | undefined>): string[] {
  try {
    readAuthEnv(env);
  } catch (error) {
    expect(error).toBeInstanceOf(AuthEnvError);
    return [...(error as AuthEnvError).problems];
  }
  return [];
}

describe("readAuthEnv", () => {
  it("returns the validated settings", () => {
    expect(readAuthEnv(valid)).toEqual({
      secret: valid.BETTER_AUTH_SECRET,
      baseURL: "http://localhost:3000",
      github: { clientId: valid.GITHUB_CLIENT_ID, clientSecret: valid.GITHUB_CLIENT_SECRET },
    });
  });

  it("lists every missing variable at once", () => {
    expect(problems({})).toEqual([
      "BETTER_AUTH_SECRET is not set",
      "BETTER_AUTH_URL is not set",
      "GITHUB_CLIENT_ID is not set",
      "GITHUB_CLIENT_SECRET is not set",
    ]);
  });

  it("treats whitespace-only values as missing", () => {
    expect(problems({ ...valid, GITHUB_CLIENT_SECRET: "   " })).toEqual(["GITHUB_CLIENT_SECRET is not set"]);
  });

  it("rejects a short or low-entropy secret", () => {
    expect(problems({ ...valid, BETTER_AUTH_SECRET: "short" })[0]).toContain("at least 32");
    expect(problems({ ...valid, BETTER_AUTH_SECRET: "a".repeat(40) })[0]).toContain("low-entropy");
  });

  it("requires the base URL to be an http(s) origin", () => {
    // Without a scheme "localhost:" is parsed as the protocol - not an http(s) origin.
    expect(problems({ ...valid, BETTER_AUTH_URL: "localhost:3000" })).toContain("BETTER_AUTH_URL must use http or https");
    expect(problems({ ...valid, BETTER_AUTH_URL: "ftp://localhost" })[0]).toContain("http or https");
    expect(problems({ ...valid, BETTER_AUTH_URL: "http://localhost:3000/api/auth" })[0]).toContain("origin only");
    expect(readAuthEnv({ ...valid, BETTER_AUTH_URL: "http://localhost:3000/" }).baseURL).toBe("http://localhost:3000");
  });

  it("refuses NEXT_PUBLIC_ copies of secrets", () => {
    expect(problems({ ...valid, NEXT_PUBLIC_GITHUB_CLIENT_SECRET: "x" })[0]).toContain("NEXT_PUBLIC_");
  });
});
