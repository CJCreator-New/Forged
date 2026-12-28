import type { Step } from "../../components/ui/Stepper";
import { countLabel } from "./helpers";

export type View = "topic" | "angles" | "drafts";
export type FlowBusy = "" | "angles" | "draft";

export type StepFacts = {
  view: View;
  busy: FlowBusy;
  topic: string;
  angleCount: number;
  picked: string;
  draftCount: number;
  passCount: number;
};

const ORDER: readonly View[] = ["topic", "angles", "drafts"];
const LABEL: Record<View, string> = { topic: "Topic", angles: "Angle", drafts: "Drafts" };
const HINT: Record<View, string> = { topic: "What to post about", angles: "How to tell it", drafts: "One per channel" };

export function reached(view: View, f: Pick<StepFacts, "angleCount" | "draftCount">): boolean {
  if (view === "topic") return true;
  if (view === "angles") return f.angleCount > 0;
  return f.draftCount > 0;
}

export function stepDetail(view: View, f: StepFacts): string {
  if (view === "topic") return f.view !== "topic" && f.topic ? f.topic : HINT.topic;
  if (view === "angles") {
    if (f.busy === "angles") return "Getting angles…";
    if (f.picked && (f.busy === "draft" || f.draftCount > 0)) return f.picked;
    if (f.angleCount > 0) return `${countLabel(f.angleCount, "angle", "angles")} to choose from`;
    return HINT.angles;
  }
  if (f.busy === "draft") return "Drafting…";
  if (f.draftCount > 0) return `${f.passCount} of ${f.draftCount} pass checks`;
  return HINT.drafts;
}

export function buildSteps(f: StepFacts, go: (view: View) => void): Step[] {
  const at = ORDER.indexOf(f.view);
  return ORDER.map((id, i) => {
    const state: Step["state"] = id === f.view ? "current" : i < at || reached(id, f) ? "done" : "todo";
    const selectable = state === "done" && f.busy === "" && reached(id, f);
    return {
      id,
      label: LABEL[id],
      detail: stepDetail(id, f),
      state,
      action: selectable ? (i < at ? "Change" : "View") : undefined,
      onSelect: selectable ? () => go(id) : undefined,
    };
  });
}
