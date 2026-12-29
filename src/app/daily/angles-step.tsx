import Link from "next/link";
import { useId, type ReactNode, type Ref } from "react";
import { Alert, Badge, Button, EmptyState, Skeleton, SkeletonText, buttonClass } from "@/components/ui";
import { clip, countLabel, sourceLinks, type Angle } from "./helpers";
import { ViewHeader } from "./view-header";

const GRID = "mt-6 grid grid-cols-1 gap-4 @2xl:grid-cols-2 @4xl:grid-cols-3";
const SHELL = "flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-1";
const TOPIC_SHOWN = 60;

type AnglesStepProps = {
  headingRef?: Ref<HTMLHeadingElement>;
  topic: string;
  loading: boolean;
  error: string;
  trendWarning?: string;
  angles: Angle[];
  selected: string;
  onSelect: (title: string) => void;
  onDraft: (angle: Angle) => void;
  carouselHref: (angle: Angle) => string;
  onCarousel: (angle: Angle) => void;
  onRetry: () => void;
  onChangeTopic: () => void;
};

function AngleCard({ angle, name, checked, onCheck, action }: { angle: Angle; name: string; checked: boolean; onCheck: () => void; action: ReactNode }) {
  const id = useId();
  const carousel = angle.format === "carousel";
  const sources = sourceLinks(angle.source_urls);
  return (
    <div
      className={
        "relative flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-1 transition-[border-color,background-color] has-checked:border-accent has-checked:bg-accent-soft forced-colors:has-checked:outline-2"
      }
    >
      <div className="flex items-start gap-3">
        <input
          type="radio"
          id={`${id}-pick`}
          name={name}
          checked={checked}
          onChange={onCheck}
          aria-describedby={angle.why_it_could_travel ? `${id}-why` : undefined}
          className="mt-0.5 size-4.5 shrink-0 accent-accent"
        />
        <h3 className="min-w-0 flex-1 wrap-anywhere text-base font-semibold text-foreground">
          <label htmlFor={`${id}-pick`} className="after:absolute after:inset-0 after:rounded-xl">
            {angle.title}
          </label>
        </h3>
      </div>
      {angle.why_it_could_travel && (
        <p id={`${id}-why`} className="wrap-anywhere text-sm text-muted">
          {angle.why_it_could_travel}
        </p>
      )}
      <div>
        <p className="text-overline uppercase text-subtle">Opening lines</p>
        <ol className="mt-1.5 grid list-decimal gap-1.5 pl-5 text-sm text-foreground marker:text-subtle">
          {angle.hooks.map((h) => (
            <li key={h} className="wrap-anywhere">
              {h}
            </li>
          ))}
        </ol>
      </div>
      {sources.length > 0 && (
        <p className="relative flex flex-wrap gap-x-3 gap-y-1 text-meta text-subtle">
          <span>Sources</span>
          {sources.map((s) => (
            <a key={s.href} href={s.href} target="_blank" rel="noreferrer" className="break-all text-accent-text underline underline-offset-4 hover:text-accent-hover">
              {s.label}
            </a>
          ))}
        </p>
      )}
      <div className="relative mt-auto flex min-h-(--control) flex-wrap items-center justify-between gap-2 pt-1">
        <Badge tone={carousel ? "accent" : "neutral"} icon={carousel ? "gallery-horizontal-end" : "file-text"}>
          {carousel ? "Carousel" : "Text post"}
        </Badge>
        {checked && action}
      </div>
    </div>
  );
}

function AnglesSkeleton() {
  return (
    <div aria-hidden="true" className={GRID}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className={SHELL}>
          <div className="flex items-start gap-3">
            <Skeleton className="size-4.5 rounded-full" />
            <Skeleton className="h-5 w-3/4" />
          </div>
          <SkeletonText lines={2} />
          <Skeleton className="mt-1 h-3 w-24" />
          <SkeletonText lines={4} />
          <div className="mt-auto flex min-h-(--control) items-center pt-1">
            <Skeleton className="h-5.5 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AnglesStep(props: AnglesStepProps) {
  const { headingRef, topic, loading, error, trendWarning = "", angles, selected } = props;
  const name = useId();
  const ready = !loading && angles.length > 0;
  const about = clip(topic, TOPIC_SHOWN);
  const description = loading
    ? `Getting angles for “${about}”. This can take a minute.`
    : ready
      ? `${countLabel(angles.length, "angle", "angles")} for “${about}”. Select one, then draft it.`
      : `For “${about}”.`;
  return (
    <section aria-labelledby="daily-angles-title" className="@container">
      <ViewHeader
        id="daily-angles-title"
        headingRef={headingRef}
        title="Pick an angle"
        description={description}
        actions={
          ready && (
            <Button type="button" variant="secondary" icon="refresh-cw" onClick={props.onRetry}>
              Get new angles
            </Button>
          )
        }
      />
      <p role="status" className="sr-only">
        {loading ? "Getting angles." : ready ? `${countLabel(angles.length, "angle", "angles")} ready.` : ""}
      </p>

      <Alert mode="live" className="not-empty:mt-6">
        {error}
      </Alert>
      {trendWarning !== "" && (
        <Alert mode="bare" role="note" tone="warning" className="mt-4">
          {trendWarning} Angles were generated from your topic only.
        </Alert>
      )}
      {error !== "" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="primary" icon="rotate-ccw" onClick={props.onRetry}>
            Try again
          </Button>
          <Button type="button" variant="ghost" onClick={props.onChangeTopic}>
            Change topic
          </Button>
        </div>
      )}

      {loading && <AnglesSkeleton />}

      {!loading && error === "" && angles.length === 0 && (
        <EmptyState
          className="mt-6"
          icon="lightbulb"
          title="No angles came back"
          action={
            <Button type="button" variant="secondary" onClick={props.onChangeTopic}>
              Change topic
            </Button>
          }
        >
          Try a more specific topic, or turn on trend mode to pull in what is current.
        </EmptyState>
      )}

      {ready && (
        <div role="radiogroup" aria-labelledby="daily-angles-title" className={GRID}>
          {angles.map((a) => (
            <AngleCard
              key={a.title}
              angle={a}
              name={name}
              checked={selected === a.title}
              onCheck={() => props.onSelect(a.title)}
              action={
                a.format === "carousel" ? (
                  <Link href={props.carouselHref(a)} onClick={() => props.onCarousel(a)} className={buttonClass("primary")}>
                    Open in Carousel
                  </Link>
                ) : (
                  <Button type="button" variant="primary" onClick={() => props.onDraft(a)}>
                    Draft this angle
                  </Button>
                )
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
