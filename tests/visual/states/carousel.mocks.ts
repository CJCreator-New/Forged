import { DATE } from "../mocks";

export const SAVE_OK = { ok: true, message: "Saved." };

const LONG_SLIDES = [
  { type: "cover", title: "Five handoffs that quietly cost every ops team a full week", body: "Where the work actually waits\nWhy nobody sees it\nWhat to measure first" },
  { type: "point", title: "Request intake sits in a shared inbox that nobody owns", body: "Two days pass before anyone reads it\nThe requester follows up twice\nBoth messages wait as well" },
  { type: "point", title: "Approvals depend on one person who is always in meetings", body: "Every request joins a single queue\nUrgent items skip the line\nEverything else slips to next week" },
  { type: "stat", title: "62%", body: "of cycle time is spent waiting\nnot working" },
  { type: "point", title: "Handover to delivery loses the context that took days to build", body: "A ticket holds the title and little else\nDelivery asks the same questions again" },
  { type: "quote", title: "Count the queues, not the steps, and the week appears.", body: "" },
  { type: "point", title: "Review happens in batches because reviewers protect focus", body: "Batches feel efficient to the reviewer\nThey add a day for everyone else" },
  { type: "point", title: "Release waits for a window that was set two years ago", body: "Nobody remembers why it is Thursday\nA rule outlived its reason" },
  { type: "point", title: "Supercalifragilisticexpialidocious-handoffs-with-no-spaces", body: "Averyveryverylongunbrokenwordthatmustwrapinsidethecardwithoutoverflowing" },
  { type: "cta", title: "Which of these five handoffs costs your team the most time?", body: "Reply with the one you would fix first" },
];

export const deckLong = {
  deck: { deck_id: `${DATE}-handoffs-02`, channel: "linkedin", size: { w: 1080, h: 1350 }, theme: "clean-light", slides: LONG_SLIDES },
  path: `daily/${DATE}/decks/linkedin-deck.json`,
};

export const renderOk = {
  skipped: false,
  files: [...Array.from({ length: 7 }, (_, i) => `daily/${DATE}/renders/linkedin/slide-0${i + 1}.png`), `daily/${DATE}/renders/linkedin/deck.pdf`],
};

export const exportJson = {
  deckPath: `daily/${DATE}/decks/linkedin-deck.json`,
  rendersDir: `daily/${DATE}/renders/linkedin`,
  pngs: Array.from({ length: 7 }, (_, i) => `slide-0${i + 1}.png`),
  pdf: `daily/${DATE}/renders/linkedin/deck.pdf`,
  altPath: null,
  altText: "Slide 1: Five handoffs that cost a week. Where work waits.\nSlide 2: Request intake. Two days in a shared inbox.\nSlide 3: Approval. Waiting on one person.",
};
