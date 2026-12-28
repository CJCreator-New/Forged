import { DATE, draftsOk, ideasOk } from "../mocks";

export const never = () => new Promise<never>(() => {});

const [linkedin, instagram, facebook] = draftsOk.draftResults;

export const draftsMixed = {
  draftResults: [
    { ...linkedin, variants: 0, selected_variant_index: undefined, review_required: true, status: "reviewed" },
    {
      ...instagram,
      body: "Speed up the wait, not the work 🚀\n\nMost delays live in handoffs.\nTime them first.\n\n#operations #automation #productivity #ops #workflow #teams",
      passed: false,
      hard: [
        { id: "H1", message: "Contains an emoji." },
        { id: "H4", message: "More than five hashtags." },
      ],
      soft: [{ id: "S1", message: "AI-tell word: leverage." }],
      notes: ["length_miss"],
      variants: 0,
      selected_variant_index: undefined,
    },
    { ...facebook, path: "", body: "", passed: false, variants: 0, selected_variant_index: undefined, notes: ["error: model failed"] },
  ],
};

export const draftsHumanised = {
  draftResults: draftsOk.draftResults.map((r) => ({
    ...r,
    variants: 0,
    selected_variant_index: undefined,
    rawBody: r.body.replace("Most automation projects", "In today's fast-paced world, most automation projects").replace("Time the waiting", "It is worth noting that you should time the waiting"),
  })),
};

const LONG_WORD = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";
const LONG_URL = "https://example.com/reports/2026/operations/handoffs-and-queues/a-very-long-path-that-does-not-break-anywhere-at-all?utm_source=newsletter&utm_campaign=ops-automation";

export const LONG_TOPIC = `Why ${LONG_WORD} teams keep automating the step that was never slow, and what a two-day wait for a ten-minute reply says about how requests move between operations, finance and delivery when nobody owns the queue`;

export const ideasLong = {
  ...ideasOk,
  topic: LONG_TOPIC,
  path: `ideas/${DATE}-why-teams-keep-automating-the-step-that-was-never-slow.md`,
  angles: [
    {
      title: `The ${LONG_WORD} problem: every team has automated its own step and nobody has looked at the forty hours of waiting in between them`,
      hooks: [
        "Most automation projects speed up the step that was never slow, and then report the saving as if the whole process had become faster for the customer.",
        `See ${LONG_URL}`,
        "Before you buy another tool, time the waiting.",
      ],
      format: "text",
      why_it_could_travel: "Names a common mistake that ops leaders recognise, and gives them a number they can check against their own process this week without asking for budget.",
      source_urls: [LONG_URL, "https://www.example.org/queues"],
    },
    ...ideasOk.angles,
    {
      title: "Count the queues",
      hooks: ["Every handoff is a queue.", "Queues hide in inboxes.", "Count them."],
      format: "text",
      why_it_could_travel: "",
      source_urls: [],
    },
    {
      title: "A week of waiting, drawn as seven slides",
      hooks: ["Monday: the request lands.", "Wednesday: someone reads it.", "Friday: it moves."],
      format: "carousel",
      why_it_could_travel: "A simple story format.",
      source_urls: [],
    },
  ],
};

const LONG_BODY = [
  `Most automation projects speed up the step that was never slow. ${LONG_WORD}.`,
  "The real delay sits in the handoff between teams. A request waits two days for a reply that takes ten minutes to write. Then it waits again for an approval that takes thirty seconds to give. Then it waits a third time because the person who has to act on it was never told it had arrived.",
  `Read the full write-up: ${LONG_URL}`,
  "Time the waiting before you buy another tool.\n\nThree things to measure this week:\n1. How long a request sits before anyone reads it.\n2. How long an approval sits before anyone gives it.\n3. How many times the same request is explained to a new person.",
  "Where does your team's work sit still the longest?",
].join("\n\n");

export const draftsLong = {
  draftResults: [
    {
      ...linkedin,
      path: `daily/${DATE}/versions/2026-11-30T09-00-00-000Z/linkedin-with-a-very-long-file-name-that-keeps-going.md`,
      body: LONG_BODY,
      length: "long",
      passed: false,
      review_required: true,
      hard: [
        { id: "H2", message: `Contains a link that is longer than the channel allows: ${LONG_URL}` },
        { id: "H5", message: "The hook is longer than the 210 characters LinkedIn shows before the fold, so most readers will never see the end of the first sentence." },
      ],
      soft: [
        { id: "S1", message: "AI-tell word: leverage." },
        { id: "S2", message: "Hook is longer than the visible limit." },
        { id: "S3", message: "Three sentences in a row start with the same word." },
      ],
      notes: ["voice_missing", "length_miss", "variant_dropped"],
      variants: [
        { variant_index: 1, hook: LONG_BODY.split("\n")[0], body: LONG_BODY, lint: { hard: [{ id: "H2", message: "Contains a link that is longer than the channel allows." }], soft: [], passed: false } },
        {
          variant_index: 2,
          hook: "The bottleneck is the handoff, not the task, and it has been the handoff for as long as anyone on the team can remember.",
          body: `The bottleneck is the handoff, not the task.\n\n${LONG_BODY}`,
          lint: { hard: [], soft: [{ id: "S2", message: "Hook is longer than the visible limit." }], passed: true },
        },
        { variant_index: 3, hook: "Time the waiting.", body: "Time the waiting.\n\nThen fix one queue.", lint: { hard: [], soft: [], passed: true } },
      ],
      selected_variant_index: 1,
    },
    instagram,
    facebook,
  ],
};
