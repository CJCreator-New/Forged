"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson, errorText } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { Button, Stepper } from "@/components/ui";
import { parsePerf, activeRanking, type PerfState } from "@/lib/client/parsers";
import type { SwitchRow } from "@/lib/features/switches";
import { AnglesStep } from "./angles-step";
import { initialSnapshot, sameSnapshot, type ChannelSnapshot } from "./channel-status";
import { DailyHeader, STEP_STRIP } from "./daily-header";
import { DraftsStep } from "./drafts-step";
import { dailyFeatures } from "./features";
import { buildCarouselHref, extractIdeaSlug, normalizeDraftResults, type Angle, type DraftResult, type PostLength } from "./helpers";
import { buildSteps, type View } from "./step-model";
import { TopicStep } from "./topic-step";

type FeatureKey = "trend_mode" | "humanise" | "length";
type Failure = { at: "options" | "angles" | "drafts"; message: string };

const ANGLES_FAILED = "Could not get angles. Check your connection and Settings, then try again.";
const DRAFT_FAILED = "Could not draft the posts. Check your connection and Settings, then try again.";
const DRAFT_EMPTY = "The draft response was empty. Try again.";

export default function DailyFlow({
  initialTopic = "",
  initialFeatures,
}: {
  initialTopic?: string;
  initialFeatures: SwitchRow[] | null;
}) {
  const [initial] = useState(() => dailyFeatures(initialFeatures));
  const [trendModeOn, setTrendModeOn] = useState<boolean | null>(initial.trendMode);
  const [humaniseOn, setHumaniseOn] = useState<boolean | null>(initial.humanise);
  const [defaultLength, setDefaultLength] = useState<PostLength>(initial.length);
  const [perfInsights, setPerfInsights] = useState<PerfState | null>(null);

  const [view, setView] = useState<View>("topic");
  const [topic, setTopic] = useState(initialTopic);
  const [sentTopic, setSentTopic] = useState("");
  const [date, setDate] = useState("");
  const [usedTopic, setUsedTopic] = useState("");
  const [ideasPath, setIdeasPath] = useState("");
  const [angles, setAngles] = useState<Angle[]>([]);
  const [trendWarning, setTrendWarning] = useState("");
  const [selected, setSelected] = useState("");
  const [picked, setPicked] = useState("");
  const [pendingAngle, setPendingAngle] = useState<Angle | null>(null);
  const [results, setResults] = useState<DraftResult[]>([]);
  const [draftRun, setDraftRun] = useState(0);
  const [snapshots, setSnapshots] = useState<Record<string, ChannelSnapshot>>({});
  const [retryingPlatforms, setRetryingPlatforms] = useState<Record<string, boolean>>({});
  const [channelErrors, setChannelErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const { busy, run } = useAction<"angles" | "draft">();
  const { busy: savingFeature, run: runFeature } = useAction<FeatureKey>();
  const [focusTick, setFocusTick] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHandled = useRef(0);

  useMountLoad(async (cancelled) => {
    const { ok, data } = await apiJson("GET /api/perf");
    if (ok && !cancelled()) setPerfInsights(activeRanking(parsePerf(data)));
  }, []);

  useEffect(() => {
    if (focusTick === focusHandled.current) return;
    focusHandled.current = focusTick;
    headingRef.current?.focus();
  }, [focusTick]);

  function show(next: View) {
    setView(next);
    setFocusTick((n) => n + 1);
  }

  const onSnapshot = useCallback((platform: string, snapshot: ChannelSnapshot) => {
    setSnapshots((all) => (sameSnapshot(all[platform], snapshot) ? all : { ...all, [platform]: snapshot }));
  }, []);

  function saveFeature<T>(key: FeatureKey, prev: T, next: T, set: (v: T) => void) {
    void runFeature(key, async () => {
      set(next);
      setFailure((f) => (f?.at === "options" ? null : f));
      const { ok, data } = await apiJson("PATCH /api/features", { body: { [key]: next } });
      if (!ok) {
        set(prev);
        setFailure({ at: "options", message: errorText(data, "Could not save the option. Try again.") });
      }
    });
  }

  async function requestAngles(raw: string) {
    const res = await run("angles", async () => {
      setFailure(null);
      setSentTopic(raw);
      show("angles");
      return apiJson("POST /api/ideas", { body: { topic: raw } });
    });
    if (!res) return;
    const { ok, data } = res;
    if (!ok) return setFailure({ at: "angles", message: errorText(data, ANGLES_FAILED) });
    const list = data.angles ?? [];
    setAngles(list);
    setSelected(list[0]?.title ?? "");
    setDate(data.date ?? "");
    setUsedTopic(data.topic ?? raw.trim());
    setIdeasPath(data.path ?? "");
    setTrendWarning(typeof data.trendError === "string" ? data.trendError : "");
    setResults([]);
    setSnapshots({});
    setPicked("");
    setPendingAngle(null);
    setChannelErrors({});
  }

  function recordCarouselPick(angle: Angle) {
    const slug = extractIdeaSlug(ideasPath);
    if (!date || !slug) return;
    void apiJson("POST /api/pick", { body: { date, slug, angleTitle: angle.title, draft: false }, keepalive: true });
  }

  async function draft(angle: Angle) {
    if (angle.format === "carousel") return;
    const res = await run("draft", async () => {
      setFailure(null);
      setPendingAngle(angle);
      show("drafts");
      const slug = extractIdeaSlug(ideasPath);
      const first = await apiJson("POST /api/pick", { body: { date, slug, angleTitle: angle.title, draft: true } });
      if (first.status !== 404 && !(first.ok && normalizeDraftResults(first.data) === null)) return first;
      return apiJson("POST /api/draft", { body: { date, topic: usedTopic, angle: angle.title } });
    });
    if (!res) return;
    if (!res.ok) return setFailure({ at: "drafts", message: errorText(res.data, DRAFT_FAILED) });
    const normalized = normalizeDraftResults(res.data);
    if (!normalized) return setFailure({ at: "drafts", message: DRAFT_EMPTY });
    setResults(normalized);
    setDraftRun((n) => n + 1);
    setSnapshots({});
    setPicked(angle.title);
    setSelected(angle.title);
    setChannelErrors({});
  }

  async function retryChannel(platform: string) {
    if (!date || !usedTopic || !picked || retryingPlatforms[platform]) return;
    setRetryingPlatforms((prev) => ({ ...prev, [platform]: true }));
    setChannelErrors((prev) => ({ ...prev, [platform]: "" }));
    try {
      const res = await apiJson("POST /api/draft", {
        body: { date, topic: usedTopic, angle: picked, platforms: [platform as "linkedin" | "instagram" | "facebook"] },
      });
      if (!res.ok) {
        setChannelErrors((prev) => ({ ...prev, [platform]: errorText(res.data, DRAFT_FAILED) }));
        return;
      }
      const nextList = normalizeDraftResults(res.data);
      const nextItem = nextList?.find((item) => item.platform === platform);
      if (!nextItem) {
        setChannelErrors((prev) => ({ ...prev, [platform]: DRAFT_EMPTY }));
        return;
      }
      setResults((prev) => prev.map((item) => (item.platform === platform ? nextItem : item)));
      setSnapshots((prev) => {
        const copy = { ...prev };
        delete copy[platform];
        return copy;
      });
    } finally {
      setRetryingPlatforms((prev) => ({ ...prev, [platform]: false }));
    }
  }

  function startOver() {
    setTopic("");
    show("topic");
  }

  const pickedAngle = angles.find((a) => a.title === picked);
  const passCount = results.filter((r) => (snapshots[r.platform] ?? initialSnapshot(r)).passed).length;
  const steps = buildSteps(
    { view, busy, topic: usedTopic, angleCount: angles.length, picked, draftCount: results.length, passCount },
    show,
  );
  const failureAt = (at: Failure["at"]) => (failure?.at === at ? failure.message : "");
  const draftsMounted = view === "drafts" || results.length > 0;

  return (
    <>
      <DailyHeader
        actions={
          view !== "topic" && (
            <Button type="button" variant="secondary" icon="refresh-cw" className="max-sm:hidden" onClick={startOver} disabled={busy !== ""}>
              Start a new topic
            </Button>
          )
        }
      />
      <div className={STEP_STRIP}>
        <Stepper label="Daily steps" steps={steps} />
      </div>

      <div className="mt-3">
        {view === "topic" && (
          <TopicStep
            headingRef={headingRef}
            topic={topic}
            busy={busy !== ""}
            onTopicChange={setTopic}
            onSubmit={() => void requestAngles(topic)}
            trendMode={trendModeOn}
            humanise={humaniseOn}
            length={defaultLength}
            saving={savingFeature !== ""}
            optionsError={failureAt("options")}
            onTrendMode={() => saveFeature("trend_mode", trendModeOn, !(trendModeOn === true), setTrendModeOn)}
            onHumanise={() => saveFeature("humanise", humaniseOn, !(humaniseOn === true), setHumaniseOn)}
            onLength={(next) => saveFeature("length", defaultLength, next, setDefaultLength)}
            perf={perfInsights}
          />
        )}

        {view === "angles" && (
          <AnglesStep
            headingRef={headingRef}
            topic={usedTopic || sentTopic}
            loading={busy === "angles"}
            error={failureAt("angles")}
            trendWarning={trendWarning}
            angles={angles}
            selected={selected}
            onSelect={setSelected}
            onDraft={(angle) => void draft(angle)}
            carouselHref={(angle) => buildCarouselHref({ date, topic: usedTopic, angle: angle.title })}
            onCarousel={recordCarouselPick}
            onRetry={() => void requestAngles(sentTopic)}
            onChangeTopic={() => show("topic")}
          />
        )}

        {draftsMounted && (
          <div hidden={view !== "drafts"}>
            <DraftsStep
              headingRef={view === "drafts" ? headingRef : undefined}
              loading={busy === "draft"}
              error={failureAt("drafts")}
              results={results}
              draftRun={draftRun}
              date={date}
              usedTopic={usedTopic}
              picked={picked}
              defaultLength={defaultLength}
              snapshots={snapshots}
              onSnapshot={onSnapshot}
              onRetry={() => (pendingAngle ?? pickedAngle) && void draft((pendingAngle ?? pickedAngle)!)}
              onRetryChannel={(platform) => void retryChannel(platform)}
              retryingPlatforms={retryingPlatforms}
              channelErrors={channelErrors}
              onBackToAngles={() => show("angles")}
            />
          </div>
        )}
      </div>
    </>
  );
}
