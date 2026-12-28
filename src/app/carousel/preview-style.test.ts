import { describe, expect, it } from "vitest";
import { cardStyle, paddingClass, radiusClass } from "./preview-style";

const pc = { bg: "#ffffff", text: "#111111", accent: "#ff0000", muted: "#888888" };

describe("preview style", () => {
  it("maps corners and padding to classes", () => {
    expect(["square", "rounded", "very-rounded"].map((c) => radiusClass(c as "square"))).toEqual(["rounded-none", "rounded-xl", "rounded-3xl"]);
    expect(["small", "medium", "large"].map((p) => paddingClass(p as "small"))).toEqual(["p-[6cqw]", "p-[9cqw]", "p-[12cqw]"]);
  });

  it("styles the card per variant", () => {
    expect(cardStyle("flat", pc)).toEqual({ backgroundColor: "#ffffff", color: "#111111", border: "1px solid transparent", boxShadow: "none" });
    expect(cardStyle("outlined", pc).border).toBe("2px solid #ff0000");
    expect(cardStyle("shadow", pc).boxShadow).toMatch(/^0 20px 45px/);
  });
});
