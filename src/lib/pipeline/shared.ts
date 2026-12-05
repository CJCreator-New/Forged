import { z } from "zod";

export const HumaniseSchema = z.object({
  rewrite: z.string().min(1),
  changes: z.array(z.string()),
});

export function stripFences(text: string): string {
  const t = text.trim();
  const m = t.match(/^```[a-z]*\s*\n?([\s\S]*?)\n?```$/i);
  return (m ? m[1] : t).trim();
}

export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.$/, ""));
}

export function keepsNumbers(raw: string, next: string): boolean {
  const have = new Set(numbersIn(next));
  return numbersIn(raw).every((n) => have.has(n));
}
