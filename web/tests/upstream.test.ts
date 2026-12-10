import { afterEach, describe, expect, it, vi } from "vitest";
import { env, failure, UpstreamBusy, UpstreamConfig, UpstreamError } from "../lib/server/upstream";

// A missing or rejected key must never read as "busy" (2026-12-10: a teammate's
// local run said "busy, try again" when its Helius key was the problem)
describe("upstream error responses", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("busy stays busy (503)", async () => {
    const r = failure(new UpstreamBusy("x"), "t");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "busy, try again" });
  });

  it("a key problem says which variable (500), never its value", async () => {
    vi.stubEnv("HELIUS_API_KEY", "secret-value");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = failure(new UpstreamConfig("HELIUS_API_KEY was rejected by Helius (401)"), "t");
    expect(r.status).toBe(500);
    const body = await r.json();
    expect(body.error).toMatch(/^Server not configured: HELIUS_API_KEY/);
    expect(JSON.stringify(body)).not.toContain("secret-value");
    err.mockRestore();
  });

  it("other upstream failures are a generic 503", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = failure(new UpstreamError("Helius 500"), "t");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "lookup failed, try again" });
    err.mockRestore();
  });

  it("a missing or blank key is a config error", () => {
    vi.stubEnv("HELIUS_API_KEY", "  ");
    expect(() => env("HELIUS_API_KEY")).toThrow(UpstreamConfig);
  });
});
