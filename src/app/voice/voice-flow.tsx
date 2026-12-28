"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiJson, errorText } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { Alert, Button, Disclosure, EmptyState, Icon, Tabs, tabPanelProps, useToast, type TabItem } from "@/components/ui";
import { GuideCard, GuideSkeleton, VOICE_FILE } from "./guide-view";
import { SamplesForm } from "./samples-form";
import { MAX_SAMPLES, MIN_SAMPLES, checkSamples } from "./samples";

type Phase = "loading" | "retrying" | "ready" | "error";
type View = "guide" | "rebuild";

const TABS: readonly TabItem<View>[] = [
  {
    id: "guide",
    label: (
      <>
        <Icon name="book-open" size={16} />
        Guide
      </>
    ),
  },
  {
    id: "rebuild",
    label: (
      <>
        <Icon name="refresh-cw" size={16} />
        Rebuild
      </>
    ),
  },
];

export default function VoiceFlow() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [attempt, setAttempt] = useState(0);
  const [exists, setExists] = useState(false);
  const [content, setContent] = useState("");
  const [loadError, setLoadError] = useState("");
  const [samples, setSamples] = useState<string[]>(["", "", ""]);
  const [view, setView] = useState<View>("guide");
  const [focusTick, setFocusTick] = useState(0);
  const focusTarget = useRef<"guide" | "form">("guide");
  const { busy: busyKey, error, setError, run } = useAction<"generate">();
  const toast = useToast();
  const guideTitle = useRef<HTMLHeadingElement>(null);
  const formTitle = useRef<HTMLHeadingElement>(null);
  const busy = busyKey !== "";
  const locked = busy || phase === "loading" || phase === "retrying";

  useMountLoad(
    async (cancelled) => {
      const { ok, data } = await apiJson("GET /api/voice");
      if (cancelled()) return;
      if (!ok) {
        setLoadError(errorText(data, "Could not load the voice guide. Check that the app is running, then try again."));
        setPhase("error");
        return;
      }
      const found = data.exists === true;
      setExists(found);
      setContent(typeof data.content === "string" ? data.content : "");
      setLoadError("");
      if (phase === "retrying") focusHeading(found ? "guide" : "form");
      setPhase("ready");
    },
    [attempt],
  );

  useEffect(() => {
    if (focusTick === 0) return;
    (focusTarget.current === "guide" ? guideTitle : formTitle).current?.focus();
  }, [focusTick]);

  function focusHeading(target: "guide" | "form") {
    focusTarget.current = target;
    setFocusTick((n) => n + 1);
  }

  function retry() {
    setPhase("retrying");
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (locked) return;
    const check = checkSamples(samples);
    if (!check.ready) {
      setError(`Fill in ${MIN_SAMPLES} to ${MAX_SAMPLES} writing samples, or remove the empty boxes.`);
      return;
    }
    await run("generate", async () => {
      const { ok, data } = await apiJson("POST /api/voice", { body: { samples: check.trimmed } });
      if (!ok) return setError(errorText(data, "Could not build the voice guide. Check your API key in Settings, then try again."));
      setExists(true);
      setContent(typeof data.content === "string" ? data.content : "");
      setLoadError("");
      setPhase("ready");
      setView("guide");
      focusHeading("guide");
      toast({ message: `Saved voice guide to ${VOICE_FILE}` });
    });
  }

  async function copyGuide() {
    try {
      await navigator.clipboard.writeText(content);
      toast({ message: "Copied voice guide" });
    } catch {
      toast({ message: "Could not copy the guide. Select the text and copy it yourself.", tone: "danger" });
    }
  }

  const form = (mode: "build" | "rebuild" | "unknown") => (
    <SamplesForm mode={mode} samples={samples} onChange={setSamples} locked={locked} busy={busy} error={error} onSubmit={handleSubmit} titleRef={formTitle} />
  );

  if (phase === "loading") {
    return (
      <div className="mt-8 max-w-3xl">
        <GuideSkeleton />
      </div>
    );
  }

  if (phase === "error" || phase === "retrying") {
    return (
      <div className="mt-8 grid max-w-3xl gap-6">
        <Alert mode="bare">
          <span className="block">{loadError}</span>
          <span className="block">The saved guide was not changed. Try again in a moment.</span>
          <Button type="button" variant="secondary" size="sm" icon="refresh-cw" className="mt-3" loading={phase === "retrying"} onClick={retry}>
            {phase === "retrying" ? "Trying again…" : "Try again"}
          </Button>
        </Alert>
        <Disclosure summary="Build a guide from samples anyway">{form("unknown")}</Disclosure>
      </div>
    );
  }

  if (!exists) {
    return (
      <div className="mt-8 grid max-w-3xl gap-8">
        <EmptyState icon="feather" title="No voice guide yet">
          The guide tells every draft how you write. Until you build one from the samples below, drafts use a neutral voice.
        </EmptyState>
        {form("build")}
      </div>
    );
  }

  return (
    <div className="mt-8 grid max-w-3xl gap-6">
      <div>
        <Tabs idBase="voice" label="Voice guide views" tabs={TABS} value={view} onChange={setView} />
      </div>
      <div {...tabPanelProps("voice", "guide")} hidden={view !== "guide"} className="min-w-0">
        <GuideCard
          content={content}
          titleRef={guideTitle}
          actions={
            <Button type="button" variant="secondary" size="sm" icon="copy" onClick={copyGuide}>
              Copy guide
            </Button>
          }
        />
      </div>
      <div {...tabPanelProps("voice", "rebuild")} hidden={view !== "rebuild"} className="min-w-0">
        {form("rebuild")}
      </div>
    </div>
  );
}
