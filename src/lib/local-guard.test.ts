import { describe, expect, it } from "vitest";
import { isLocalRequest } from "./local-guard";

const h = (o: Record<string, string>) => new Headers(o);

describe("isLocalRequest", () => {
  it("accepts 127.0.0.1", () => expect(isLocalRequest(h({ host: "127.0.0.1" }))).toBe(true));
  it("accepts 127.0.0.1 with port", () => expect(isLocalRequest(h({ host: "127.0.0.1:3000" }))).toBe(true));
  it("accepts localhost:3000", () => expect(isLocalRequest(h({ host: "localhost:3000" }))).toBe(true));
  it("rejects other hosts", () => expect(isLocalRequest(h({ host: "evil.com" }))).toBe(false));
  it("rejects look-alike hosts", () => expect(isLocalRequest(h({ host: "localhost.evil.com" }))).toBe(false));
  it("rejects missing host", () => expect(isLocalRequest(h({}))).toBe(false));
  it("rejects a remote x-forwarded-for", () =>
    expect(isLocalRequest(h({ host: "127.0.0.1:3000", "x-forwarded-for": "1.2.3.4" }))).toBe(false));
  it("rejects a list that includes a remote address", () =>
    expect(isLocalRequest(h({ host: "127.0.0.1:3000", "x-forwarded-for": "1.2.3.4, 127.0.0.1" }))).toBe(false));
  it("rejects a remote x-real-ip", () =>
    expect(isLocalRequest(h({ host: "localhost", "x-real-ip": "10.0.0.5" }))).toBe(false));
  it("accepts the loopback address Next sets for local callers", () =>
    expect(isLocalRequest(h({ host: "127.0.0.1:3000", "x-forwarded-for": "::ffff:127.0.0.1" }))).toBe(true));
  it("accepts IPv6 loopback", () =>
    expect(isLocalRequest(h({ host: "localhost:3000", "x-forwarded-for": "::1" }))).toBe(true));
});

describe("isLocalRequest against cross-site browser requests", () => {
  const host = "127.0.0.1:3000";
  it("rejects a request a remote page sent through the browser", () => {
    expect(isLocalRequest(h({ host, origin: "https://evil.com", "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isLocalRequest(h({ host, "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isLocalRequest(h({ host, origin: "https://evil.com" }))).toBe(false);
    expect(isLocalRequest(h({ host, origin: "null" }))).toBe(false);
  });
  it("rejects another local site on a different port", () => {
    expect(isLocalRequest(h({ host, origin: "http://localhost:5173", "sec-fetch-site": "same-site" }))).toBe(false);
    expect(isLocalRequest(h({ host, origin: "http://127.0.0.1:5173" }))).toBe(false);
  });
  it("accepts the app calling itself, direct navigation, and non-browser clients", () => {
    expect(isLocalRequest(h({ host, origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isLocalRequest(h({ host, "sec-fetch-site": "none" }))).toBe(true);
    expect(isLocalRequest(h({ host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(true);
    expect(isLocalRequest(h({ host }))).toBe(true);
  });
});
