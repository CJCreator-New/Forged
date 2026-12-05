import { describe, expect, it, vi } from "vitest";
import { type ActionEvent, type ActionState, actionReducer, initialActionState, runAction } from "./use-action";

type K = "save" | "load";

function harness() {
  let state: ActionState<K> = { ...initialActionState<K>(), error: "old error", status: "old status" };
  const events: ActionEvent<K>[] = [];
  const dispatch = (e: ActionEvent<K>) => {
    events.push(e);
    state = actionReducer(state, e);
  };
  return { get: () => state, dispatch, events };
}

describe("actionReducer", () => {
  it("start clears error and status unless told not to", () => {
    const s = { busy: "" as const, error: "e", status: "s" };
    expect(actionReducer<K>(s, { type: "start", key: "save", clear: true })).toEqual({ busy: "save", error: "", status: "" });
    expect(actionReducer<K>(s, { type: "start", key: "save", clear: false })).toEqual({ busy: "save", error: "e", status: "s" });
  });
  it("end only clears busy", () => {
    expect(actionReducer<K>({ busy: "save", error: "e", status: "s" }, { type: "end" })).toEqual({ busy: "", error: "e", status: "s" });
  });
});

describe("runAction", () => {
  it("sets busy during the call and clears it after, returning the result", async () => {
    const h = harness();
    let seen = "";
    const out = await runAction(() => h.get().busy, h.dispatch, "save", async () => {
      seen = h.get().busy;
      return 42;
    });
    expect(out).toBe(42);
    expect(seen).toBe("save");
    expect(h.get()).toEqual({ busy: "", error: "", status: "" });
  });
  it("guard skips while another action is busy", async () => {
    const h = harness();
    h.dispatch({ type: "start", key: "load", clear: false });
    const fn = vi.fn(async () => 1);
    expect(await runAction(() => h.get().busy, h.dispatch, "save", fn)).toBeUndefined();
    expect(fn).not.toHaveBeenCalled();
    expect(h.get().busy).toBe("load");
  });
  it("guard: false runs anyway; clear: false keeps messages", async () => {
    const h = harness();
    h.dispatch({ type: "start", key: "load", clear: false });
    const fn = vi.fn(async () => 1);
    await runAction(() => h.get().busy, h.dispatch, "save", fn, { guard: false, clear: false });
    expect(fn).toHaveBeenCalled();
    expect(h.get().error).toBe("old error");
  });
  it("a throw ends busy, keeps the error fn set, and resolves undefined", async () => {
    const h = harness();
    const out = await runAction(() => h.get().busy, h.dispatch, "save", async () => {
      h.dispatch({ type: "error", value: "Could not save." });
      throw new Error("boom");
    });
    expect(out).toBeUndefined();
    expect(h.get()).toEqual({ busy: "", error: "Could not save.", status: "" });
  });
});
