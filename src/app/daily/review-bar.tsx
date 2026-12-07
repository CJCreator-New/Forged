import { Checkbox, Field, Select } from "@/components/ui";
import { parseRating, RATING_OPTIONS } from "./result-card-model";

type ReviewBarProps = {
  platform: string;
  isBusy: boolean;
  reviewRequired: boolean;
  reviewed: boolean;
  editRating: number | null;
  onReviewRequiredChange: (next: boolean) => void;
  onReviewedChange: (next: boolean) => void;
  onEditRatingChange: (rating: number) => void;
};

export function ReviewBar(props: ReviewBarProps) {
  const { platform, isBusy, reviewRequired, reviewed, editRating } = props;
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-4">
        <Checkbox look="row" box="boxed" checked={reviewRequired} disabled={isBusy} onChange={(e) => props.onReviewRequiredChange(e.target.checked)}>
          Review required (HR / Healthcare check)
        </Checkbox>
        {reviewRequired && (
          <Checkbox look="row" box="boxed" checked={reviewed} disabled={isBusy} onChange={(e) => props.onReviewedChange(e.target.checked)}>
            Mark as reviewed
          </Checkbox>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Field id={`rating-${platform}`} label="Edit rating" look="inline">
          <Select
            look="select-sm"
            id={`rating-${platform}`}
            value={editRating === null ? "" : String(editRating)}
            disabled={isBusy}
            onChange={(e) => {
              const val = parseRating(e.target.value);
              if (val !== null) props.onEditRatingChange(val);
            }}
          >
            <option value="" disabled>
              Select 1–5
            </option>
            {RATING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </div>
  );
}
