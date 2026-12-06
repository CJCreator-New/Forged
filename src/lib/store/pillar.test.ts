import { promises as fs } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { NotFoundError } from "../http/errors";
import { resolveContentPath } from "./paths";
import { getWeekDates, readPillar, savePillar, updatePillarBody, updateWeekPost } from "./weeks";

const WEEK = "2097-W11";

afterEach(async () => {
  await fs.rm(resolveContentPath(`weeks/${WEEK}`), { recursive: true, force: true });
});

describe("pillar store", () => {
  it("readPillar throws NotFoundError when the pillar is missing", async () => {
    await expect(readPillar(WEEK)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("updatePillarBody keeps the existing front matter and replaces the body", async () => {
    await savePillar(WEEK, { topic: "Ops", angle: "Clarity", model: "openrouter/x", created: "2097-03-01T00:00:00.000Z", body: "Old" });
    await updatePillarBody(WEEK, "  New body  ");
    const doc = await readPillar(WEEK);
    expect(doc.data).toMatchObject({ topic: "Ops", angle: "Clarity", model: "openrouter/x", created: "2097-03-01T00:00:00.000Z" });
    expect(doc.body.trim()).toBe("New body");
  });

  it("updatePillarBody creates a manual pillar when none exists", async () => {
    await updatePillarBody(WEEK, "Fresh");
    expect((await readPillar(WEEK)).data).toMatchObject({ model: "manual", topic: "", angle: "" });
  });

  it("updateWeekPost throws NotFoundError for a missing post", async () => {
    await expect(updateWeekPost(WEEK, getWeekDates(WEEK)[0], "linkedin", { status: "reviewed" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
