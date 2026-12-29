import type { Page, Route } from "@playwright/test";
import type { ApiTable } from "../../e2e/helpers";

export type State = { name: string; path: string; table?: ApiTable; act?: (page: Page) => Promise<void>; settle?: boolean; held?: string[] };

export const fail = (status: number, error: string) => async (route: Route) => {
  await route.fulfill({ status, json: { error } });
};

export const hold = () => new Promise<never>(() => {});
