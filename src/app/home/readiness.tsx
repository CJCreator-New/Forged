"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Icon, Skeleton, StatusText, cx, type IconName } from "@/components/ui";
import { useStudioStatus, type StudioStatus } from "@/lib/client/use-studio-status";
import { readinessSummary, readinessTiles, type Tile, type Tone } from "./readiness-model";

const TONE_ICON: Record<Tone, { name: IconName; ink: string }> = {
  ok: { name: "circle-check", ink: "text-success-text" },
  attention: { name: "triangle-alert", ink: "text-warning-text" },
  idle: { name: "circle", ink: "text-subtle" },
  down: { name: "circle-alert", ink: "text-danger-text" },
};

const TILE = "@container min-w-0 rounded-xl border border-border bg-surface shadow-1";
const GRID = "grid h-full grid-rows-[auto_auto_1fr_auto] content-start gap-x-3 gap-y-1 p-4 @2xs:grid-cols-[minmax(0,1fr)_auto] @2xs:grid-rows-none";
const LABEL = "text-overline uppercase text-subtle @2xs:col-span-2";
const VALUE = "mt-1 flex min-h-8 min-w-0 gap-2 self-center";
const NOTE = "min-h-10 min-w-0 text-meta break-words text-muted @2xs:col-span-2 @2xs:min-h-5";
const ACTION = "flex min-h-(--control-sm) min-w-0 items-center @2xs:col-start-2 @2xs:row-start-2 @2xs:mt-1 @2xs:self-start";
const LINK = "inline-flex min-h-(--control-sm) min-w-0 items-center rounded-md text-meta font-medium underline underline-offset-4 transition-colors";
const LINK_TONE = { quiet: "text-muted hover:text-foreground", call: "text-accent-text hover:text-accent-hover" } as const;

function TileBody({ tile }: { tile: Tile }) {
  const icon = TONE_ICON[tile.tone];
  return (
    <>
      <p className={cx(VALUE, "items-start")}>
        <span className={cx("flex h-8 shrink-0 items-center", icon.ink)}>
          <Icon name={icon.name} size={18} />
        </span>
        <span className={cx("min-w-0 text-xl leading-8 font-semibold break-words text-foreground", tile.numeric && "tabular-nums")}>{tile.value}</span>
      </p>
      <p className={NOTE}>{tile.note}</p>
      <p className={ACTION}>
        <Link href={tile.action.href} className={cx(LINK, tile.tone === "ok" ? LINK_TONE.quiet : LINK_TONE.call)}>
          {tile.action.label}
        </Link>
      </p>
    </>
  );
}

function TileSkeleton() {
  return (
    <>
      <p className={cx(VALUE, "items-center")}>
        <span className="sr-only">Checking…</span>
        <Skeleton className="h-5 w-24" />
      </p>
      <p className={cx(NOTE, "pt-1")}>
        <Skeleton className="h-3 w-40 max-w-full" />
      </p>
      <p className={ACTION}>
        <Skeleton className="h-3 w-24" />
      </p>
    </>
  );
}

export function Readiness() {
  const [reloadKey, setReloadKey] = useState(0);
  const status = useStudioStatus("page", { reloadKey });
  const [waitingFor, setWaitingFor] = useState<StudioStatus | null>(null);
  const rechecking = waitingFor === status;
  const loading = !status.loaded || rechecking;
  const tiles = readinessTiles(status);

  function recheck() {
    if (loading) return;
    setWaitingFor(status);
    setReloadKey((key) => key + 1);
  }

  return (
    <section aria-label="Studio readiness" aria-busy={loading}>
      <div className="flex min-h-(--control-sm) flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="text-overline uppercase text-subtle">Readiness</h2>
        <Button type="button" variant="ghost" size="sm" icon="refresh-cw" append="-mr-3" aria-disabled={loading || undefined} onClick={recheck}>
          Check again
        </Button>
      </div>
      <ul className="mt-2 grid grid-cols-1 gap-3 @2xl:grid-cols-3">
        {tiles.map((tile) => (
          <li key={tile.id} className={TILE}>
            <div className={GRID}>
              <h3 className={LABEL}>{tile.label}</h3>
              {loading ? <TileSkeleton /> : <TileBody tile={tile} />}
            </div>
          </li>
        ))}
      </ul>
      <StatusText className="sr-only">{rechecking ? "Checking readiness…" : !loading && (waitingFor || tiles.some((tile) => tile.value === "Unavailable")) ? `Readiness checked. ${readinessSummary(tiles)}` : ""}</StatusText>
    </section>
  );
}
