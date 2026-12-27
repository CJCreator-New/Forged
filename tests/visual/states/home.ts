import { baseTable, voiceEmpty } from "../mocks";
import { type State } from "./types";

export const STATES: State[] = [
  { name: "home-filled", path: "/" },
  { name: "home-empty", path: "/", table: { ...baseTable({ voice: voiceEmpty, weeks: [] }) } },
];
