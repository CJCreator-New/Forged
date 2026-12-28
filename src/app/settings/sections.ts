export type SectionLink = { id: string; label: string; child?: boolean; parent?: boolean };

export const SECTIONS: readonly SectionLink[] = [
  { id: "features", label: "Features", parent: true },
  { id: "drafting", label: "Drafting", child: true },
  { id: "carousel", label: "Carousel", child: true },
  { id: "performance", label: "Performance loop", child: true },
  { id: "keys", label: "API keys" },
  { id: "models", label: "Models" },
  { id: "usage", label: "Search usage" },
];

export const TRACKED_IDS: readonly string[] = SECTIONS.filter((s) => !s.parent).map((s) => s.id);

export function activeSection(tops: readonly { id: string; top: number }[], line: number, atEnd: boolean): string | null {
  if (tops.length === 0) return null;
  if (atEnd) return tops[tops.length - 1].id;
  let current = tops[0].id;
  for (const section of tops) if (section.top <= line) current = section.id;
  return current;
}

export function sectionFromHash(hash: string): string | null {
  const id = hash.startsWith("#") ? hash.slice(1) : hash;
  return SECTIONS.some((s) => s.id === id) ? id : null;
}
