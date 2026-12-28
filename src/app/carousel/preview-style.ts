import type { CSSProperties } from "react";
import type { Card, Corner, Padding } from "../../lib/deck/styling";
import type { Colors as Palette } from "../../lib/deck/themes";

const SHADOW = "0 20px 45px -12px rgba(0, 0, 0, 0.55), 0 6px 16px rgba(0, 0, 0, 0.35)";

export const radiusClass = (corner: Corner) => (corner === "square" ? "rounded-none" : corner === "very-rounded" ? "rounded-3xl" : "rounded-xl");

export const paddingClass = (padding: Padding) => (padding === "small" ? "p-[6cqw]" : padding === "large" ? "p-[12cqw]" : "p-[9cqw]");

export function cardStyle(card: Card, pc: Palette): CSSProperties {
  return {
    backgroundColor: pc.bg,
    color: pc.text,
    border: card === "outlined" ? `2px solid ${pc.accent}` : "1px solid transparent",
    boxShadow: card === "shadow" ? SHADOW : "none",
  };
}
