import { describe, expect, it } from "vitest";
import { importEdges, isTest, listSource, read, rel } from "./scan";

const LAYERS = ["pure", "io", "gateway", "orchestration", "app"] as const;
type Layer = (typeof LAYERS)[number];

const MAP: [string, Layer][] = [
  ["src/lib/schemas/", "pure"],
  ["src/lib/channels.ts", "pure"],
  ["src/lib/linter/", "pure"],
  ["src/lib/deck/index.ts", "pure"],
  ["src/lib/deck/schema.ts", "pure"],
  ["src/lib/deck/themes.ts", "pure"],
  ["src/lib/deck/styling.ts", "pure"],
  ["src/lib/render/html.ts", "pure"],
  ["src/lib/render/fixtures.ts", "pure"],
  ["src/lib/client/parsers.ts", "pure"],
  ["src/lib/perf/", "pure"],
  ["src/lib/features/defaults.ts", "pure"],
  ["src/lib/http/errors.ts", "pure"],
  ["src/lib/local-guard.ts", "pure"],
  ["src/lib/assets/logo.ts", "pure"],
  ["src/lib/config/", "io"],
  ["src/lib/store/", "io"],
  ["src/lib/features/flags.ts", "io"],
  ["src/lib/features/patch.ts", "io"],
  ["src/lib/features/switches.ts", "io"],
  ["src/lib/observability.ts", "io"],
  ["src/lib/icons/", "io"],
  ["src/lib/gateway/", "gateway"],
  ["src/lib/pipeline/", "orchestration"],
  ["src/lib/export/", "orchestration"],
  ["src/lib/render/render.ts", "orchestration"],
  ["src/lib/deck/generate.ts", "orchestration"],
  ["src/lib/trends/", "orchestration"],
  ["src/lib/http/handler.ts", "orchestration"],
  ["src/lib/client/", "app"],
  ["src/components/", "app"],
  ["src/app/", "app"],
];

const ALLOWLIST = new Set<string>([
  "src/lib/render/html.ts -> src/lib/icons/index.ts",
  "src/lib/schemas/requests.ts -> src/lib/store/daily.ts",
]);

const layerOf = (name: string): Layer | undefined => MAP.find(([prefix]) => name.startsWith(prefix))?.[1];
const rank = (layer: Layer) => LAYERS.indexOf(layer);
const CLIENT_OK = (target: string) => layerOf(target) === "pure" || /^src\/(lib\/client|components|app)\//.test(target);

const files = listSource().filter((f) => !isTest(f) && /^src\/(lib|app|components)\//.test(rel(f)));

function clientFiles(): Set<string> {
  const client = new Set(
    files.filter((f) => {
      const name = rel(f);
      return name.startsWith("src/lib/client/") ? name !== "src/lib/client/parsers.ts" : /^\s*["']use client["']/.test(read(f));
    }),
  );
  const queue = [...client];
  while (queue.length) {
    for (const { target, typeOnly } of importEdges(queue.shift()!)) {
      if (!typeOnly && !client.has(target) && /^src\/(components|app)\//.test(rel(target))) {
        client.add(target);
        queue.push(target);
      }
    }
  }
  return client;
}

function violations(): Map<string, string> {
  const found = new Map<string, string>();
  const client = clientFiles();
  for (const file of files) {
    const from = rel(file);
    const fromLayer = layerOf(from);
    if (!fromLayer) continue;
    for (const { target, typeOnly } of importEdges(file)) {
      const to = rel(target);
      const toLayer = layerOf(to);
      if (typeOnly || !toLayer || isTest(target)) continue;
      if (client.has(file) && !CLIENT_OK(to)) {
        found.set(
          `${from} -> ${to}`,
          `${from} is client code (or imported by it) and value-imports ${to} (${toLayer}). Client code may import only pure modules, src/lib/client and src/components: move the needed code into a pure module such as src/lib/schemas, or use \`import type\` (ADR 0009 rule 4, ADR 0001).`,
        );
      } else if (!client.has(file) && rank(toLayer) > rank(fromLayer)) {
        found.set(
          `${from} -> ${to}`,
          `${from} (${fromLayer}) value-imports ${to} (${toLayer}), a higher layer. Order: ${LAYERS.join(" < ")}. Move the shared code down into a ${fromLayer} module (pure code goes in src/lib/schemas), pass it in as a parameter, or use \`import type\` (ADR 0009 rule 4).`,
        );
      }
    }
  }
  return found;
}

describe("layer imports (ADR 0009 rule 4)", () => {
  const found = violations();

  it("every src/lib file has a layer", () => {
    const missing = files.map(rel).filter((n) => !layerOf(n));
    expect(missing, "Add each file or folder to MAP in src/guardrails/layers.test.ts with its layer (ADR 0009 rule 4)").toEqual([]);
  });

  it("no module value-imports a higher layer", () => {
    const fresh = [...found].filter(([pair]) => !ALLOWLIST.has(pair)).map(([, msg]) => msg);
    expect(fresh, "Fix the import; never add to ALLOWLIST in src/guardrails/layers.test.ts").toEqual([]);
  });

  it("allowlist has no stale entries", () => {
    const stale = [...ALLOWLIST].filter((pair) => !found.has(pair));
    expect(stale, "These imports are fixed: delete them from ALLOWLIST in src/guardrails/layers.test.ts").toEqual([]);
  });
});
