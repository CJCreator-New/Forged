import { createHash } from "node:crypto";
import { assertDate } from "../schemas/calendar";
import { assertPlatform } from "../schemas/enums";

export { assertDate } from "../schemas/calendar";
export { PLATFORMS, assertPlatform, type Platform } from "../schemas/enums";

const SLUG_RE = /^[a-z0-9-]+$/;
const MAX_SLUG = 60;
const NON_ASCII_WORD_CHAR_RE = /[^\x00-\x7F]/;

function hasNonAsciiContent(value: string): boolean {
  if (!NON_ASCII_WORD_CHAR_RE.test(value)) return false;
  for (const ch of value) {
    if (ch.charCodeAt(0) > 127 && /[\p{L}\p{N}]/u.test(ch)) return true;
  }
  return false;
}

function shortHash(value: string): string {
  return createHash("sha256").update(value.trim()).digest("hex").slice(0, 8);
}

export function assertSlug(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_SLUG || !SLUG_RE.test(value)) {
    throw new Error(`Slug must be 1 to ${MAX_SLUG} characters: lower-case letters, digits and hyphens only.`);
  }
  return value;
}

export function assertVariantIndex(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 9) {
    throw new Error("Variant index must be a whole number from 1 to 9.");
  }
  return value;
}

export function slugify(topic: string): string {
  const raw = String(topic ?? "");
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  if (hasNonAsciiContent(raw)) {
    const hash = shortHash(raw);
    const base = slug.length > 0 ? slug.slice(0, 40 - 1 - hash.length).replace(/-+$/g, "") : "topic";
    return `${base.length > 0 ? base : "topic"}-${hash}`;
  }
  return slug.length > 0 ? slug : "topic";
}

export function ideaPath(date: string, slug: string): string {
  return `ideas/${assertDate(date)}-${assertSlug(slug)}.md`;
}

export function dailyDir(date: string): string {
  return `daily/${assertDate(date)}`;
}

export function postPath(date: string, platform: string): string {
  return `${dailyDir(date)}/${assertPlatform(platform)}.md`;
}

export function variantPath(date: string, platform: string, index: number): string {
  return `${dailyDir(date)}/variants/${assertPlatform(platform)}-v${assertVariantIndex(index)}.md`;
}

export function originalPath(date: string, platform: string): string {
  return `${dailyDir(date)}/variants/${assertPlatform(platform)}-original.md`;
}

export function rawPath(date: string, platform: string): string {
  return `${dailyDir(date)}/raw/${assertPlatform(platform)}.md`;
}
