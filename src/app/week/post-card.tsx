"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card, Checkbox, EmptyState, Field, Icon, Select, StatusText, TextInput, cx, type IconName, type Tone } from "@/components/ui";
import { issueLabel, PLATFORM_LABELS } from "@/lib/client/parsers";
import type { Channel, PostStatus } from "@/lib/schemas/enums";
import type { WeekDayPostEntry } from "@/lib/schemas/week";
import { blockingIssues, editRatingToNumber, hardIssues, isHealthClaimLintIssue, plural, ratingToEditRating, readStatus, softIssues } from "./helpers";
import type { PostActions } from "./use-post-actions";

const STATUS_BADGE: Record<PostStatus, { word: string; tone: Tone; icon: IconName }> = {
  draft: { word: "Draft", tone: "neutral", icon: "pencil" },
  reviewed: { word: "Reviewed", tone: "success", icon: "check" },
  rendered: { word: "Rendered", tone: "neutral", icon: "images" },
  exported: { word: "Exported", tone: "success", icon: "download" },
};

const RATING_LABELS = ["Heavy rewrite", "Major edits", "Light edits", "Minor tweak", "Ready as-is"];
const LENGTH_LABEL: Record<string, string> = { short: "Short", medium: "Medium", long: "Long" };

type PostCardProps = {
  week: string;
  date: string;
  dayName: string;
  channel: Channel;
  post: WeekDayPostEntry | null;
  actions: PostActions;
};

function IssueList({ id, items, icon, ink }: { id?: string; items: string[]; icon: IconName; ink: string }) {
  return (
    <ul id={id} className={cx("grid grid-cols-1 gap-1", ink)}>
      {items.map((msg) => (
        <li key={msg} className="flex items-start gap-1.5">
          <Icon name={icon} size={14} className="mt-0.5" />
          <span className="min-w-0 break-words">{msg}</span>
        </li>
      ))}
    </ul>
  );
}

function Checks({ lintId, hard, soft }: { lintId: string; hard: string[]; soft: string[] }) {
  return (
    <div className="grid grid-cols-1 gap-2 text-meta">
      {hard.length === 0 ? (
        <p className="flex items-center gap-1.5 font-medium text-success-text">
          <Icon name="circle-check" size={16} />
          Checks passed
        </p>
      ) : (
        <>
          <p id={`${lintId}-summary`} className="flex items-center gap-1.5 font-medium text-danger-text">
            <Icon name="circle-x" size={16} />
            {plural(hard.length, "blocking issue")}
          </p>
          <IssueList id={`${lintId}-list`} items={hard} icon="minus" ink="text-danger-text" />
        </>
      )}
      {soft.length > 0 && (
        <>
          <p className="flex items-center gap-1.5 font-medium text-warning-text">
            <Icon name="triangle-alert" size={16} />
            {plural(soft.length, "warning")}
          </p>
          <IssueList items={soft} icon="minus" ink="text-warning-text" />
        </>
      )}
    </div>
  );
}

export default function WeekPostCard({ week, date, dayName, channel, post, actions }: PostCardProps) {
  const [showNote, setShowNote] = useState(false);
  const [feedback, setFeedback] = useState("");
  const channelName = PLATFORM_LABELS[channel];
  const label = `${dayName} ${channelName} post`;

  if (!post) {
    return (
      <EmptyState icon="file-text" title={`No ${channelName} post for ${dayName} yet`}>
        Generate the posts again from the Pillar tab to fill this slot. Reviewed and exported posts are kept.
      </EmptyState>
    );
  }
  const cur = post;
  const target = { week, date, channel };
  const { busy, error, status: note, pendingReview, again } = actions.view(target);
  const status = readStatus(cur.data);
  const badge = STATUS_BADGE[status];
  const rawHard = hardIssues(cur);
  const hard = rawHard.map(issueLabel);
  const hasHealthClaim = rawHard.some(isHealthClaimLintIssue);
  const healthClaimOverridden = cur.data.health_claim_override === true;
  const blocking = blockingIssues(cur);
  const soft = softIssues(cur).map(issueLabel);
  const body = cur.body.trim();
  const locked = busy !== "";
  const reviewChecked = pendingReview ?? cur.data.review_required === true;
  const id = `post-${date}-${channel}`;
  const lintId = `${id}-lint`;
  const length = typeof cur.data.length === "string" ? cur.data.length : "medium";

  async function handleRegenerate() {
    const result = await actions.regenerate(target, feedback);
    if (result === "done") {
      setFeedback("");
      setShowNote(false);
    }
  }

  function handleRetry() {
    if (again?.kind === "regen") void handleRegenerate();
    else actions.retry(target, cur);
  }

  return (
    <Card as="section" aria-label={label} className="@container min-w-0">
      <div className="grid grid-cols-1 gap-4 p-4 @md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h4 className="text-base font-semibold text-foreground">{channelName}</h4>
            <p className="text-meta text-subtle">
              {cur.data.format === "carousel" ? "Carousel" : "Text"} · {LENGTH_LABEL[length] ?? length} · <span className="tabular-nums">{body.length}</span> characters
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {blocking.length > 0 && (
              <Badge tone="danger" icon="circle-x">
                Blocked
              </Badge>
            )}
            {blocking.length === 0 && hasHealthClaim && healthClaimOverridden && (
              <Badge tone="warning" icon="triangle-alert">
                Health claim overridden
              </Badge>
            )}
            {status === "draft" && reviewChecked && (
              <Badge tone="warning" icon="eye">
                Needs review
              </Badge>
            )}
            <Badge tone={badge.tone} icon={badge.icon}>
              {badge.word}
            </Badge>
          </div>
        </div>

        <div className="max-w-[68ch] whitespace-pre-wrap break-words text-read text-foreground">
          {body || <span className="text-subtle">This post has no text.</span>}
        </div>

        <Checks lintId={lintId} hard={hard} soft={soft} />
      </div>

      <div className="border-t border-border px-4 py-3 @md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Checkbox checked={reviewChecked} disabled={locked} onChange={(e) => void actions.setReviewRequired(target, cur, e.target.checked)}>
              Needs review before export
            </Checkbox>
            {(hasHealthClaim || healthClaimOverridden) && (
              <Checkbox
                checked={healthClaimOverridden}
                disabled={locked}
                onChange={(e) =>
                  void actions.patchPost(
                    target,
                    cur,
                    { health_claim_override: e.target.checked },
                    e.target.checked ? "Health claim override enabled." : "Health claim override removed.",
                  )
                }
              >
                Override health claim block for this post
              </Checkbox>
            )}
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
            <label htmlFor={`${id}-rating`} className="text-sm font-medium text-foreground">
              Edit rating
            </label>
            <Select
              id={`${id}-rating`}
              size="sm"
              value={editRatingToNumber(cur.data.edit_rating)}
              disabled={locked}
              onChange={(e) => {
                const num = Number(e.target.value);
                if (!e.target.value) void actions.patchPost(target, cur, { edit_rating: null }, "Cleared rating.");
                else void actions.patchPost(target, cur, { edit_rating: ratingToEditRating(num) }, `Saved rating (${num}/5).`);
              }}
            >
              <option value="">Not rated</option>
              {RATING_LABELS.map((text, i) => (
                <option key={text} value={i + 1}>
                  {`${i + 1} · ${text}`}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-2">
          {status === "draft" && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon="check"
              disabled={locked}
              aria-label={`Mark reviewed: ${label}`}
              onClick={() => void actions.patchPost(target, cur, { status: "reviewed" }, "Marked reviewed.")}
            >
              Mark reviewed
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon="refresh-cw"
            loading={busy === "regen"}
            disabled={locked}
            aria-label={`${busy === "regen" ? "Regenerating" : "Regenerate"} ${label}`}
            onClick={() => void handleRegenerate()}
          >
            Regenerate
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon={showNote ? "minus" : "plus"}
            disabled={locked}
            aria-expanded={showNote}
            aria-label={`${showNote ? "Hide note" : "Add note"} for ${label}`}
            onClick={() => setShowNote((v) => !v)}
          >
            Note
          </Button>
          <Button type="button" variant="ghost" size="sm" icon="copy" disabled={body === ""} aria-label={`Copy ${label}`} onClick={() => void actions.copyPost(target, body, label)}>
            Copy
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            icon="download"
            className="ml-auto"
            loading={busy === "export"}
            disabled={locked || blocking.length > 0}
            aria-describedby={blocking.length > 0 ? `${lintId}-summary ${lintId}-list` : undefined}
            aria-label={`${busy === "export" ? "Exporting" : "Export"} ${label}`}
            onClick={() => void actions.exportPost(target, cur, label)}
          >
            {busy === "export" ? "Exporting…" : "Export"}
          </Button>
        </div>

        {showNote && (
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleRegenerate();
            }}
          >
            <Field id={`${id}-note`} label="Note for the rewrite" optional help="Used the next time you regenerate this post. Press Enter to regenerate now.">
              <TextInput type="text" value={feedback} disabled={locked} onChange={(e) => setFeedback(e.target.value)} placeholder="e.g. Shorter hook, no question at the end" maxLength={300} />
            </Field>
          </form>
        )}

        <div className="flex flex-wrap items-start gap-2 has-[p]:mt-3">
          <Alert mode="live" size="xs" className="min-w-0 grow basis-72">
            {error}
          </Alert>
          {error && again && (
            <Button type="button" variant="secondary" size="sm" icon="refresh-cw" aria-label={`Try again: ${label}`} onClick={handleRetry}>
              Try again
            </Button>
          )}
        </div>
        <StatusText size="xs" className={error ? "" : "mt-2 min-h-5"}>
          {error ? "" : note}
        </StatusText>
      </div>
    </Card>
  );
}
