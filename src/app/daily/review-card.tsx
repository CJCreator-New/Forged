import type { ReactNode } from "react";
import { Badge, Card, Checkbox, Segmented } from "@/components/ui";
import { RATING_OPTIONS } from "./result-card-model";

const RATINGS = RATING_OPTIONS.map((opt) => ({
  value: opt.value,
  title: opt.label,
  label: (
    <>
      {opt.value}
      <span className="sr-only">
        {" "}
        of 5, {opt.label}
      </span>
    </>
  ),
}));

type ReviewCardProps = {
  platform: string;
  headingId: string;
  isBusy: boolean;
  reviewRequired: boolean;
  reviewed: boolean;
  editRating: number | null;
  onReviewRequiredChange: (next: boolean) => void;
  onReviewedChange: (next: boolean) => void;
  onEditRatingChange: (rating: number) => void;
  children?: ReactNode;
};

export function ReviewCard(props: ReviewCardProps) {
  const { platform, headingId, isBusy, reviewRequired, reviewed, editRating, children } = props;
  const ratingId = `rating-${platform}`;
  return (
    <Card as="section" aria-labelledby={headingId} pad="p-4">
      <div className="flex min-h-5.5 flex-wrap items-center justify-between gap-2">
        <h3 id={headingId} className="text-base font-semibold text-foreground">
          Review
        </h3>
        {reviewRequired && (
          <Badge tone={reviewed ? "success" : "warning"} icon={reviewed ? "check" : "triangle-alert"}>
            {reviewed ? "Reviewed" : "Needs review"}
          </Badge>
        )}
      </div>
      <div className="mt-1">
        <Checkbox checked={reviewRequired} disabled={isBusy} onChange={(e) => props.onReviewRequiredChange(e.target.checked)} help="For HR or healthcare topics.">
          Needs review before export
        </Checkbox>
        {reviewRequired && (
          <Checkbox checked={reviewed} disabled={isBusy} onChange={(e) => props.onReviewedChange(e.target.checked)}>
            Mark as reviewed
          </Checkbox>
        )}
      </div>
      <div className="mt-2 grid gap-1.5 border-t border-border pt-3">
        <p id={ratingId} className="text-sm font-medium text-foreground">
          How much did you edit it?
        </p>
        <Segmented name={ratingId} labelledBy={ratingId} value={editRating} options={RATINGS} onChange={props.onEditRatingChange} disabled={isBusy} fill />
        <p aria-hidden="true" className="flex justify-between gap-2 text-xs text-subtle">
          <span>Rewrote it</span>
          <span>Used as-is</span>
        </p>
      </div>
      {children}
    </Card>
  );
}
