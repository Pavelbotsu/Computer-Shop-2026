// Lab 10: function logs identify the failing operation without leaking credentials.
import { afterEach, describe, expect, it, vi } from "vitest";
import { describeError, logServerError, redact } from "@/lib/log";

const URL = "postgresql://shop_app:S3cr3t-Pa55@ep-x.eu-central-1.aws.neon.tech/shop?sslmode=verify-full";

afterEach(() => vi.restoreAllMocks());

describe("server error log", () => {
  it("removes connection strings and secret-looking pairs", () => {
    const text = redact(`connect to ${URL} failed; password=hunter2 cookie: abc.def`);
    expect(text).not.toContain("S3cr3t");
    expect(text).not.toContain("hunter2");
    expect(text).not.toContain("abc.def");
    expect(text).toContain("[redacted-url]");
  });

  it("keeps the error class and the driver code for diagnosis", () => {
    const error = Object.assign(new Error(`getaddrinfo ENOTFOUND for ${URL}`), { code: "ENOTFOUND" });
    expect(describeError(error)).toEqual({ name: "Error", code: "ENOTFOUND", message: "getaddrinfo ENOTFOUND for [redacted-url]" });
  });

  it("writes one JSON line with the operation and never the raw error object", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("boom"), { config: { connectionString: URL } });
    logServerError("cart.mutation", error);
    expect(spy).toHaveBeenCalledTimes(1);
    const line = spy.mock.calls[0][0] as string;
    expect(JSON.parse(line)).toEqual({ level: "error", operation: "cart.mutation", name: "Error", message: "boom" });
    expect(line).not.toContain("S3cr3t");
  });
});
