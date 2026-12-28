import { describe, expect, it } from "vitest";
import { isRouteFile, requireFiles, toPosix } from "./scan";

describe("guardrail scan helpers", () => {
  it("normalizes Windows backslashes to forward slashes", () => {
    expect(toPosix("src\\app\\api\\health\\route.ts")).toBe("src/app/api/health/route.ts");
    expect(toPosix("src/app/api/health/route.ts")).toBe("src/app/api/health/route.ts");
  });

  it("matches route files on both Windows and POSIX paths", () => {
    expect(isRouteFile("C:\\repo\\src\\app\\api\\health\\route.ts")).toBe(true);
    expect(isRouteFile("C:\\repo\\src\\app\\api\\health\\route.tsx")).toBe(true);
    expect(isRouteFile("/repo/src/app/api/health/route.ts")).toBe(true);
    expect(isRouteFile("C:\\repo\\src\\app\\api\\health\\route.test.ts")).toBe(false);
    expect(isRouteFile("C:\\repo\\src\\app\\api\\health\\helpers.ts")).toBe(false);
  });

  it("throws when a guardrail scan finds no files", () => {
    expect(() => requireFiles([], "route file")).toThrow(/Expected at least one route file, found 0/);
    expect(requireFiles(["src/app/api/health/route.ts"], "route file")).toEqual(["src/app/api/health/route.ts"]);
  });
});
