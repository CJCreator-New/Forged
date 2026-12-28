const GEMMA_31 = "openrouter:google/gemma-4-31b-it:free";
const GEMMA_26 = "openrouter:google/gemma-4-26b-a4b-it:free";
const NEMOTRON_FAST = "openrouter:nvidia/nemotron-3.5-lightning:free";
const NEMOTRON_ULTRA = "openrouter:nvidia/nemotron-3-ultra-550b-a55b:free";
const ERNIE = "openrouter:baidu/ernie-5.5-flash-preview:free";
const LONG_EXAMPLE = "openrouter:example-org/an-example-model-identifier-that-is-far-too-long-to-fit-on-one-line-anywhere-128k:free";

export const settingsLong = {
  keys: { openrouter: true, anthropic: true, openai: true, tavily: true, firecrawl: true },
  models: {
    ideas: { primary: GEMMA_31, fallback: [NEMOTRON_FAST, GEMMA_26, ERNIE, NEMOTRON_ULTRA] },
    pillar: { primary: NEMOTRON_ULTRA, fallback: [GEMMA_31, ERNIE] },
    adapt: { primary: GEMMA_26, fallback: [NEMOTRON_ULTRA, GEMMA_31] },
    slides: { primary: ERNIE, fallback: [GEMMA_26, NEMOTRON_FAST] },
    humanise: { primary: GEMMA_31, fallback: [NEMOTRON_ULTRA] },
    variants: { primary: NEMOTRON_FAST, fallback: [ERNIE, GEMMA_26] },
    voice: { primary: LONG_EXAMPLE, fallback: [LONG_EXAMPLE, GEMMA_31] },
    a_custom_task_with_a_very_long_name_for_wrapping: { primary: GEMMA_31, fallback: [] },
  },
  searchCalls: { tavily: 12480, firecrawl: 3096, total: 15576 },
};

export const settingsEmpty = {
  keys: { openrouter: false, anthropic: false, openai: false, tavily: false, firecrawl: false },
  models: {},
  searchCalls: { tavily: 0, firecrawl: 0, total: 0 },
};
