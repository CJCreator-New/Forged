import type { PostFormat } from "../schemas/enums";

export interface WeekBriefInput {
  goal: string;
  audience?: string;
  key_points?: string[] | string;
  cta?: string;
  link?: string;
  topic?: string;
  angle?: string;
  format?: PostFormat;
  review_required?: boolean;
}

export interface WeekPillarInput {
  topic?: string;
  angle?: string;
  model?: string;
  created?: string;
  body: string;
}

export function formatBriefBody(b: WeekBriefInput): string {
  const lines: string[] = [`# Campaign Brief`, "", `**Goal:** ${b.goal}`];
  if (b.audience) lines.push(`**Audience:** ${b.audience}`);
  if (b.topic) lines.push(`**Topic:** ${b.topic}`);
  if (b.angle) lines.push(`**Angle:** ${b.angle}`);
  if (b.cta) lines.push(`**CTA:** ${b.cta}`);
  if (b.link) lines.push(`**Link:** ${b.link}`);
  if (b.key_points !== undefined) {
    const pts = Array.isArray(b.key_points)
      ? b.key_points
      : b.key_points
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
    if (pts.length > 0) {
      lines.push("", "## Key Points", ...pts.map((p) => `- ${p}`));
    }
  }
  return `\n${lines.join("\n")}\n`;
}

export function briefFrontmatter(week: string, b: WeekBriefInput, format: PostFormat, now: string): Record<string, unknown> {
  return {
    week,
    goal: b.goal,
    audience: b.audience ?? null,
    key_points: b.key_points ?? [],
    cta: b.cta ?? null,
    link: b.link ?? null,
    topic: b.topic ?? b.goal.slice(0, 80),
    angle: b.angle ?? b.goal,
    format,
    review_required: b.review_required ?? false,
    updated: now,
  };
}

export function pillarFrontmatter(week: string, p: WeekPillarInput, now: string): Record<string, unknown> {
  return {
    week,
    topic: p.topic ?? "",
    angle: p.angle ?? "",
    model: p.model ?? "manual",
    created: p.created ?? now,
    updated: now,
  };
}

export function formatPillarBody(body: string): string {
  return `\n${body.trim()}\n`;
}
