export function stripFences(text: string): string {
  const t = text.trim();
  const closed = t.match(/^```[a-z]*\s*\n?([\s\S]*?)\n?```$/i);
  if (closed) return closed[1].trim();
  const open = t.match(/^```[a-z]*[ \t]*(?:\r?\n([\s\S]*))?$/i);
  return (open ? (open[1] ?? "") : t).trim();
}
