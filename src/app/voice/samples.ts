export const MIN_SAMPLES = 3;
export const MAX_SAMPLES = 5;
export const MAX_SAMPLE_CHARS = 5000;

export type SampleCheck = {
  trimmed: string[];
  filled: number;
  tooLong: number[];
  ready: boolean;
};

export function checkSamples(samples: readonly string[]): SampleCheck {
  const trimmed = samples.map((s) => s.trim());
  const filled = trimmed.filter((s) => s !== "").length;
  const tooLong = trimmed.flatMap((s, i) => (s.length > MAX_SAMPLE_CHARS ? [i] : []));
  const countOk = samples.length >= MIN_SAMPLES && samples.length <= MAX_SAMPLES;
  return { trimmed, filled, tooLong, ready: countOk && filled === samples.length && tooLong.length === 0 };
}

export function sampleHint(samples: readonly string[], check: SampleCheck = checkSamples(samples)): string {
  if (check.tooLong.length > 0) {
    return `Shorten sample ${check.tooLong[0] + 1} to ${MAX_SAMPLE_CHARS.toLocaleString("en-US")} characters or fewer.`;
  }
  if (check.filled < samples.length) return `Fill in every sample box to continue. ${check.filled} of ${samples.length} filled.`;
  return `${samples.length} samples ready.`;
}
