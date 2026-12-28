import { describe, expect, it, vi } from "vitest";
import { filterCommands, scrollOptionIntoView, type Command } from "./command-palette";

const noop = () => {};
const COMMANDS: Command[] = [
  { id: "go-daily", label: "Daily", group: "Go to", icon: "pen-line", run: noop },
  { id: "go-week", label: "Week", group: "Go to", icon: "calendar-days", run: noop },
  { id: "theme", label: "Switch to dark theme", group: "Appearance", icon: "moon", keywords: "light mode", run: noop },
];

describe("filterCommands", () => {
  it("returns everything for an empty query", () => {
    expect(filterCommands(COMMANDS, "  ").map((c) => c.id)).toEqual(["go-daily", "go-week", "theme"]);
  });
  it("matches label, group and keywords without case", () => {
    expect(filterCommands(COMMANDS, "WEEK").map((c) => c.id)).toEqual(["go-week"]);
    expect(filterCommands(COMMANDS, "go to").map((c) => c.id)).toEqual(["go-daily", "go-week"]);
    expect(filterCommands(COMMANDS, "mode").map((c) => c.id)).toEqual(["theme"]);
  });
  it("returns nothing when no command matches", () => {
    expect(filterCommands(COMMANDS, "zzz")).toEqual([]);
  });
});

describe("scrollOptionIntoView", () => {
  it("scrolls the highlighted option into view using nearest block alignment", () => {
    const scrollIntoView = vi.fn();
    scrollOptionIntoView({ scrollIntoView });
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
  });
  it("is a no-op for missing elements or environments without scrollIntoView", () => {
    expect(() => scrollOptionIntoView(null)).not.toThrow();
    expect(() => scrollOptionIntoView(undefined)).not.toThrow();
    expect(() => scrollOptionIntoView({})).not.toThrow();
  });
});
