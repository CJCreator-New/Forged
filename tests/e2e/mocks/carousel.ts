// Response fixtures for the carousel studio, shaped like the real routes in src/app/api.
export const DATE = "2026-11-24";

export type FeatureOverrides = {
  carousel_render?: boolean;
  icons?: boolean;
  logo?: { enabled: boolean };
  theme?: string;
  styling?: { corner: string; card: string; padding: string };
};

/** GET /api/features rows (listSwitches shape). */
export function featureRows(o: FeatureOverrides = {}) {
  const current = {
    trend_mode: false,
    humanise: true,
    carousel_render: o.carousel_render ?? true,
    icons: o.icons ?? false,
    theme: o.theme ?? "clean-light",
    styling: o.styling ?? { corner: "rounded", card: "flat", padding: "medium" },
    logo: { enabled: false, corner: "top-right", size: "small", opacity: 1, all_slides: false, ...(o.logo ?? {}) },
    variants: 2,
    length: "medium",
    performance_loop: { enabled: true, min_posts: 20, min_group: 3 },
    linter_soft_warnings: true,
  };
  return Object.entries(current).map(([key, currentValue]) => ({ key, defaultValue: currentValue, currentValue }));
}

export const NO_LOGO = { present: false, kind: null, enabled: false };
export const PNG_LOGO = { present: true, kind: "png", enabled: true };

export const DECK_OK = {
  deck: {
    slides: [
      { type: "cover", title: "Ops teams automate the wrong step", body: "Here is the fix" },
      { type: "point", title: "Map the handoffs first", body: "Line one\nLine two" },
      { type: "stat", title: "42%", body: "of ops time is rework" },
      { type: "cta", title: "Which step would you automate first?", body: "" },
    ],
  },
  path: `daily/${DATE}/decks/linkedin-deck.json`,
};

export const RENDER_OK = {
  files: [
    `daily/${DATE}/renders/linkedin/slide-01.png`,
    `daily/${DATE}/renders/linkedin/slide-02.png`,
    `daily/${DATE}/renders/linkedin/deck.pdf`,
  ],
};

export const EXPORT_JSON = {
  deckPath: `daily/${DATE}/decks/linkedin-deck.json`,
  rendersDir: `daily/${DATE}/renders/linkedin`,
  pngs: ["slide-01.png", "slide-02.png"],
  pdf: `daily/${DATE}/renders/linkedin/deck.pdf`,
  altPath: null,
  altText: "Slide 1: Ops teams automate the wrong step",
};

export const LOGO_MESSAGES = {
  saved: "Logo saved as a PNG file. Any older logo was replaced.",
  type: "Only PNG or SVG logos are allowed.",
  size: "Logo files must be 2 MB or smaller.",
  width: "PNG logos must be at least 400 pixels wide.",
  unreadable: "Could not read the PNG size.",
};
