"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui";
import { apiJson, apiRaw, downloadBlob, errorText, NETWORK_ERROR, type ResponseOf } from "@/lib/client/api";
import { reasonsOrError } from "@/lib/client/parsers";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { weekPostId } from "@/lib/schemas/calendar";
import type { Channel, PostFormat, PostLength } from "@/lib/schemas/enums";
import type { WeekDayPostEntry, WeekState } from "@/lib/schemas/week";
import { briefFromData, buildBriefPayload, countPosts, getWeekDates, isStaleWeekReply, isValidIsoWeek, shiftIsoWeek, weekGenerateMessage, type BriefForm, type WeekPostSummary } from "./helpers";

export type GenerateAction = "all" | "pillar" | "posts";
export type WeekBusy = "load" | GenerateAction | "save-pillar" | "zip";
export type ProblemScope = "week" | "brief" | "pillar";
export type Problem = { scope: ProblemScope; message: string; again: WeekBusy | null };

export type PerfPostOption = {
  id: string;
  date: string;
  platform: Channel;
  topic: string;
  format: PostFormat;
};

const SHORT_NET = "Could not reach the app.";
export const BAD_WEEK = "Week not recognised. Use the form 2026-W48.";

type WeekGet = ResponseOf<"GET /api/week">;
const loadState = (week: string) => apiJson("GET /api/week", { query: { week } });
const weekList = (data: WeekGet) => ("weeks" in data && Array.isArray(data.weeks) ? data.weeks.filter((w) => typeof w === "string") : null);
const stateOf = (data: WeekGet): WeekState | null => ("weeks" in data ? null : data);

export function useWeek(initialWeek: string, onGenerated: (action: GenerateAction) => void) {
  const toast = useToast();
  const [week, setWeek] = useState(initialWeek);
  const [weekInput, setWeekInput] = useState(initialWeek);
  const [weekInputError, setWeekInputError] = useState("");
  const [loadedWeek, setLoadedWeek] = useState("");
  const [savedWeeks, setSavedWeeks] = useState<string[]>([]);
  const [weekState, setWeekState] = useState<WeekState | null>(null);
  const [brief, setBrief] = useState<BriefForm>(() => briefFromData(undefined));
  const [length, setLength] = useState<PostLength>("medium");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [replacing, setReplacing] = useState<Exclude<GenerateAction, "posts"> | null>(null);
  const [perfSync, setPerfSync] = useState(0);
  const currentWeekRef = useRef(week);
  const loadTokenRef = useRef(0);
  const { busy, run } = useAction<WeekBusy>();

  useEffect(() => {
    currentWeekRef.current = week;
  }, [week]);

  const patchBrief = (patch: Partial<BriefForm>) => setBrief((b) => ({ ...b, ...patch }));
  const fail = (scope: ProblemScope, message: string, again: WeekBusy | null) => setProblem({ scope, message, again });

  function start<T>(key: WeekBusy, fn: () => Promise<T>, guard = true) {
    setProblem(null);
    return run(key, fn, { guard });
  }

  function applyState(state: WeekState, refillBrief: boolean) {
    setWeekState(state);
    if (refillBrief) setBrief(briefFromData(state.brief?.data));
  }

  async function loadSavedWeeks() {
    const r = await apiJson("GET /api/week");
    const weeks = r.ok ? weekList(r.data) : null;
    if (weeks) setSavedWeeks(weeks);
  }

  async function loadWeek(targetWeek: string, refillBrief = false): Promise<WeekState | null> {
    if (!isValidIsoWeek(targetWeek)) {
      setWeekInputError(BAD_WEEK);
      return null;
    }
    const token = ++loadTokenRef.current;
    const isStale = () => isStaleWeekReply(targetWeek, currentWeekRef.current, token, loadTokenRef.current);
    const r = await start("load", () => loadState(targetWeek), false);
    if (!r || isStale()) return null;
    if (!r.ok) {
      fail("week", errorText(r.data, "Could not load week."), "load");
      return null;
    }
    const state = stateOf(r.data);
    if (state) applyState(state, refillBrief);
    return state;
  }

  useMountLoad(
    async (cancelled) => {
      const targetWeek = week;
      const token = ++loadTokenRef.current;
      const isStale = () => cancelled() || isStaleWeekReply(targetWeek, currentWeekRef.current, token, loadTokenRef.current);
      const [weeksRes, stateRes] = await Promise.all([
        apiJson("GET /api/week"),
        isValidIsoWeek(targetWeek) ? loadState(targetWeek) : Promise.resolve(null),
      ]);
      if (isStale()) return;
      setLoadedWeek(targetWeek);
      const stale = () => {
        setWeekState(null);
        setBrief(briefFromData(undefined));
      };
      if (weeksRes.status === 0 || stateRes?.status === 0) {
        stale();
        return fail("week", NETWORK_ERROR, "load");
      }
      const weeks = weeksRes.ok ? weekList(weeksRes.data) : null;
      if (weeks) setSavedWeeks(weeks);
      if (!stateRes) return;
      if (!stateRes.ok) {
        stale();
        return fail("week", errorText(stateRes.data, "Could not load week."), "load");
      }
      setProblem(null);
      const state = stateOf(stateRes.data);
      if (state) applyState(state, true);
    },
    [week],
  );

  function selectWeek(nextWeek: string) {
    setWeekInput(nextWeek);
    setWeekInputError("");
    if (isValidIsoWeek(nextWeek)) {
      currentWeekRef.current = nextWeek;
      setWeek(nextWeek);
    }
  }

  function submitWeek() {
    const trimmed = weekInput.trim();
    if (!isValidIsoWeek(trimmed)) return setWeekInputError(BAD_WEEK);
    setWeekInputError("");
    if (trimmed === week) void loadWeek(trimmed, true);
    else {
      currentWeekRef.current = trimmed;
      setWeek(trimmed);
    }
  }

  async function generate(action: GenerateAction, opts?: { confirmReplace?: boolean; scope?: ProblemScope }) {
    if (busy) return;
    const targetWeek = week;
    const scope = opts?.scope ?? (action === "posts" ? "pillar" : "brief");
    setReplacing(null);
    if (action !== "posts" && brief.goal.trim() === "") return fail(scope, "Campaign goal is empty. Enter a goal, then generate.", null);
    if (action !== "posts" && weekState?.pillar && !opts?.confirmReplace) return setReplacing(action);
    const body = {
      week: targetWeek,
      action,
      ...(action !== "posts" ? { brief: buildBriefPayload(brief) } : {}),
      ...(opts?.confirmReplace ? { confirmReplace: true } : {}),
      format: brief.format,
      length,
      reviewRequired: brief.reviewRequired,
    };
    const r = await start(action, () => apiJson("POST /api/week", { body }));
    if (!r || currentWeekRef.current !== targetWeek) return;
    if (!r.ok && r.status === 409 && action !== "posts" && !opts?.confirmReplace) {
      await loadWeek(targetWeek);
      if (currentWeekRef.current === targetWeek) setReplacing(action);
      return;
    }
    if (!r.ok) {
      if (action !== "all") return fail(scope, errorText(r.data, "Generation failed."), action);
      await loadSavedWeeks();
      const pillar = (await loadWeek(targetWeek))?.pillar;
      if (currentWeekRef.current !== targetWeek) return;
      const pillarSaved = "pillar" in r.data || (pillar && pillar.data.updated !== weekState?.pillar?.data.updated);
      return fail(scope, errorText(r.data, "Generation failed."), pillarSaved ? "posts" : "all");
    }
    await loadSavedWeeks();
    await loadWeek(targetWeek);
    if (currentWeekRef.current !== targetWeek) return;
    setPerfSync((n) => n + 1);
    const posts = action === "all" ? ("posts" in r.data ? r.data.posts : undefined) : (r.data as WeekPostSummary);
    const outcome = weekGenerateMessage(action, posts);
    if (outcome.error) {
      fail(scope, outcome.message, action === "all" ? "posts" : action);
      return;
    }
    toast({ message: outcome.message, ...(posts && (posts.skipped ?? 0) > 0 ? { duration: 8000 } : {}) });
    onGenerated(action);
  }

  async function savePillar(text: string): Promise<boolean> {
    if (busy || text.trim() === "") return false;
    const targetWeek = week;
    const r = await start("save-pillar", () => apiJson("PATCH /api/week", { body: { week: targetWeek, pillar: text }, networkError: SHORT_NET }));
    if (!r || currentWeekRef.current !== targetWeek) return false;
    if (!r.ok) {
      fail("pillar", errorText(r.data, "Could not save pillar.md."), "save-pillar");
      return false;
    }
    await loadWeek(targetWeek);
    if (currentWeekRef.current !== targetWeek) return false;
    toast({ message: "Saved pillar.md." });
    return true;
  }

  async function exportZip() {
    if (busy) return;
    const targetWeek = week;
    const r = await start("zip", async () => {
      const res = await apiRaw(`/api/export/${encodeURIComponent(targetWeek)}`, { method: "POST", networkError: SHORT_NET });
      const blob = res.ok && res.res ? await res.res.blob().catch(() => null) : null;
      if (res.ok && !blob) return null;
      if (blob) downloadBlob(blob, `${targetWeek}.zip`);
      return res;
    });
    if (currentWeekRef.current !== targetWeek) return;
    if (r === null) return fail("week", SHORT_NET, "zip");
    if (!r) return;
    if (!r.ok) return fail("week", reasonsOrError(r.data, "Could not export week ZIP."), "zip");
    const count = (name: string) => Number(r.res?.headers.get(name) ?? "0");
    const skippedDecks = count("X-Postline-Skipped-Decks");
    const leftOut = count("X-Postline-Unreadable-Files");
    const unverified = count("X-Postline-Unverified-Decks");
    const changed = count("X-Postline-Changed-Posts");
    const notes = [
      leftOut > 0 ? `Left out ${leftOut} file(s) that could not be read. README.md in the ZIP names them.` : "",
      skippedDecks > 0 ? `Skipped ${skippedDecks} outdated deck(s) (not deleted).` : "",
      unverified > 0 ? `Could not check ${unverified} deck(s). See README.md in the ZIP.` : "",
      changed > 0 ? `${changed} post(s) changed during the export and were not marked as exported.` : "",
    ].filter(Boolean);
    await loadWeek(targetWeek);
    if (currentWeekRef.current !== targetWeek) return;
    toast(
      notes.length > 0
        ? { message: [`Downloaded ${targetWeek}.zip.`, ...notes].join(" "), duration: 8000 }
        : { message: `Downloaded ${targetWeek}.zip.` },
    );
  }

  function retry() {
    const again = problem?.again;
    if (again === "load") void loadWeek(week, true);
    else if (again === "zip") void exportZip();
    else if (again === "all" || again === "pillar" || again === "posts") void generate(again, { scope: problem?.scope });
  }

  function updatePost(date: string, channel: Channel, updated: WeekDayPostEntry) {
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

  const loadingWeek = loadedWeek !== week;
  const shown = loadingWeek ? null : weekState;
  const weekDates = useMemo(() => getWeekDates(week), [week]);
  const days = useMemo(() => shown?.days ?? [], [shown]);
  const counts = useMemo(() => countPosts(days.flatMap((d) => d.posts)), [days]);
  const topic = brief.topic;

  const perfPosts: PerfPostOption[] = useMemo(
    () =>
      days.flatMap((day) =>
        day.posts.map((post) => {
          const postFormat: PostFormat = post.data.format === "carousel" ? "carousel" : "text";
          return {
            id: weekPostId(week, post.data.id?.trim() || `${day.date}-${post.platform}`),
            date: day.date,
            platform: post.platform,
            topic: typeof post.data.topic === "string" ? post.data.topic : topic || "General",
            format: postFormat,
          };
        }),
      ),
    [days, topic, week],
  );

  const locked = busy !== "";

  return {
    week,
    weekInput,
    weekInputError,
    setWeekInput: (value: string) => {
      setWeekInput(value);
      setWeekInputError("");
    },
    savedWeeks,
    weekState: shown,
    weekDates,
    days,
    counts,
    brief,
    patchBrief,
    length,
    setLength,
    pillarText: shown?.pillar?.body?.trim() ?? "",
    problem,
    busy,
    locked,
    loadingWeek,
    perfSync,
    perfPosts,
    bumpPerf: () => setPerfSync((n) => n + 1),
    selectWeek,
    shiftWeek: (delta: number) => selectWeek(shiftIsoWeek(week, delta)),
    submitWeek,
    reloadWeek: async () => {
      await loadWeek(week);
    },
    generate,
    replacing,
    cancelReplace: () => setReplacing(null),
    savePillar,
    exportZip,
    retry,
    updatePost,
  };
}

export type WeekModel = ReturnType<typeof useWeek>;
