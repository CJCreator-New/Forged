import { Button, Select } from "@/components/ui";
import { LENGTH_OPTIONS, type Busy } from "./result-card-model";
import type { PostLength } from "./helpers";

type ActionsBarProps = {
  name: string;
  busy: Busy | "";
  selectedLength: PostLength;
  onSelectLength: (length: PostLength) => void;
  onHumanise: () => void;
  onGenerateVariants: () => void;
  onRegenerateLength: () => void;
  onExport: () => void;
  exportDisabled: boolean;
  blocked: boolean;
  describedBy?: string;
};

export function ActionsBar(props: ActionsBarProps) {
  const { name, busy, selectedLength, onSelectLength, exportDisabled, blocked, describedBy } = props;
  const isBusy = busy !== "";
  return (
    <div role="group" aria-label={`${name} draft actions`} className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="secondary" onClick={props.onHumanise} loading={busy === "humanise"} disabled={isBusy}>
        Humanise
      </Button>
      <Button type="button" variant="secondary" aria-label="Make variants" onClick={props.onGenerateVariants} loading={busy === "variants"} disabled={isBusy}>
        Variants
      </Button>
      <div className="flex max-w-full flex-wrap items-center gap-1">
        <Button type="button" variant="secondary" onClick={props.onRegenerateLength} loading={busy === "length"} disabled={isBusy}>
          Regenerate
        </Button>
        <Select aria-label="Length to regenerate at" value={selectedLength} onChange={(e) => onSelectLength(e.target.value as PostLength)} disabled={isBusy}>
          {LENGTH_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </div>
      <Button
        type="button"
        variant="primary"
        icon="download"
        className="ml-auto @max-md:w-full"
        onClick={props.onExport}
        loading={busy === "export"}
        disabled={exportDisabled}
        aria-describedby={describedBy}
      >
        Export post
      </Button>
      {blocked && <p className="w-full text-meta text-subtle">Export is off until the blocking checks pass.</p>}
    </div>
  );
}
