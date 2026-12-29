"use client";

import { Button, Dialog } from "@/components/ui";
import type { WeekModel } from "./use-week";

export function ReplacePillarDialog({ model }: { model: WeekModel }) {
  const { week, replacing, cancelReplace, generate } = model;
  return (
    <Dialog
      open={replacing !== null}
      onClose={cancelReplace}
      size="sm"
      title={`Replace the pillar for ${week}?`}
      description="This week already has a pillar draft."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={cancelReplace}>
            Keep current pillar
          </Button>
          <Button type="button" variant="primary" icon="wand-sparkles" onClick={() => replacing && void generate(replacing, { confirmReplace: true })}>
            Replace pillar
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">
        A new pillar is written from this brief. The current pillar is kept as a backup file in content/weeks/{week}.
        {replacing === "all" && " Draft posts are rewritten too. Reviewed and exported posts are kept."}
      </p>
    </Dialog>
  );
}
