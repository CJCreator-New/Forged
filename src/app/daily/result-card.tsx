"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Card, Checkbox, Dialog } from "@/components/ui";
import { ActionsBar } from "./actions-bar";
import { CardError, CardStatus, DraftNotes } from "./card-messages";
import { channelStatus, type ChannelSnapshot } from "./channel-status";
import { ChecksCard } from "./checks-card";
import { DraftBody, DraftHeader } from "./draft-body-editor";
import { FileCard } from "./file-card";
import { HumaniseDiff } from "./humanise-diff";
import { draftMeta, type Area } from "./result-card-model";
import { ReviewCard } from "./review-card";
import { useCardCore } from "./use-card-core";
import { useDraftBody } from "./use-draft-body";
import { useHumanise, useLengthRegen } from "./use-rewrites";
import { useReviewMeta } from "./use-review-meta";
import { useVariants } from "./use-variants";
import { VariantsPanel } from "./variants-panel";
import { noteText, type DraftResult, type PostLength, type VariantItem } from "./helpers";

type ResultCardProps = {
  r: DraftResult;
  date: string;
  usedTopic: string;
  picked: string;
  defaultLength: PostLength;
  onSnapshot: (platform: string, snapshot: ChannelSnapshot) => void;
  onRetryChannel?: (platform: string) => void;
  retrying?: boolean;
  retryError?: string;
  onBackToAngles: () => void;
};

type Actions = {
  copy: () => unknown;
  copyPath: () => unknown;
  edit: () => unknown;
  humanise: () => unknown;
  variants: () => unknown;
  selectVariant: (v: VariantItem) => unknown;
  revertOriginal: () => unknown;
  regenerate: () => unknown;
  exportPost: () => unknown;
  relint: () => unknown;
  reviewRequired: (next: boolean) => unknown;
  reviewed: (next: boolean) => unknown;
  rating: (next: number) => unknown;
};

type Attempt = { area: Area; go: (actions: Actions) => unknown };

export default function ResultCard({ r, date, usedTopic, picked, defaultLength, onSnapshot, onRetryChannel, retrying = false, retryError = "", onBackToAngles }: ResultCardProps) {
  const core = useCardCore(r, date);
  const { name } = core;
  const meta = useReviewMeta(r, date, core);
  const body = useDraftBody(r, core, meta.resetReview);
  const { reviewRequired } = meta;
  const length = useLengthRegen(r, date, defaultLength, core, { body, reviewRequired, usedTopic, picked });
  const { activeLength } = length;
  const humanise = useHumanise(r, date, core, { body, reviewRequired, activeLength });
  const variants = useVariants(r, date, core, { body, usedTopic, picked, activeLength });
  const [allowedText, setAllowedText] = useState<string | null>(null);
  const [last, setLast] = useState<Attempt | null>(null);

  const hasPath = r.path !== "";
  const { hard } = core.lint;
  const hasHealthClaim = hard.some((issue) => issue.id === "H4");
  const healthClaimAllowed = hasHealthClaim && allowedText === body.currentBody;
  const blocked = hard.some((issue) => !(healthClaimAllowed && issue.id === "H4"));
  const passed = core.lint.passed || (healthClaimAllowed && !blocked);
  const chars = body.currentBody.length;
  const status = channelStatus({
    hasPath,
    busy: core.isBusy,
    error: core.error !== "",
    passed,
    dirty: body.dirty,
    reviewRequired,
    reviewed: meta.reviewed,
    exported: meta.exported,
  });
  const passes = hasPath && passed;

  useEffect(() => {
    onSnapshot(r.platform, { status, chars, passed: passes });
  }, [onSnapshot, r.platform, status, chars, passes]);

  const relint = (required: boolean) => core.runLint(body.currentBody, required, activeLength);

  async function handleRelint() {
    const ok = await core.run("lint", async () => {
      await core.runLint(body.currentBody, reviewRequired, activeLength);
      return true;
    });
    if (ok) core.done("Checks updated.");
  }

  const actions: Actions = {
    copy: body.copy,
    copyPath: body.copyPath,
    edit: body.toggleEditing,
    humanise: humanise.humanise,
    variants: variants.generate,
    selectVariant: variants.select,
    revertOriginal: variants.revertToOriginal,
    regenerate: length.regenerate,
    exportPost: () => meta.exportPost(body.saveEdits, healthClaimAllowed),
    relint: handleRelint,
    reviewRequired: (next) => meta.changeReviewRequired(next, relint),
    reviewed: meta.changeReviewed,
    rating: meta.changeEditRating,
  };

  function attempt(area: Area, go: Attempt["go"]) {
    core.begin(area);
    setLast({ area, go });
    void go(actions);
  }

  const errorIn = (area: Area) => (core.area === area ? core.error : "");
  const statusIn = (area: Area) => (core.area === area ? core.status : "");
  const retry = last ? () => attempt(last.area, last.go) : undefined;
  const id = (part: string) => `${part}-${r.platform}`;
  const hardListId = id("lint-hard");

  if (!hasPath) {
    return (
      <div className="grid justify-items-start gap-4">
        <Alert mode="bare" role="note" tone="danger" className="w-full">
          <strong className="font-semibold">The {name} draft could not be made.</strong> {r.notes.map(noteText).join(" ")} The other channels are
          not affected. Try this channel again without losing them.
        </Alert>
        <Alert mode="live" className="w-full">
          {retryError}
        </Alert>
        <div className="flex flex-wrap gap-2">
          {onRetryChannel && (
            <Button type="button" variant="primary" icon="rotate-ccw" loading={retrying} disabled={retrying} onClick={() => onRetryChannel(r.platform)}>
              Try {name} again
            </Button>
          )}
          <Button type="button" variant="secondary" icon="arrow-left" onClick={onBackToAngles} disabled={retrying}>
            Back to angles
          </Button>
        </div>
      </div>
    );
  }

  const variant = variants.variants.length > 0 ? variants.selectedVariantIndex : null;

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-[minmax(0,1fr)_18.75rem]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          <Card as="article" aria-labelledby={id("draft-title")} className="@container min-w-0">
            <div className="grid grid-cols-1 gap-4 p-4 sm:p-6">
              <DraftHeader
                name={name}
                headingId={id("draft-title")}
                meta={draftMeta(activeLength, chars, variant)}
                canCopy={body.currentBody !== ""}
                copied={body.copied}
                editing={body.editing}
                saving={body.editing && core.busy === "pick"}
                doneDisabled={body.editing && core.isBusy}
                hasDiff={humanise.diff !== null}
                onCopy={() => attempt("draft", (a) => a.copy())}
                onToggleEditing={() => attempt("draft", (a) => a.edit())}
                onShowDiff={humanise.openDiff}
              />
              <DraftBody name={name} body={body.currentBody} editing={body.editing} busy={core.isBusy} onChange={body.setCurrentBody} />
            </div>
            <div className="border-t border-border p-4 sm:px-6">
              {hasHealthClaim && (
                <Checkbox checked={healthClaimAllowed} disabled={core.isBusy} onChange={(e) => setAllowedText(e.target.checked ? body.currentBody : null)}>
                  Override health claim block for this post
                </Checkbox>
              )}
              <ActionsBar
                name={name}
                busy={core.busy}
                selectedLength={length.selectedLength}
                onSelectLength={length.setSelectedLength}
                onHumanise={() => attempt("draft", (a) => a.humanise())}
                onGenerateVariants={() => attempt("draft", (a) => a.variants())}
                onRegenerateLength={() => attempt("draft", (a) => a.regenerate())}
                onExport={() => attempt("draft", (a) => a.exportPost())}
                exportDisabled={core.isBusy || !date || blocked}
                blocked={blocked}
                describedBy={blocked ? hardListId : undefined}
              />
              <CardError message={errorIn("draft")} onRetry={retry} disabled={core.isBusy} size="sm" />
              <DraftNotes humaniseNote={humanise.humaniseNote} variantNote={variants.variantNote} />
            </div>
          </Card>

          {variants.variants.length > 0 && (
            <VariantsPanel
              name={name}
              headingId={id("variants-title")}
              variants={variants.variants}
              selectedIndex={variants.selectedVariantIndex}
              originalBody={variants.originalBody}
              isBusy={core.isBusy}
              onSelect={(v) => attempt("draft", (a) => a.selectVariant(v))}
              onRevertOriginal={() => attempt("draft", (a) => a.revertOriginal())}
            />
          )}
        </div>

        <aside aria-label={`${name} checks, review and file`} className="grid min-w-0 grid-cols-1 content-start gap-4 @xl:grid-cols-2 @3xl:grid-cols-1">
          <ChecksCard
            name={name}
            headingId={id("checks-title")}
            lint={core.lint}
            hardListId={hardListId}
            notes={r.notes}
            checking={core.busy === "lint"}
            disabled={core.isBusy}
            onRelint={() => attempt("checks", (a) => a.relint())}
            status={<CardStatus message={statusIn("checks")} />}
          >
            <CardError message={errorIn("checks")} onRetry={retry} disabled={core.isBusy} />
          </ChecksCard>
          <ReviewCard
            platform={r.platform}
            headingId={id("review-title")}
            isBusy={core.isBusy}
            reviewRequired={reviewRequired}
            reviewed={meta.reviewed}
            editRating={meta.editRating}
            onReviewRequiredChange={(next) => attempt("review", (a) => a.reviewRequired(next))}
            onReviewedChange={(next) => attempt("review", (a) => a.reviewed(next))}
            onEditRatingChange={(next) => attempt("review", (a) => a.rating(next))}
          >
            <CardStatus message={statusIn("review")} />
            <CardError message={errorIn("review")} onRetry={retry} disabled={core.isBusy} />
          </ReviewCard>
          <FileCard
            headingId={id("file-title")}
            path={r.path}
            exported={meta.exported}
            exportPath={meta.exportPath}
            lengthNote={length.lengthNote}
            onCopyPath={() => attempt("file", (a) => a.copyPath())}
          >
            <CardError message={errorIn("file")} onRetry={retry} disabled={core.isBusy} />
          </FileCard>
        </aside>
      </div>

      <Dialog open={humanise.showDiff && humanise.diff !== null} onClose={humanise.closeDiff} title="Humanise changes" description={`${name} draft, before and after the rewrite.`} size="lg">
        {humanise.diff && <HumaniseDiff diff={humanise.diff} />}
      </Dialog>
    </div>
  );
}
