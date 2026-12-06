"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Alert, Button, Card, Checkbox, Field, Select, StatusText, TextArea, TextInput } from "@/components/ui";
import { apiJson, apiRaw, downloadBlob, errorText, NETWORK_ERROR, type ResponseOf } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { PLATFORMS, type Channel, type PostFormat, type PostLength } from "@/lib/schemas/enums";
import type { WeekDayPostEntry, WeekState } from "@/lib/schemas/week";
import {
  briefFromData,
  buildBriefPayload,
  formatDayHeading,
  getCurrentIsoWeek,
  getWeekDates,
  isValidIsoWeek,
  shiftIsoWeek,
  type BriefForm,
} from "./helpers";
import { reasonsOrError } from "@/lib/client/parsers";
import PerfPanel, { type PerfPostOption } from "./perf-panel";
import WeekPostCard from "./post-card";

type WeekTab = "brief" | "pillar" | "schedule" | "performance";

const WEEK_TABS: Array<{ id: WeekTab; label: string }> = [
  { id: "brief", label: "Brief" },
  { id: "pillar", label: "Pillar" },
  { id: "schedule", label: "Schedule (21)" },
  { id: "performance", label: "Performance" },
];

const SHORT_NET = "Could not reach the app.";
const BAD_WEEK = "Week must be in YYYY-Www format (for example 2026-W48).";
const SMALL_LABEL = "flex flex-col gap-1 text-xs font-medium text-muted";
const GENERATED = {
  all: "Pillar draft and 21 posts generated.",
  pillar: "Pillar draft generated and saved to pillar.md.",
  posts: "21 posts generated from pillar.md.",
};
type TextKey = "goal" | "audience" | "topic" | "angle" | "cta" | "link";

function BriefLabel({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium text-foreground${wide ? " md:col-span-2" : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

type WeekGet = ResponseOf<"GET /api/week">;
const loadState = (week: string) => apiJson("GET /api/week", { query: { week } });
const weekList = (data: WeekGet) => ("weeks" in data && Array.isArray(data.weeks) ? data.weeks.filter((w) => typeof w === "string") : null);
const stateOf = (data: WeekGet): WeekState | null => ("weeks" in data ? null : data);

const noSubscribe = () => () => {};
const currentWeek = () => getCurrentIsoWeek();
const noWeek = () => "";

export default function WeekFlow() {
  const initialWeek = useSyncExternalStore(noSubscribe, currentWeek, noWeek);
  if (!initialWeek) return <StatusText className="mt-6">Loading week planner...</StatusText>;
  return <WeekPlanner initialWeek={initialWeek} />;
}

function WeekPlanner({ initialWeek }: { initialWeek: string }) {
  const [week, setWeek] = useState(initialWeek);
  const [weekInput, setWeekInput] = useState(initialWeek);
  const [activeTab, setActiveTab] = useState<WeekTab>("brief");
  const [loadedWeek, setLoadedWeek] = useState("");
  const [savedWeeks, setSavedWeeks] = useState<string[]>([]);
  const [weekState, setWeekState] = useState<WeekState | null>(null);
  const [brief, setBrief] = useState<BriefForm>(() => briefFromData(undefined));
  const [length, setLength] = useState<PostLength>("medium");
  const [pillarText, setPillarText] = useState("");
  const { busy, error, status, setError, setStatus, run } = useAction<"load" | "all" | "pillar" | "posts" | "save-pillar" | "zip">();
  const [perfSyncTrigger, setPerfSyncTrigger] = useState(0);
  const { goal, topic, format, reviewRequired } = brief;
  const patchBrief = (patch: Partial<BriefForm>) => setBrief((b) => ({ ...b, ...patch }));

  function applyState(state: WeekState) {
    setWeekState(state);
    setPillarText(state.pillar?.body?.trim() ?? "");
    setBrief(briefFromData(state.brief?.data));
  }

  async function loadSavedWeeks() {
    const r = await apiJson("GET /api/week");
    const weeks = r.ok ? weekList(r.data) : null;
    if (weeks) setSavedWeeks(weeks);
  }

  async function loadWeek(targetWeek: string) {
    if (!isValidIsoWeek(targetWeek)) return setError(BAD_WEEK);
    const r = await run("load", () => loadState(targetWeek), { guard: false });
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Could not load week."));
    const state = stateOf(r.data);
    if (state) applyState(state);
  }

  useMountLoad(
    async (cancelled) => {
      const [weeksRes, stateRes] = await Promise.all([
        apiJson("GET /api/week"),
        isValidIsoWeek(week) ? loadState(week) : Promise.resolve(null),
      ]);
      if (cancelled()) return;
      setLoadedWeek(week);
      if (weeksRes.status === 0 || stateRes?.status === 0) return setError(NETWORK_ERROR);
      const weeks = weeksRes.ok ? weekList(weeksRes.data) : null;
      if (weeks) setSavedWeeks(weeks);
      if (!stateRes) return;
      if (!stateRes.ok) return setError(errorText(stateRes.data, "Could not load week."));
      setError("");
      setStatus("");
      const state = stateOf(stateRes.data);
      if (state) applyState(state);
    },
    [week],
  );

  function selectWeek(nextWeek: string) {
    setWeekInput(nextWeek);
    if (isValidIsoWeek(nextWeek)) setWeek(nextWeek);
  }

  function handleWeekSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = weekInput.trim();
    if (!isValidIsoWeek(trimmed)) return setError(BAD_WEEK);
    if (trimmed === week) void loadWeek(trimmed);
    else setWeek(trimmed);
  }

  async function runGenerate(action: "all" | "pillar" | "posts") {
    if (busy) return;
    if (action !== "posts" && goal.trim() === "") return setError("Please enter a campaign goal.");
    const body = { week, action, ...(action !== "posts" ? { brief: buildBriefPayload(brief) } : {}), format, length, reviewRequired };
    const r = await run(action, () => apiJson("POST /api/week", { body }));
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Generation failed."));
    await loadSavedWeeks();
    await loadWeek(week);
    setPerfSyncTrigger((n) => n + 1);
    const posts = action === "all" ? ("posts" in r.data ? r.data.posts : undefined) : r.data;
    const skipped = posts && "skipped" in posts ? posts.skipped : undefined;
    const kept = action === "pillar" || typeof skipped !== "number" ? 0 : skipped;
    setStatus(kept > 0 ? `${GENERATED[action]} Kept ${kept} reviewed or exported post(s) unchanged.` : GENERATED[action]);
  }

  async function handleSavePillar(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy || pillarText.trim() === "") return;
    const r = await run("save-pillar", () =>
      apiJson("PATCH /api/week", { body: { week, pillar: pillarText }, networkError: SHORT_NET }),
    );
    if (!r) return;
    if (!r.ok) return setError(errorText(r.data, "Could not save pillar.md."));
    await loadWeek(week);
    setStatus("Saved pillar.md.");
  }

  async function handleExportZip() {
    if (busy) return;
    const r = await run("zip", async () => {
      const res = await apiRaw(`/api/export/${encodeURIComponent(week)}`, { method: "POST", networkError: SHORT_NET });
      const blob = res.ok && res.res ? await res.res.blob().catch(() => null) : null;
      if (res.ok && !blob) return null;
      if (blob) downloadBlob(blob, `${week}.zip`);
      return res;
    });
    if (r === null) return setError(SHORT_NET);
    if (!r) return;
    if (!r.ok) return setError(reasonsOrError(r.data, "Could not export week ZIP."));
    setStatus(`Downloaded ${week}.zip.`);
  }

  function handlePostUpdated(date: string, channel: Channel, updated: WeekDayPostEntry) {
    setWeekState((prev) => {
      if (!prev) return prev;
      if (!prev.days.some((d) => d.date === date)) {
        const days = [...prev.days, { date, posts: [updated], decks: [] }].sort((a, b) => a.date.localeCompare(b.date));
        return { ...prev, days };
      }
      const days = prev.days.map((d) => {
        if (d.date !== date) return d;
        const has = d.posts.some((p) => p.platform === channel);
        return { ...d, posts: has ? d.posts.map((p) => (p.platform === channel ? updated : p)) : [...d.posts, updated] };
      });
      return { ...prev, days };
    });
  }

  const weekDates = useMemo(() => getWeekDates(week), [week]);
  const days = weekState?.days ?? [];
  const postLookup = new Map(days.flatMap((day) => day.posts.map((p) => [`${day.date}|${p.platform}`, p] as const)));
  const totalPosts = days.reduce((n, day) => n + day.posts.length, 0);

  const perfPostOptions: PerfPostOption[] = useMemo(
    () =>
      (weekState?.days ?? []).flatMap((day) =>
        day.posts.map((post) => {
          const postFormat: PostFormat = post.data.format === "carousel" ? "carousel" : "text";
          return {
            id: typeof post.data.id === "string" ? post.data.id : `${day.date}-${post.platform}`,
            date: day.date,
            label: `${day.date} · ${post.platform} (${postFormat})`,
            platform: post.platform,
            topic: typeof post.data.topic === "string" ? post.data.topic : topic || "General",
            format: postFormat,
          };
        }),
      ),
    [weekState, topic],
  );

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex = -1;
    if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % WEEK_TABS.length;
    else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + WEEK_TABS.length) % WEEK_TABS.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = WEEK_TABS.length - 1;
    if (nextIndex === -1) return;
    e.preventDefault();
    const nextTab = WEEK_TABS[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`tab-${nextTab.id}`)?.focus();
  }

  const locked = busy !== "";
  const loadingWeek = loadedWeek !== week;
  const noGoal = locked || loadingWeek || goal.trim() === "";
  const noPillar = locked || loadingWeek || pillarText.trim() === "";
  const textField = (key: TextKey, label: string, placeholder: string, wide?: boolean) => (
    <BriefLabel label={label} wide={wide}>
      <TextInput look="field" type="text" value={brief[key]} disabled={loadingWeek} onChange={(e) => patchBrief({ [key]: e.target.value })} placeholder={placeholder} />
    </BriefLabel>
  );
  const postsButton = (
    <Button type="button" variant="secondary-38" disabled={noPillar} onClick={() => void runGenerate("posts")}>
      {busy === "posts" ? "Generating posts..." : "Generate 21 posts from pillar"}
    </Button>
  );
  const panel = (id: WeekTab) => ({ id: `panel-${id}`, role: "tabpanel", "aria-labelledby": `tab-${id}` });

  return (
    <div className="mt-6 flex flex-col gap-6">
      <Card as="section" aria-labelledby="week-select-heading" pad="p-4" append="shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <form onSubmit={handleWeekSubmit} className="flex flex-wrap items-end gap-2">
            <label className={SMALL_LABEL}>
              <span id="week-select-heading">ISO Week (YYYY-Www)</span>
              <TextInput look="field-tight-w32" type="text" value={weekInput} onChange={(e) => setWeekInput(e.target.value)} placeholder="2026-W48" />
            </label>
            <Button type="submit" variant="secondary-38" disabled={locked}>
              {busy === "load" ? "Loading..." : "Load"}
            </Button>
            <Button type="button" variant="secondary-38" disabled={locked} onClick={() => selectWeek(shiftIsoWeek(week, -1))}>
              Prev
            </Button>
            <Button type="button" variant="secondary-38" disabled={locked} onClick={() => selectWeek(shiftIsoWeek(week, 1))}>
              Next
            </Button>

            {savedWeeks.length > 0 && (
              <Field id="saved-weeks" label="Saved weeks" look="inherit" wrap={SMALL_LABEL}>
                <Select
                  look="select-field"
                  id="saved-weeks"
                  value={savedWeeks.includes(week) ? week : ""}
                  onChange={(e) => {
                    if (e.target.value) selectWeek(e.target.value);
                  }}
                >
                  <option value="">Select saved...</option>
                  {savedWeeks.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted">{totalPosts} / 21 posts</span>
            <Button type="button" variant="primary-38" disabled={noGoal} onClick={() => void runGenerate("all")}>
              {busy === "all" ? "Generating..." : "Generate all"}
            </Button>
            <Button type="button" variant="secondary-38" disabled={noPillar} onClick={() => void handleSavePillar()}>
              {busy === "save-pillar" ? "Saving..." : "Save"}
            </Button>
            <Button type="button" variant="success-38" disabled={locked || loadingWeek || totalPosts === 0} onClick={() => void handleExportZip()}>
              {busy === "zip" ? "Exporting ZIP..." : "Export ZIP"}
            </Button>
          </div>
        </div>
      </Card>

      <Alert mode="live">{error}</Alert>
      <Alert mode="live" role="status" show={!error}>
        {status}
      </Alert>

      <div className="flex items-center justify-between gap-4">
        <Card role="tablist" aria-label="Week planner sections" className="inline-flex flex-wrap gap-1" pad="p-1">
          {WEEK_TABS.map((tab, idx) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                role="tab"
                type="button"
                tabIndex={isActive ? 0 : -1}
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                  isActive ? "bg-accent text-white shadow-sm" : "text-muted hover:bg-surface-elevated hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </Card>
      </div>

      {activeTab === "brief" && (
        <Card as="section" {...panel("brief")} pad="p-5">
          <h2 id="brief-heading" className="text-lg font-semibold text-foreground">
            Campaign brief ({week})
          </h2>
          <p className="mt-1 text-sm text-muted">Generate a long-form pillar draft and adapt it into 7 days × 3 channels (21 posts).</p>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {textField("goal", "Campaign goal *", "e.g. Help ops leaders spot where workflow automation fails in handoffs", true)}
            {textField("audience", "Audience", "e.g. Ops managers, product leaders")}
            {textField("topic", "Topic / theme", "e.g. AI Ops")}
            {textField("angle", "Angle", "Optional core angle")}

            <div className="grid grid-cols-2 gap-3">
              <BriefLabel label="Format">
                <Select look="field" value={format} disabled={loadingWeek} onChange={(e) => patchBrief({ format: e.target.value === "carousel" ? "carousel" : "text" })}>
                  <option value="text">Text</option>
                  <option value="carousel">Carousel</option>
                </Select>
              </BriefLabel>
              <BriefLabel label="Length">
                <Select
                  look="field"
                  value={length}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "short" || v === "medium" || v === "long") setLength(v);
                  }}
                >
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="long">Long</option>
                </Select>
              </BriefLabel>
            </div>

            <BriefLabel label="Key points (one per line)" wide>
              <TextArea
                look="field"
                rows={3}
                value={brief.keyPoints}
                disabled={loadingWeek}
                onChange={(e) => patchBrief({ keyPoints: e.target.value })}
                placeholder="- Most automation breaks at human handoffs&#10;- Measure exception rate before speed"
              />
            </BriefLabel>

            {textField("cta", "CTA", "Optional closing question")}
            {textField("link", "Link", "Optional reference URL")}
          </div>

          <Checkbox
            look="inline-muted"
            box="boxed-focus"
            className="mt-4"
            spanText
            checked={reviewRequired}
            disabled={loadingWeek}
            onChange={(e) => patchBrief({ reviewRequired: e.target.checked })}
          >
            Require manual review before export (healthcare / HR topics)
          </Checkbox>

          <div className="mt-5 flex flex-wrap gap-2.5 border-t border-border pt-4">
            <Button type="button" variant="primary" disabled={noGoal} onClick={() => void runGenerate("all")}>
              {busy === "all" ? "Generating week..." : "Generate pillar & 21 posts"}
            </Button>
            <Button type="button" variant="secondary-38" disabled={noGoal} onClick={() => void runGenerate("pillar")}>
              {busy === "pillar" ? "Generating pillar..." : "Generate pillar only"}
            </Button>
            {postsButton}
          </div>
        </Card>
      )}

      {activeTab === "pillar" && (
        <Card as="section" {...panel("pillar")} pad="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="pillar-heading" className="text-lg font-semibold text-foreground">
                Pillar draft (pillar.md)
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {weekState?.pillar
                  ? `Saved at content/${weekState.pillar.path}`
                  : "No pillar.md saved for this week yet. Generate one in Brief or write it below."}
              </p>
            </div>
            {typeof weekState?.pillar?.data?.model === "string" && (
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-muted">{weekState.pillar.data.model}</span>
            )}
          </div>

          <form onSubmit={handleSavePillar} className="mt-4 flex flex-col gap-3">
            <Field id="pillar-draft-text" label="Pillar draft content" look="sr-only">
              <TextArea
                look="field"
                className="w-full leading-relaxed"
                id="pillar-draft-text"
                rows={12}
                value={pillarText}
                disabled={loadingWeek}
                onChange={(e) => setPillarText(e.target.value)}
                placeholder="Your long-form pillar draft appears here..."
              />
            </Field>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="submit" variant="primary" disabled={noPillar}>
                {busy === "save-pillar" ? "Saving..." : "Save pillar.md"}
              </Button>
              {postsButton}
            </div>
          </form>
        </Card>
      )}

      {activeTab === "schedule" && (
        <section {...panel("schedule")} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="grid-heading" className="text-lg font-semibold text-foreground">
                7-day schedule ({week})
              </h2>
              <p className="text-sm text-muted">LinkedIn, Instagram, and Facebook posts for each day of the week.</p>
            </div>
          </div>

          {totalPosts === 0 && (
            <Card className="flex flex-wrap items-center justify-between gap-3" pad="p-4" append="text-sm">
              <p className="text-muted">
                No posts generated for <span className="font-mono text-foreground">{week}</span> yet. Fill out the campaign brief to generate 21
                posts.
              </p>
              <Button type="button" variant="primary-36-xs-nofade" onClick={() => setActiveTab("brief")}>
                Go to Brief
              </Button>
            </Card>
          )}

          <div className="flex flex-col gap-5">
            {weekDates.map((dateStr, idx) => (
              <div key={dateStr} className="rounded-xl border border-border bg-surface/80 p-4">
                <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                  <h3 className="text-sm font-semibold text-foreground">
                    Day {idx + 1} · {formatDayHeading(dateStr)} <span className="font-normal text-muted">({dateStr})</span>
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                  {PLATFORMS.map((ch) => (
                    <WeekPostCard
                      key={`${dateStr}-${ch}`}
                      week={week}
                      date={dateStr}
                      channel={ch}
                      post={postLookup.get(`${dateStr}|${ch}`) ?? null}
                      onPostUpdated={handlePostUpdated}
                      onRefreshWeek={() => loadWeek(week)}
                      onRatingSaved={() => setPerfSyncTrigger((n) => n + 1)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === "performance" && (
        <div {...panel("performance")}>
          <PerfPanel postOptions={perfPostOptions} syncTrigger={perfSyncTrigger} />
        </div>
      )}
    </div>
  );
}
