import { fail, type State } from "./types";

export const STATES: State[] = [
  { name: "settings-filled", path: "/settings" },
  {
    name: "settings-error",
    path: "/settings",
    table: { "GET /api/settings": fail(500, "Could not load workspace settings.") },
  },
];
