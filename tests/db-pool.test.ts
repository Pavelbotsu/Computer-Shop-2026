// Lab 10: the pg pool limit for serverless instances is explicit and validated.
import { describe, expect, it } from "vitest";
import { poolMaxFromEnv } from "@/lib/db";

describe("DATABASE_POOL_MAX", () => {
  it("defaults to a small pool when unset or empty", () => {
    expect(poolMaxFromEnv(undefined)).toBe(5);
    expect(poolMaxFromEnv("  ")).toBe(5);
  });

  it.each([["1", 1], ["3", 3], ["20", 20]])("accepts %s", (raw, expected) => {
    expect(poolMaxFromEnv(raw)).toBe(expected);
  });

  it.each(["0", "-1", "21", "2.5", "abc", "1e1"])("rejects %s instead of guessing", (raw) => {
    expect(() => poolMaxFromEnv(raw)).toThrow("DATABASE_POOL_MAX");
  });
});
