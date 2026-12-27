import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const ICON_DIR = path.join(ROOT, "node_modules/lucide-static/icons");
const OUT = path.join(ROOT, "src/components/ui/icon-nodes.ts");

const NAMES = `
arrow-down arrow-left arrow-right arrow-up arrow-up-right book-open calendar-days chart-column check chevron-down
chevron-left chevron-right chevron-up circle circle-alert circle-check circle-dot circle-x clock command copy
corner-down-left cpu download ellipsis external-link eye feather file-archive file-text folder funnel
gallery-horizontal-end globe hash history image images info key-round layers layout-dashboard layout-grid lightbulb
link list-checks loader-circle lock menu message-square-text minus monitor moon package palette pen-line pencil play
plus quote refresh-cw rotate-ccw save scan-text search settings shield-check sliders-horizontal square-pen star sun
target text-cursor-input trash-2 trending-up triangle-alert type undo-2 upload wand-sparkles x zap
`.split(/\s+/).filter(Boolean);

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function nodesOf(name) {
  const svg = fs.readFileSync(path.join(ICON_DIR, `${name}.svg`), "utf8");
  const inner = svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>"));
  return [...inner.matchAll(/<([a-z]+)\s([^>]*?)\s*\/>/g)].map(([, tag, raw]) => {
    const attrs = Object.fromEntries([...raw.matchAll(/([a-z0-9-]+)="([^"]*)"/g)].map(([, k, v]) => [camel(k), v]));
    return [tag, attrs];
  });
}

const entries = [...NAMES].sort().map((name) => `  "${name}": ${JSON.stringify(nodesOf(name))},`);
const body = `export type IconNode = readonly [tag: string, attrs: Readonly<Record<string, string>>];

export const ICON_NODES = {
${entries.join("\n")}
} as const satisfies Record<string, readonly IconNode[]>;

export type IconName = keyof typeof ICON_NODES;
`;
fs.writeFileSync(OUT, body);
console.log(`wrote ${NAMES.length} icons to ${path.relative(ROOT, OUT)}`);
