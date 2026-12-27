import { describe, expect, it } from "vitest";
import { filterCommands, type Command } from "./command-palette";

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
