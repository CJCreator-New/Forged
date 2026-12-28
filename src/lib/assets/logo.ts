export const LOGO_ASSET_PATHS = ["assets/logo.png", "assets/logo.svg"] as const;

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_MIN_PNG_WIDTH = 400;
const LOGO_MARGIN = 60;

const MSG_TYPE = "Only PNG or SVG logos are allowed.";
const MSG_SIZE = "Logo files must be 2 MB or smaller.";
const MSG_PNG_READ = "Could not read the PNG size.";
const MSG_PNG_WIDTH = "PNG logos must be at least 400 pixels wide.";
const MSG_SVG_UNSAFE = "SVG logos must not contain scripts, event handlers, or external references.";

export type LogoCheck = { ok: true; kind: "png" | "svg" } | { ok: false; message: string };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const DISALLOWED_SVG_PATTERN =
  /<\s*(?:script|foreignObject|iframe|object|embed|applet)\b|\bon[a-z]+\s*=|(?:javascript|vbscript)\s*:|\bdata\s*:\s*text\/html\b|<!\s*entity\b|<!\s*doctype\b/i;

function hasPngSignature(head: Uint8Array): boolean {
  if (head.length < PNG_SIGNATURE.length) return false;
  return PNG_SIGNATURE.every((b, i) => head[i] === b);
}

function decodeSvg(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
}

function hasSvgTag(text: string): boolean {
  return text.trimStart().toLowerCase().includes("<svg");
}

function hasDisallowedSvgContent(text: string): boolean {
  return DISALLOWED_SVG_PATTERN.test(text);
}

export function validateLogoFile(input: {
  name: string;
  sizeBytes: number;
  head: Uint8Array;
}): LogoCheck {
  const lower = input.name.toLowerCase();
  const isPngName = lower.endsWith(".png");
  const isSvgName = lower.endsWith(".svg");
  if (!isPngName && !isSvgName) return { ok: false, message: MSG_TYPE };

  const { head } = input;
  if (isPngName && !hasPngSignature(head)) return { ok: false, message: MSG_TYPE };
  const svgText = isSvgName ? decodeSvg(head) : "";
  if (isSvgName && !hasSvgTag(svgText)) return { ok: false, message: MSG_TYPE };

  if (input.sizeBytes > LOGO_MAX_BYTES) return { ok: false, message: MSG_SIZE };

  if (isSvgName) {
    if (hasDisallowedSvgContent(svgText)) return { ok: false, message: MSG_SVG_UNSAFE };
    return { ok: true, kind: "svg" };
  }

  if (head.length < 24) return { ok: false, message: MSG_PNG_READ };
  const width = ((head[16] << 24) | (head[17] << 16) | (head[18] << 8) | head[19]) >>> 0;
  if (width < LOGO_MIN_PNG_WIDTH) return { ok: false, message: MSG_PNG_WIDTH };
  return { ok: true, kind: "png" };
}

export type LogoCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
export type LogoSize = "small" | "medium" | "large";

const SIZE_FRACTION: Record<LogoSize, number> = { small: 0.1, medium: 0.15, large: 0.2 };

export function placeLogo(input: {
  slideW: number;
  slideH: number;
  corner: LogoCorner;
  size: LogoSize;
  logoAspect: number;
}): { x: number; y: number; width: number; height: number } {
  const { slideW, slideH, corner, size, logoAspect } = input;
  if (typeof logoAspect !== "number" || !Number.isFinite(logoAspect) || logoAspect <= 0) {
    throw new Error("logoAspect must be a positive finite number.");
  }
  const width = Math.round(slideW * SIZE_FRACTION[size]);
  const height = Math.round(width / logoAspect);
  const x = corner.endsWith("left") ? LOGO_MARGIN : slideW - LOGO_MARGIN - width;
  const y = corner.startsWith("top") ? LOGO_MARGIN : slideH - LOGO_MARGIN - height;
  return { x, y, width, height };
}

export function logoOpacity(value?: number): number {
  if (value === undefined || Number.isNaN(value)) return 1;
  return Math.min(1, Math.max(0.6, value));
}

export function logoSlots(deck: {
  slideCount: number;
  types: string[];
  allSlides: boolean;
}): number[] {
  const out: number[] = [];
  for (let i = 0; i < deck.slideCount; i++) {
    if (deck.allSlides || deck.types[i] === "cover" || deck.types[i] === "cta") out.push(i);
  }
  return out;
}
