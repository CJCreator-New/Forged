import { describe, expect, it } from "vitest";
import { MAX_SAMPLE_CHARS, checkSamples, sampleHint } from "./samples";

describe("checkSamples", () => {
  it("is ready with 3 to 5 non-empty samples and trims them", () => {
    const check = checkSamples(["  One ", "Two", "Three\n"]);
    expect(check).toEqual({ trimmed: ["One", "Two", "Three"], filled: 3, tooLong: [], ready: true });
    expect(checkSamples(["a", "b", "c", "d", "e"]).ready).toBe(true);
  });

  it("is not ready with an empty or whitespace-only box", () => {
    expect(checkSamples(["One", "   ", "Three"])).toMatchObject({ filled: 2, ready: false });
    expect(checkSamples(["", "", ""])).toMatchObject({ filled: 0, ready: false });
  });

  it("is not ready outside 3 to 5 boxes", () => {
    expect(checkSamples(["a", "b"]).ready).toBe(false);
    expect(checkSamples(["a", "b", "c", "d", "e", "f"]).ready).toBe(false);
  });

  it("flags samples over the server limit, measured after trimming", () => {
    const exact = "x".repeat(MAX_SAMPLE_CHARS);
    expect(checkSamples([`  ${exact}  `, "b", "c"])).toMatchObject({ tooLong: [], ready: true });
    expect(checkSamples(["a", `${exact}y`, "c"])).toMatchObject({ tooLong: [1], ready: false });
  });
});

describe("sampleHint", () => {
  it("states what is missing, then that the samples are ready", () => {
    expect(sampleHint(["One", "", ""])).toBe("Fill in every sample box to continue. 1 of 3 filled.");
    expect(sampleHint(["One", "Two", "Three", "Four"])).toBe("4 samples ready.");
  });

  it("names the first sample that is too long", () => {
    expect(sampleHint(["a", "x".repeat(MAX_SAMPLE_CHARS + 1), ""])).toBe("Shorten sample 2 to 5,000 characters or fewer.");
  });
});
