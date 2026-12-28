export type GuideBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "list"; ordered: boolean; start?: number; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "code"; text: string }
  | { kind: "paragraph"; text: string };

export type InlinePart = { kind: "text" | "strong" | "code"; text: string };

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*(\d+)[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const FENCE = /^\s*(```|~~~)/;
const INLINE = /(\*\*[^*\n]+\*\*|`[^`\n]+`)/;

export function parseGuide(markdown: string): GuideBlock[] {
  const blocks: GuideBlock[] = [];
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let joinable = false;
  let fence: string[] | null = null;

  const push = (block: GuideBlock, keepOpen: boolean) => {
    blocks.push(block);
    joinable = keepOpen;
  };

  for (const line of lines) {
    if (fence) {
      if (FENCE.test(line)) {
        push({ kind: "code", text: fence.join("\n") }, false);
        fence = null;
      } else fence.push(line);
      continue;
    }
    if (FENCE.test(line)) {
      joinable = false;
      fence = [];
      continue;
    }
    if (line.trim() === "") {
      joinable = false;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      push({ kind: "heading", level: Math.min(heading[1].length, 3) as 1 | 2 | 3, text: heading[2] }, false);
      continue;
    }
    const last = joinable ? blocks[blocks.length - 1] : undefined;
    const bullet = BULLET.exec(line);
    if (bullet) {
      if (last?.kind === "list" && !last.ordered) last.items.push(bullet[1].trim());
      else push({ kind: "list", ordered: false, items: [bullet[1].trim()] }, true);
      continue;
    }
    const numbered = NUMBERED.exec(line);
    if (numbered) {
      const num = Number.parseInt(numbered[1], 10);
      const text = numbered[2].trim();
      const expectedNext = last?.kind === "list" && last.ordered ? (last.start ?? 1) + last.items.length : null;
      if (last?.kind === "list" && last.ordered && num === expectedNext) {
        last.items.push(text);
      } else {
        push({ kind: "list", ordered: true, ...(num !== 1 ? { start: num } : {}), items: [text] }, true);
      }
      continue;
    }
    const quote = QUOTE.exec(line);
    if (quote) {
      if (last?.kind === "quote") last.text += `\n${quote[1]}`;
      else push({ kind: "quote", text: quote[1] }, true);
      continue;
    }
    if (last?.kind === "list" && /^\s+\S/.test(line)) {
      last.items[last.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    if (last?.kind === "paragraph") last.text += `\n${line.trim()}`;
    else push({ kind: "paragraph", text: line.trim() }, true);
  }
  if (fence) blocks.push({ kind: "code", text: fence.join("\n") });
  return blocks;
}

export function splitInline(text: string): InlinePart[] {
  return text
    .split(INLINE)
    .filter((part) => part !== "")
    .map((part): InlinePart => {
      if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return { kind: "strong", text: part.slice(2, -2) };
      if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) return { kind: "code", text: part.slice(1, -1) };
      return { kind: "text", text: part };
    });
}

export function countLabel(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}
