export function stripFences(text: string): string {
  const t = text.trim();
  const m = t.match(/^```[a-z]*\s*\n?([\s\S]*?)\n?```$/i);
  return (m ? m[1] : t).trim();
}
