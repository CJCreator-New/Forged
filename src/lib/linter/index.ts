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
  { label: "tag a friend", re: /\btag\s+(?:an?|your|some|\d+)\s+friends?\b/i },
  { label: "tag someone who", re: /\btag\s+someone\s+who\b/i },
  { label: "share if you agree", re: /\bshare\s+if\s+you\s+agree\b/i },
  { label: "like if you agree", re: /\blike\s+if\s+you\s+agree\b/i },
  {
    label: "like if",
    re: /(?:^|[.!?\n,;:]\s*|(?:^|\n)\s*[-*\u2022]\s*|\bplease\s+|\bsmash\s+|\bhit\s+|\btap\s+|\bclick\s+|\bdon't\s+forget\s+to\s+)like\s+if\b/im,
  },
  { label: "double tap if", re: /\bdouble[\s-]tap\s+if\b/i },
];

const QUOTED_META_RE =
  /(\b(?:say|says|saying|said|write|writes|writing|wrote|mention|mentions|mentioned|avoid|never|against|called|phrase|phrases|example|examples|like|such as|use|using|used)\s+)(["'\u201C][^"'\u201D\n]{1,60}["'\u201D](?:\s*(?:,|or|and)\s*["'\u201C][^"'\u201D\n]{1,60}["'\u201D])*)/gi;

const UNCONDITIONAL_MEDICAL_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "guaranteed results", re: /\bguaranteed\s+results\b/i },
  { label: "replaces your doctor", re: /\breplaces?\s+your\s+doctor\b/i },
];

const CLEAR_CONDITIONS = [
  "cancer",
  "tumou?rs?",
  "diabet(?:es|ic|ics)",
  "insomnia",
  "arthritis",
  "asthma",
  "eczema",
  "psoriasis",
  "vitiligo",
  "acne",
  "migraines?",
  "hypertension",
  "(?:high |low )?blood (?:pressure|sugar)",
  "high bp",
  "sugar (?:disease|patients?)",
  "heart (?:disease|condition|attacks?)",
  "heartburn",
  "strokes?",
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
  "influenza",
  "flu",
  "covid",
  "dengue",
  "malaria",
  "typhoid",
  "tuberculosis",
  "jaundice",
  "hepatitis",
  "pneumonia",
  "bronchitis",
  "hiv",
  "common cold",
  "colds",
  "cough",
  "fevers?",
  "(?:chronic|back|joint|knee|neck|nerve|muscle|period|menstrual) pain",
  "inflammation",
  "allerg(?:y|ies)",
  "ulcers?",
  "gout",
  "lupus",
  "thyroid",
  "ana?emia",
  "cholesterol",
  "obesity",
  "pcos",
  "pcod",
  "endometriosis",
  "infertility",
  "erectile dysfunction",
  "piles",
  "ha?emorrhoids",
  "fistula",
  "constipation",
  "bloating",
  "gastritis",
  "kidney (?:stones?|disease|failure)",
  "gallstones?",
  "fatty liver",
  "liver (?:disease|cirrhosis)",
  "sciatica",
  "hernia",
  "osteoporosis",
  "paralysis",
  "cataracts?",
  "glaucoma",
  "hair (?:fall|loss)",
  "baldness",
  "nausea",
  "vertigo",
  "tinnitus",
  "seizures?",
  "epilepsy",
  "autoimmune",
  "(?:medical|skin|chronic) conditions?",
];

const EVERYDAY_CONDITIONS = [
  "anxiety",
  "depression",
  "pain",
  "headaches?",
  "fatigue",
  "burnout",
  "stress",
  "disease",
  "diseases",
  "illness(?:es)?",
  "disorders?",
  "syndromes?",
  "symptoms?",
  "scars?",
  "wounds?",
  "bruises?",
  "sunburn",
  "rash(?:es)?",
  "virus(?:es)?",
  "bacteria",
  "a cold",
  "mental health",
  "gut health",
];

const CLEAR = `(?:${CLEAR_CONDITIONS.join("|")})`;
const EVERYDAY = `(?:${EVERYDAY_CONDITIONS.join("|")})`;
const ANY_CONDITION = `(?:${[...CLEAR_CONDITIONS, ...EVERYDAY_CONDITIONS].join("|")})`;
const CURE_VERB = "(?:cur(?:e|es|ed|ing))";
const HEALTH_VERB =
  "(?:cur(?:e|es|ed|ing)|heal(?:s|ed|ing)?|treat(?:s|ed|ing)?|prevent(?:s|ed|ing)?|revers(?:e|es|ed|ing)|eliminat(?:e|es|ed|ing)|diagnos(?:e|es|ed|ing)|remed(?:y|ies|ied|ying)|eradicat(?:e|es|ed|ing)|banish(?:es|ed|ing)?|reliev(?:e|es|ed|ing))";
const MEDICINE = "(?:insulin|medicines?|medications?|tablets|pills|inhalers?|dialysis)";
const gap = (max: number) => `(?:\\s+[^\\s]+){0,${max}}?\\s+`;

const HEALTH_CONTEXT_RE =
  /\b(?:teas?|herbs?|herbal|powders?|oils?|supplements?|vitamins?|capsules?|tablets?|juices?|drinks?|diets?|balms?|extracts?|ayurved\w*|homeopath\w*|panchakarma|turmeric|ashwagandha|giloy|neem|tulsi|triphala|amla|yoga|pranayama|meditation|massages?|naturally|medicines?|remedy|remedies|(?:daily|morning) walks?)\b/;

const CLINICIAN_RE = /\b(?:hospitals?|clinics?|doctors?|physicians?|nurses?|surgeons?|therapists?|psychiatrists?|specialists?)\b/;

const SAFE_CURE_RE =
  /\b(?:ham|meats?|bacon|sausages?|fish|salmon|leather|tobacco|concrete|cement|resins?|epoxy|glue|adhesives?|paint|coatings?|rubber|ink|boredom|boring|procrastination|in|at|under|within|overnight|slowly|quickly|faster|for)\b/;

const NEGATED_RE = /\b(?:no|never|cannot|can't|doesn't|don't|didn't|won't|isn't|not(?!\s+(?:just|only)\b))\s+(?:[a-z0-9']+\s+)?$/;

type HealthRule = { re: RegExp; accept?: (match: string, sentence: string) => boolean };

const rule = (source: string, accept?: HealthRule["accept"]): HealthRule => ({ re: new RegExp(`\\b${source}`, "g"), accept });
const isClinicalCare = (match: string, sentence: string) => /^(?:treat|diagnos)/.test(match) && CLINICIAN_RE.test(sentence);
const isPastCare = (match: string) => /^treated for\b/.test(match);

const HEALTH_RULES: HealthRule[] = [
  rule(`${CURE_VERB}${gap(6)}${ANY_CONDITION}\\b`),
  rule(`${HEALTH_VERB}${gap(6)}${CLEAR}\\b`, (m, s) => !isPastCare(m) && !isClinicalCare(m, s)),
  rule(`${HEALTH_VERB}${gap(4)}${EVERYDAY}\\b`, (m, s) => HEALTH_CONTEXT_RE.test(s) && !isPastCare(m) && !isClinicalCare(m, s)),
  rule("cures(?:\\s+[^\\s]+){1,3}", (m) => !SAFE_CURE_RE.test(m)),
  rule(`(?:cure|remedy|treatment|solution)\\s+(?:for|of)\\s+(?:[^\\s]+\\s+){0,3}?${CLEAR}\\b`, (_, s) => !CLINICIAN_RE.test(s)),
  rule(`(?:cure|remedy|treatment)\\s+(?:for|of)\\s+(?:[^\\s]+\\s+){0,3}?${EVERYDAY}\\b`, (_, s) => HEALTH_CONTEXT_RE.test(s)),
  rule(`${ANY_CONDITION}${gap(3)}(?:cured|healed|reversed|reversal|eradicated)\\b`),
  rule(`(?:get\\s+rid\\s+of|goodbye\\s+to|relief\\s+from|kills|stops|removes|melts|dissolves)\\s+(?:[^\\s]+\\s+){0,2}?${CLEAR}\\b`),
  rule(`fights?\\s+(?:[^\\s]+\\s+){0,2}?${CLEAR}\\b`, (_, s) => HEALTH_CONTEXT_RE.test(s)),
  rule(`${CLEAR}\\s+(?:is|was|are|were)\\s+(?:now\\s+|completely\\s+)?gone\\b`),
  rule("(?:lowers?|controls?|reduces?)\\s+(?:[^\\s]+\\s+){0,2}?(?:blood (?:pressure|sugar)|bp|cholesterol)\\b"),
  rule(`(?:no\\s+more|throw\\s+away\\s+your|(?:stop|quit)\\s+(?:taking\\s+)?(?:your\\s+)?)\\s*(?:[^\\s]+\\s+)?${MEDICINE}\\b`),
  rule("(?:guaranteed\\s+weight\\s+loss|weight\\s+loss\\s+guaranteed)\\b"),
];

function healthSentences(lower: string): string[] {
  return lower
    .replace(/\n\s*\n/g, " . ")
    .replace(/[*_~`"\u201C\u201D#()[\]:\u2013\u2014-]/g, " ")
    .replace(/,/g, " , ")
    .split(/[.!?;]+(?=\s|$)/)
    .map((sentence) => sentence.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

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
  for (const sentence of healthSentences(lower)) {
    for (const { re, accept } of HEALTH_RULES) {
      for (const match of sentence.matchAll(re)) {
        if (NEGATED_RE.test(sentence.slice(0, match.index))) continue;
        if (!accept || accept(match[0], sentence)) return match[0].trim();
      }
    }
  }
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
