import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { safeReturnPath } from "@/lib/return-path";

describe("safeReturnPath", () => {
  it.each([
    ["/basket", "/basket"],
    ["/product-list/5", "/product-list/5"],
    ["/product-list?type=gpu", "/product-list?type=gpu"],
    ["/order-history", "/order-history"],
    ["/", "/"],
  ])("keeps the known path %s", (raw, expected) => {
    expect(safeReturnPath(raw)).toBe(expected);
  });

  it.each([
    "https://evil.example/basket",
    "//evil.example/basket",
    "/\\evil.example",
    "javascript:alert(1)",
    "/admin",
    "/basketball",
    "",
    null,
    42,
    "/basket\u0000",
    `/${"a".repeat(300)}`,
  ])("falls back to /basket for %j", (raw) => {
    expect(safeReturnPath(raw)).toBe("/basket");
  });
});

/** Every source file of the application (not tests, not generated code). */
function appSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "generated" ? [] : appSources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("test session mechanism is not part of the application", () => {
  it("no application module imports testUtils or the test auth instance", () => {
    const offenders = [...appSources("app"), ...appSources("lib"), ...appSources("components"), "auth.ts"].filter((file) =>
      /testUtils|test-auth|better-auth\/test/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("the runtime auth config keeps CSRF/origin checks and the cookie cache as required", () => {
    const sources = ["lib/auth.ts", "lib/auth-options.ts"].map((file) => readFileSync(file, "utf8")).join("\n");
    expect(sources).not.toMatch(/disableCSRFCheck\s*:\s*true|disableOriginCheck\s*:\s*true/);
    expect(sources).toMatch(/cookieCache:\s*\{\s*enabled:\s*false\s*\}/);
  });
});
