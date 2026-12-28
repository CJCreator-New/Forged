import { describe, expect, it } from "vitest";
import { buildSteps, reached, stepDetail, type StepFacts, type View } from "./step-model";

const start: StepFacts = { view: "topic", busy: "", topic: "", angleCount: 0, picked: "", draftCount: 0, passCount: 0 };
const states = (f: StepFacts) => buildSteps(f, () => {}).map((s) => s.state);
const actions = (f: StepFacts) => buildSteps(f, () => {}).map((s) => s.action);

describe("daily step model", () => {
  it("starts on the topic with the later steps locked", () => {
    const steps = buildSteps(start, () => {});
    expect(steps.map((s) => s.label)).toEqual(["Topic", "Angle", "Drafts"]);
    expect(steps.map((s) => s.state)).toEqual(["current", "todo", "todo"]);
    expect(steps.every((s) => s.onSelect === undefined && s.action === undefined)).toBe(true);
    expect(steps.map((s) => s.detail)).toEqual(["What to post about", "How to tell it", "One per channel"]);
  });

  it("collapses the topic into its value once angles are shown", () => {
    const f: StepFacts = { ...start, view: "angles", topic: "Ops automation", angleCount: 5 };
    expect(states(f)).toEqual(["done", "current", "todo"]);
    expect(actions(f)).toEqual(["Change", undefined, undefined]);
    expect(stepDetail("topic", f)).toBe("Ops automation");
    expect(stepDetail("angles", f)).toBe("5 angles to choose from");
    expect(stepDetail("angles", { ...f, angleCount: 1 })).toBe("1 angle to choose from");
  });

  it("shows the chosen angle and the check count on the drafts step", () => {
    const f: StepFacts = { ...start, view: "drafts", topic: "Ops", angleCount: 5, picked: "The week-two cliff", draftCount: 3, passCount: 2 };
    expect(states(f)).toEqual(["done", "done", "current"]);
    expect(actions(f)).toEqual(["Change", "Change", undefined]);
    expect(stepDetail("angles", f)).toBe("The week-two cliff");
    expect(stepDetail("drafts", f)).toBe("2 of 3 pass checks");
  });

  it("keeps later work reachable after going back", () => {
    const f: StepFacts = { ...start, view: "topic", topic: "Ops", angleCount: 5, picked: "The week-two cliff", draftCount: 3, passCount: 3 };
    expect(states(f)).toEqual(["current", "done", "done"]);
    expect(actions(f)).toEqual([undefined, "View", "View"]);
    expect(stepDetail("topic", f)).toBe("What to post about");
    const back: StepFacts = { ...f, view: "angles" };
    expect(states(back)).toEqual(["done", "current", "done"]);
    expect(actions(back)).toEqual(["Change", undefined, "View"]);
  });

  it("locks every step while a request is running", () => {
    const loading: StepFacts = { ...start, view: "angles", busy: "angles", topic: "Ops" };
    expect(states(loading)).toEqual(["done", "current", "todo"]);
    expect(buildSteps(loading, () => {}).every((s) => s.onSelect === undefined)).toBe(true);
    expect(stepDetail("angles", loading)).toBe("Getting angles…");
    const drafting: StepFacts = { ...start, view: "drafts", busy: "draft", topic: "Ops", angleCount: 5, picked: "A" };
    expect(buildSteps(drafting, () => {}).every((s) => s.onSelect === undefined)).toBe(true);
    expect(stepDetail("angles", drafting)).toBe("A");
    expect(stepDetail("drafts", drafting)).toBe("Drafting…");
  });

  it("leaves a failed step behind without a way forward", () => {
    const failed: StepFacts = { ...start, view: "angles", topic: "Ops" };
    expect(states(failed)).toEqual(["done", "current", "todo"]);
    expect(states({ ...failed, view: "topic" })).toEqual(["current", "todo", "todo"]);
    const noDrafts: StepFacts = { ...start, view: "drafts", topic: "Ops", angleCount: 5, picked: "A" };
    expect(states(noDrafts)).toEqual(["done", "done", "current"]);
    expect(actions(noDrafts)).toEqual(["Change", "Change", undefined]);
  });

  it("calls back with the step that was chosen", () => {
    const seen: View[] = [];
    const steps = buildSteps({ ...start, view: "drafts", topic: "Ops", angleCount: 5, picked: "A", draftCount: 3 }, (v) => seen.push(v));
    steps[0].onSelect?.();
    steps[1].onSelect?.();
    expect(seen).toEqual(["topic", "angles"]);
  });

  it("knows which steps have something to show", () => {
    expect(reached("topic", start)).toBe(true);
    expect(reached("angles", start)).toBe(false);
    expect(reached("angles", { angleCount: 1, draftCount: 0 })).toBe(true);
    expect(reached("drafts", { angleCount: 1, draftCount: 0 })).toBe(false);
    expect(reached("drafts", { angleCount: 1, draftCount: 3 })).toBe(true);
  });
});
