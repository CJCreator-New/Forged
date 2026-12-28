import { featureValue, type StudioStatus } from "../../lib/client/use-studio-status";

export type Tone = "ok" | "attention" | "idle" | "down";

export type Tile = {
  id: "voice" | "weeks" | "theme";
  label: string;
  value: string;
  numeric: boolean;
  tone: Tone;
  note: string;
  action: { href: string; label: string };
};

const DEFAULT_THEME = "clean light";

export function themeLabel(raw: unknown): string {
  const words = (typeof raw === "string" ? raw : "").replace(/[-_\s]+/g, " ").trim() || DEFAULT_THEME;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function voiceTile(voiceReady: boolean | null): Tile {
  const base = { id: "voice", label: "Voice guide", numeric: false } as const;
  if (voiceReady === null) {
    return { ...base, value: "Unavailable", tone: "down", note: "Could not check the voice guide.", action: { href: "/voice", label: "Open Voice" } };
  }
  if (!voiceReady) {
    return { ...base, value: "Not set", tone: "attention", note: "Drafts will not sound like you yet.", action: { href: "/voice", label: "Add writing samples" } };
  }
  return { ...base, value: "Loaded", tone: "ok", note: "Shapes the tone of every draft.", action: { href: "/voice", label: "View voice guide" } };
}

function weeksTile(weeks: unknown[] | null): Tile {
  const base = { id: "weeks", label: "Saved weeks" } as const;
  if (weeks === null) {
    return { ...base, value: "Unavailable", numeric: false, tone: "down", note: "Could not load saved weeks.", action: { href: "/week", label: "Open Week" } };
  }
  if (weeks.length === 0) {
    return { ...base, value: "0", numeric: true, tone: "idle", note: "No week planned yet.", action: { href: "/week", label: "Plan a week" } };
  }
  const latest = typeof weeks[0] === "string" && weeks[0].trim() ? weeks[0].trim() : null;
  return {
    ...base,
    value: String(weeks.length),
    numeric: true,
    tone: "ok",
    note: latest ? `Latest is ${latest}.` : "Seven days of posts each.",
    action: { href: "/week", label: "Open Week" },
  };
}

function themeTile(features: StudioStatus["features"]): Tile {
  const base = { id: "theme", label: "Carousel theme", numeric: false } as const;
  if (features === null) {
    return { ...base, value: "Unavailable", tone: "down", note: "Could not load settings.", action: { href: "/settings", label: "Open Settings" } };
  }
  return {
    ...base,
    value: themeLabel(featureValue(features, "theme")),
    tone: "ok",
    note: "Used for new carousel decks.",
    action: { href: "/settings", label: "Change theme" },
  };
}

export function readinessTiles(status: Pick<StudioStatus, "voiceReady" | "weeks" | "features">): Tile[] {
  return [voiceTile(status.voiceReady), weeksTile(status.weeks), themeTile(status.features)];
}

export function readinessSummary(tiles: Tile[]): string {
  return tiles.map((tile) => `${tile.label}: ${tile.value}.`).join(" ");
}
