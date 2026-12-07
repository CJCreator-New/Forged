import { connection } from "next/server";
import { listSwitches, type SwitchRow } from "../lib/features/switches";
import { logStructured } from "../lib/observability";

export async function loadSwitches(list: () => SwitchRow[] = listSwitches): Promise<SwitchRow[] | null> {
  await connection();
  try {
    return list();
  } catch (err) {
    logStructured("page.features_failed", { error: err instanceof Error ? `${err.name}: ${err.message}` : String(err) });
    return null;
  }
}
