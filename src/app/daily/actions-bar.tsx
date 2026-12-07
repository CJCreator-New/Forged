import { Button, Field, Select } from "@/components/ui";
import { LENGTH_OPTIONS, type Busy } from "./result-card-model";
import type { PostLength } from "./helpers";

type ActionsBarProps = {
  platform: string;
  busy: Busy | "";
  selectedLength: PostLength;
  onSelectLength: (length: PostLength) => void;
  hasDiff: boolean;
  showDiff: boolean;
  onToggleDiff: () => void;
  onHumanise: () => void;
  onRelint: () => void;
  onGenerateVariants: () => void;
  onRegenerateLength: () => void;
  onExport: () => void;
  exportDisabled: boolean;
  describedBy?: string;
};

export function ActionsBar(props: ActionsBarProps) {
  const { platform, busy, selectedLength, onSelectLength, hasDiff, showDiff, onToggleDiff, exportDisabled, describedBy } = props;
  const isBusy = busy !== "";
  return (
    <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
      <Button type="button" variant="secondary-36" onClick={props.onHumanise} disabled={isBusy}>
        {busy === "humanise" ? "Humanising..." : "Humanise"}
      </Button>
      <Button type="button" variant="secondary-36" onClick={props.onRelint} disabled={isBusy}>
        {busy === "lint" ? "Linting..." : "Re-lint"}
      </Button>
      <Button type="button" variant="secondary-36" onClick={props.onGenerateVariants} disabled={isBusy}>
        {busy === "variants" ? "Generating variants..." : "Generate variants"}
      </Button>

      <div className="flex flex-wrap items-end gap-2">
        <div>
          <Field id={`len-${platform}`} label="Length" look="block-mb">
            <Select
              look="select-sm"
              id={`len-${platform}`}
              value={selectedLength}
              onChange={(e) => onSelectLength(e.target.value as PostLength)}
              disabled={isBusy}
            >
              {LENGTH_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="button" variant="secondary-36" onClick={props.onRegenerateLength} disabled={isBusy}>
          {busy === "length" ? "Regenerating..." : "Regenerate at length"}
        </Button>
      </div>

      {hasDiff && (
        <Button type="button" variant="secondary-36" onClick={onToggleDiff}>
          {showDiff ? "Hide diff" : "Show before/after diff"}
        </Button>
      )}
      <Button type="button" variant="primary-36" onClick={props.onExport} disabled={exportDisabled} aria-describedby={describedBy}>
        {busy === "export" ? "Exporting..." : "Export Post"}
      </Button>
    </div>
  );
}
