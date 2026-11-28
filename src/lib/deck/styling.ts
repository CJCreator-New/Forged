export const CORNERS = ["square", "rounded", "very-rounded"] as const;
export const CARDS = ["flat", "outlined", "shadow"] as const;
export const PADDINGS = ["small", "medium", "large"] as const;

export type Corner = (typeof CORNERS)[number];
export type Card = (typeof CARDS)[number];
export type Padding = (typeof PADDINGS)[number];

export interface Styling {
  corner: Corner;
  card: Card;
  padding: Padding;
}

export const DEFAULT_STYLING: Styling = { corner: "rounded", card: "flat", padding: "medium" };

export interface StyleTokens {
  radiusPx: number;
  radius: string;
  border: string;
  boxShadow: string;
  paddingPx: number;
  padding: string;
}

const RADIUS: Record<Corner, number> = { square: 0, rounded: 12, "very-rounded": 24 };
const PADDING: Record<Padding, number> = { small: 48, medium: 72, large: 96 };

export function styleTokens(styling: Styling = DEFAULT_STYLING): StyleTokens {
  const radiusPx = RADIUS[styling.corner];
  const paddingPx = PADDING[styling.padding];
  return {
    radiusPx,
    radius: `${radiusPx}px`,
    border: styling.card === "outlined" ? "2px solid currentColor" : "none",
    boxShadow: styling.card === "shadow" ? "0 8px 24px rgba(0, 0, 0, 0.12)" : "none",
    paddingPx,
    padding: `${paddingPx}px`,
  };
}
