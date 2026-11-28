import type { Deck } from "../deck";

const COLORS: Record<Deck["theme"], Deck["colors"]> = {
  "clean-light": { bg: "#ffffff", text: "#111111", accent: "#2563eb", muted: "#6b7280" },
  "dark-tech": { bg: "#0b1220", text: "#f5f7fa", accent: "#4fd1c5", muted: "#8a94a6" },
  "warm-paper": { bg: "#f7f1e3", text: "#2b2118", accent: "#c2410c", muted: "#7c6f5e" },
};

export function sampleDeck(
  channel: "linkedin" | "instagram" | "facebook" = "linkedin",
  theme: Deck["theme"] = "clean-light",
): Deck {
  return {
    deck_id: "2099-01-01-test-01",
    channel,
    size: { w: 1080, h: 1350 },
    theme,
    colors: COLORS[theme],
    styling: { corner: "rounded", card: "flat", padding: "medium" },
    icons_on: false,
    logo_on: false,
    slides: [
      { type: "cover", title: "Weekly ops without the chaos", body: "Three habits that save hours", icon: "cpu" },
      { type: "point", title: "Write it down once", body: "A checklist beats memory\nEvery single week", icon: "users" },
      { type: "point", title: "Automate the repeat", body: "If you did it twice, script it", icon: "zap" },
      { type: "stat", title: "42%", body: "Less time on status updates", icon: "bar-chart" },
      { type: "quote", title: "What gets measured gets managed", body: "A familiar saying", icon: null },
      { type: "point", title: "Review on Fridays", body: "Ten minutes, one page", icon: "calendar" },
      { type: "cta", title: "What would you automate first?", body: "", icon: "message-circle" },
    ],
  };
}
