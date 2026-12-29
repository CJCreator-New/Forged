import { BODY_RANGES, HARD_MAX, HASHTAG_RANGE, HOOK_LIMIT, type Length, type Platform } from "../channels";

export type { Length, Platform };

export interface LintInput {
  platform: Platform;
  body: string;
  hook?: string;
  hashtags?: string[];
  questionCount?: number;
  length?: Length;
  reviewRequired?: boolean;
  softWarnings?: boolean;
}

export interface Issue {
  id: string;
  message: string;
}

export interface LintResult {
  hard: Issue[];
  soft: Issue[];
  passed: boolean;
}

const EMOJI_RE =
  /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{20E3}]|\p{Extended_Pictographic}\u{200D}|\u{200D}\p{Extended_Pictographic}/u;

const TEXT_SYMBOLS_RE = /[\u00A9\u00AE\u2122\u2194\u2195](?!\uFE0F)/gu;

export function hasEmoji(text: string): boolean {
  return EMOJI_RE.test(text.replace(TEXT_SYMBOLS_RE, ""));
}

export function hasEmDash(text: string): boolean {
  return text.includes("\u2014");
}

const BAIT_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "comment yes", re: /\bcomment\s+["'\u201C\u2018]?yes["'\u201D\u2019]?(?=\s|[.,!?;:]|$)/i },
  { label: "comment below if", re: /\bcomment\s+below\s+if\b/i },
  { label: "tag a friend", re: /\btag\s+a\s+friend\b/i },
  { label: "tag someone who", re: /\btag\s+someone\s+who\b/i },
  { label: "share if you agree", re: /\bshare\s+if\s+you\s+agree\b/i },
  { label: "like if you agree", re: /\blike\s+if\s+you\s+agree\b/i },
  {
    label: "like if",
    re: /(?:^|[.!?\n,;:]\s*|\bplease\s+|\bhit\s+|\btap\s+|\bclick\s+|\bdon't\s+forget\s+to\s+)like\s+if\b/im,
  },
  { label: "double tap if", re: /\bdouble[\s-]tap\s+if\b/i },
];

const QUOTED_META_RE =
  /(\b(?:say|says|saying|said|write|writes|writing|wrote|mention|mentions|mentioned|avoid|never|against|called|phrase|phrases|example|examples|like|such as|use|using|used)\s+)(["'\u201C][^"'\u201D\n]{1,60}["'\u201D](?:\s*(?:,|or|and)\s*["'\u201C][^"'\u201D\n]{1,60}["'\u201D])*)/gi;

const UNCONDITIONAL_MEDICAL_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "guaranteed results", re: /\bguaranteed\s+results\b/i },
  { label: "replaces your doctor", re: /\breplaces?\s+your\s+doctor\b/i },
];

const HEALTH_VERBS = [
  "cure",
  "cures",
  "cured",
  "curing",
  "heal",
  "heals",
  "healed",
  "healing",
  "treat",
  "treats",
  "treated",
  "treating",
  "prevent",
  "prevents",
  "prevented",
  "preventing",
  "reverse",
  "reverses",
  "reversed",
  "reversing",
  "eliminate",
  "eliminates",
  "eliminated",
  "eliminating",
  "diagnose",
  "diagnoses",
  "diagnosed",
  "diagnosing",
  "remedy",
  "remedies",
  "remedied",
  "remedying",
  "eradicate",
  "eradicates",
  "eradicated",
  "eradicating",
  "banish",
  "banishes",
  "banished",
  "banishing",
  "relieve",
  "relieves",
  "relieved",
  "relieving",
];

const HEALTH_CONDITIONS = [
  "cancer",
  "tumou?rs?",
  "diabetes",
  "diabetic",
  "anxiety",
  "depression",
  "depressed",
  "insomnia",
  "arthritis",
  "asthma",
  "eczema",
  "psoriasis",
  "acne",
  "migraines?",
  "headaches?",
  "hypertension",
  "high blood pressure",
  "heart disease",
  "heartburn",
  "stroke",
  "alzheimer'?s",
  "dementia",
  "parkinson'?s",
  "autism",
  "adhd",
  "ptsd",
  "ocd",
  "bipolar",
  "schizophrenia",
  "infections?",
  "virus(?:es)?",
  "viral",
  "bacteria(?:l)?",
  "flu",
  "influenza",
  "covid(?:-19)?",
  "common cold",
  "a cold",
  "colds",
  "fever",
  "chronic pain",
  "back pain",
  "joint pain",
  "pain",
  "inflammation",
  "inflammatory",
  "allerg(?:y|ies|ic)",
  "ulcers?",
  "gout",
  "lupus",
  "thyroid",
  "ana?emia",
  "cholesterol",
  "obesity",
  "fatigue",
  "burnout",
  "diseases?",
  "illness(?:es)?",
  "disorders?",
  "syndromes?",
  "symptoms?",
  "scars?",
  "wounds?",
  "bruises?",
  "sunburn",
  "rash(?:es)?",
  "nausea",
  "vertigo",
  "tinnitus",
  "seizures?",
  "epilepsy",
  "medical condition",
  "skin condition",
  "heart condition",
  "chronic condition",
  "mental health",
  "gut health",
  "autoimmune",
];

const HEALTH_VERB_RE = HEALTH_VERBS.join("|");
const HEALTH_CONDITION_RE = HEALTH_CONDITIONS.join("|");

const HEALTH_CLAIM_VERB_RE = new RegExp(
  `\\b(${HEALTH_VERB_RE})\\b(?:\\s+[a-z0-9'-]+){0,4}\\s+(${HEALTH_CONDITION_RE})\\b`,
  "i",
);

const HEALTH_CLAIM_NOUN_RE = new RegExp(
  `\\b(cure|remedy|treatment)\\s+for\\s+(?:[a-z0-9'-]+\\s+){0,3}(${HEALTH_CONDITION_RE})\\b`,
  "i",
);

function findEngagementBait(lower: string): string | null {
  const withoutQuotedMeta = lower.replace(QUOTED_META_RE, "$1");
  for (const p of BAIT_PATTERNS) {
    if (p.re.test(withoutQuotedMeta)) return p.label;
  }
  return null;
}

function findHealthClaim(lower: string): string | null {
  for (const p of UNCONDITIONAL_MEDICAL_PATTERNS) {
    if (p.re.test(lower)) return p.label;
  }
  const verbMatch = HEALTH_CLAIM_VERB_RE.exec(lower);
  if (verbMatch) return verbMatch[0];
  const nounMatch = HEALTH_CLAIM_NOUN_RE.exec(lower);
  if (nounMatch) return nounMatch[0];
  return null;
}

const AI_TELLS = [
  "leverage",
  "delve",
  "game-changer",
  "unlock",
  "in today's fast-paced world",
  "here's the thing",
];

const LENGTH_RANGES = BODY_RANGES;

function normalise(text: string): string {
  return text.toLowerCase().replace(/[\u2018\u2019]/g, "'");
}

export function countWords(text: string): number {
  const t = text.trim();
  return t === "" ? 0 : t.split(/\s+/).length;
}

function hasSource(body: string): boolean {
  return /source\s*:/i.test(body) || /https?:\/\/\S+/i.test(body);
}

function containsWord(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}`, "i").test(haystack);
}

export function lintPost(input: LintInput): LintResult {
  const { platform, body } = input;
  const hard: Issue[] = [];
  const soft: Issue[] = [];
  const lower = normalise(body);

  if (hasEmoji(body)) {
    hard.push({ id: "H1", message: "Post contains an emoji." });
  }
  if (hasEmDash(body)) {
    hard.push({ id: "H2", message: "Post contains an em dash." });
  }
  const bait = findEngagementBait(lower);
  if (bait) {
    hard.push({ id: "H3", message: `Engagement bait phrase: "${bait}".` });
  }
  const medical = findHealthClaim(lower);
  if (medical) {
    hard.push({ id: "H4", message: `Medical claim: "${medical}".` });
  } else if (/\bclinically\s+proven\b/i.test(lower) && !hasSource(body)) {
    hard.push({
      id: "H4",
      message: 'Medical claim "clinically proven" with no source cited.',
    });
  }

  const max = HARD_MAX[platform];
  if (max !== null && body.length > max) {
    hard.push({
      id: "H5",
      message: `Body is ${body.length} characters, over the ${platform} limit of ${max}.`,
    });
  }

  if (input.length) {
    const [min, top] = LENGTH_RANGES[platform][input.length];
    const unit = platform === "facebook" ? "words" : "characters";
    const n = platform === "facebook" ? countWords(body) : body.length;
    if (n < min || n > top) {
      hard.push({
        id: "H5-length",
        message: `Body is ${n} ${unit}, outside the ${input.length} range of ${min} to ${top} ${unit}.`,
      });
    }
  }

  if (input.softWarnings !== false) {
    const tell = AI_TELLS.find((w) => containsWord(lower, w));
    if (tell) {
      soft.push({ id: "S1", message: `AI-tell word or phrase: "${tell}".` });
    }

    const hook = input.hook ?? body.split("\n")[0] ?? "";
    const hookLimit = HOOK_LIMIT[platform];
    if (hookLimit !== null && hook.length > hookLimit) {
      soft.push({
        id: "S2",
        message: `Hook is ${hook.length} characters, over the visible limit of ${hookLimit}.`,
      });
    } else if (platform === "facebook" && input.hook && /\r?\n/.test(input.hook.trim())) {
      soft.push({ id: "S2", message: "Facebook hook should be a single first line." });
    }

    const questions = (body.match(/\?/g) ?? []).length;
    if (questions > 1 || (input.questionCount ?? 0) > 1) {
      soft.push({
        id: "S3",
        message: `More than one question (${Math.max(questions, input.questionCount ?? 0)}).`,
      });
    }

    const limit = HASHTAG_RANGE[platform].max;
    const tagCount = input.hashtags ? input.hashtags.length : (body.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? []).length;
    if (tagCount > limit) {
      soft.push({
        id: "S4",
        message: `${tagCount} hashtags, over the ${platform} limit of ${limit}.`,
      });
    }

    if (input.reviewRequired) {
      soft.push({ id: "S5", message: "Review required: confirm no named person or employer before export." });
    }

    if (/\d/.test(body) && !hasSource(body)) {
      soft.push({ id: "S6", message: "Number or stat in the post with no source noted." });
    }
  }

  return { hard, soft, passed: hard.length === 0 };
}
