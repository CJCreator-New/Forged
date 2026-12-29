import { describe, expect, it } from "vitest";
import { systemTheme } from "./nav";

function securityError() {
  return new Error("The operation is insecure.");
}

describe("systemTheme", () => {
  it("returns the stored theme when localStorage is available", () => {
    expect(systemTheme({ localStorage: { getItem: () => "light" }, matchMedia: () => ({ matches: false }) })).toBe("light");
    expect(systemTheme({ localStorage: { getItem: () => "dark" }, matchMedia: () => ({ matches: true }) })).toBe("dark");
  });

  it("falls back to prefers-color-scheme when localStorage.getItem throws", () => {
    const storage = {
      getItem: () => {
        throw securityError();
      },
    };
    expect(systemTheme({ localStorage: storage, matchMedia: () => ({ matches: true }) })).toBe("light");
    expect(systemTheme({ localStorage: storage, matchMedia: () => ({ matches: false }) })).toBe("dark");
  });

  it("falls back to prefers-color-scheme when accessing localStorage itself throws", () => {
    const blockedWindow = {
      get localStorage(): Pick<Storage, "getItem"> {
        throw securityError();
      },
      matchMedia: () => ({ matches: true }),
    };
    expect(systemTheme(blockedWindow)).toBe("light");
  });

  it("defaults to dark when no preference is stored or matched", () => {
    expect(systemTheme({ localStorage: { getItem: () => null }, matchMedia: undefined })).toBe("dark");
    expect(systemTheme({ localStorage: { getItem: () => "invalid" }, matchMedia: () => ({ matches: false }) })).toBe("dark");
  });
});
