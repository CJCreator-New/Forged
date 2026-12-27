import { STATES as carousel } from "./carousel";
import { STATES as daily } from "./daily";
import { STATES as home } from "./home";
import { STATES as settings } from "./settings";
import { STATES as voice } from "./voice";
import { STATES as week } from "./week";
import type { State } from "./types";

export type { State };
export const STATES: State[] = [...home, ...daily, ...carousel, ...week, ...settings, ...voice];
