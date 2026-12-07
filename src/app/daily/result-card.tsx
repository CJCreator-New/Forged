"use client";

import { Card } from "@/components/ui";
import { platformLabel } from "@/lib/client/parsers";
import { ActionsBar } from "./actions-bar";
import { CardHeader, LintSummary } from "./card-header";
import { CardMessages } from "./card-messages";
import { DraftBodyEditor } from "./draft-body-editor";
import { HumaniseDiff } from "./humanise-diff";
import { ReviewBar } from "./review-bar";
import { useCardCore } from "./use-card-core";
import { useDraftBody } from "./use-draft-body";
import { useHumanise, useLengthRegen } from "./use-rewrites";
import { useReviewMeta } from "./use-review-meta";
import { useVariants } from "./use-variants";
import { VariantsPanel } from "./variants-panel";
import type { DraftResult, PostLength } from "./helpers";

type ResultCardProps = { r: DraftResult; date: string; usedTopic: string; picked: string; defaultLength: PostLength };

export default function ResultCard({ r, date, usedTopic, picked, defaultLength }: ResultCardProps) {
  const name = platformLabel(r.platform);
  const core = useCardCore(r, date);
  const meta = useReviewMeta(r, date, core);
  const body = useDraftBody(r, core, meta.resetReview);
  const { reviewRequired } = meta;
  const length = useLengthRegen(r, date, defaultLength, core, { body, reviewRequired, usedTopic, picked });
  const { activeLength } = length;
  const humanise = useHumanise(r, date, core, { body, reviewRequired, activeLength });
  const variants = useVariants(r, date, core, { body, usedTopic, picked, activeLength });

  async function handleRelint() {
    const done = await core.run("lint", async () => {
      await core.runLint(body.currentBody, reviewRequired, activeLength);
      return true;
    });
    if (done) core.setStatus("Lint updated.");
  }

  const relint = (required: boolean) => core.runLint(body.currentBody, required, activeLength);
  const { hard, passed } = core.lint;
  const hardListId = `lint-hard-${r.platform}`;
  const hasPath = r.path !== "";

  return (
    <Card as="li" pad="p-5">
      <CardHeader
        name={name}
        hasPath={hasPath}
        activeLength={activeLength}
        charCount={body.currentBody.length}
        reviewRequired={reviewRequired}
        reviewed={meta.reviewed}
        exported={meta.exported}
        passed={passed}
      />

      <LintSummary path={r.path} lint={core.lint} hardListId={hardListId} notes={r.notes} />

      {hasPath && (
        <div className="mt-4 flex flex-col gap-4">
          <DraftBodyEditor
            name={name}
            body={body.currentBody}
            editing={body.editing}
            copied={body.copied}
            onCopy={body.copy}
            onToggleEditing={() => void body.toggleEditing()}
            onChange={body.setCurrentBody}
          />

          <ActionsBar
            platform={r.platform}
            busy={core.busy}
            selectedLength={length.selectedLength}
            onSelectLength={length.setSelectedLength}
            hasDiff={humanise.diff !== null}
            showDiff={humanise.showDiff}
            onToggleDiff={humanise.toggleDiff}
            onHumanise={humanise.humanise}
            onRelint={handleRelint}
            onGenerateVariants={variants.generate}
            onRegenerateLength={length.regenerate}
            onExport={() => meta.exportPost(body.saveEdits)}
            exportDisabled={core.isBusy || !date || hard.length > 0}
            describedBy={hard.length > 0 ? hardListId : undefined}
          />

          <CardMessages
            error={core.error}
            humaniseNote={humanise.humaniseNote}
            lengthNote={length.lengthNote}
            variantNote={variants.variantNote}
            status={core.status}
            exportPath={meta.exportPath}
          />

          {humanise.showDiff && humanise.diff && <HumaniseDiff diff={humanise.diff} />}

          {variants.variants.length > 0 && (
            <VariantsPanel variants={variants.variants} selectedIndex={variants.selectedVariantIndex} isBusy={core.isBusy} onSelect={variants.select} />
          )}

          <ReviewBar
            platform={r.platform}
            isBusy={core.isBusy}
            reviewRequired={reviewRequired}
            reviewed={meta.reviewed}
            editRating={meta.editRating}
            onReviewRequiredChange={(next) => meta.changeReviewRequired(next, relint)}
            onReviewedChange={meta.changeReviewed}
            onEditRatingChange={(rating) => void meta.changeEditRating(rating)}
          />
        </div>
      )}
    </Card>
  );
}
