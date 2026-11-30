"use client";

import { useEffect, useState } from "react";

const MIN_SAMPLES = 3;
const MAX_SAMPLES = 5;

export default function VoiceFlow() {
  const [loading, setLoading] = useState(true);
  const [exists, setExists] = useState(false);
  const [content, setContent] = useState("");
  const [loadError, setLoadError] = useState("");

  const [samples, setSamples] = useState<string[]>(["", "", ""]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/voice");
        const data = (await res.json().catch(() => ({}))) as {
          exists?: boolean;
          content?: string;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(typeof data.error === "string" ? data.error : "Could not load voice profile.");
        } else {
          setExists(data.exists === true);
          setContent(typeof data.content === "string" ? data.content : "");
        }
      } catch {
        if (!cancelled) setLoadError("Could not reach the app. Is it still running?");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function updateSample(index: number, value: string) {
    setSamples((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  }

  function addSample() {
    setSamples((prev) => (prev.length < MAX_SAMPLES ? [...prev, ""] : prev));
  }

  function removeSample(index: number) {
    setSamples((prev) => (prev.length > MIN_SAMPLES ? prev.filter((_, idx) => idx !== index) : prev));
  }

  const trimmedSamples = samples.map((s) => s.trim());
  const hasEmptySlot = trimmedSamples.some((s) => s === "");
  const nonEmptySamples = trimmedSamples.filter((s) => s !== "");
  const isValidCount =
    !hasEmptySlot && nonEmptySamples.length >= MIN_SAMPLES && nonEmptySamples.length <= MAX_SAMPLES;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setStatus("");

    if (!isValidCount) {
      setError("Please fill in 3 to 5 non-empty writing samples (or remove empty boxes).");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ samples: nonEmptySamples }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        path?: string;
        content?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not generate voice profile.");
        return;
      }
      setExists(true);
      setContent(typeof data.content === "string" ? data.content : "");
      setStatus("Saved new voice profile to content/voice.md.");
    } catch {
      setError("Could not reach the app. Is it still running?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-8">
      <section
        aria-labelledby="current-voice"
        className="rounded-xl border border-border bg-surface p-5"
      >
        <h2 id="current-voice" className="text-lg font-semibold text-foreground">
          Current voice profile
        </h2>

        {loading && <p className="mt-2 text-sm text-muted">Loading content/voice.md...</p>}

        {loadError && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger-text"
          >
            {loadError}
          </p>
        )}

        {!loading && !loadError && (
          <>
            {exists ? (
              <div className="mt-3 flex flex-col gap-3">
                <p className="rounded-lg border border-success-border bg-success-bg p-3 text-sm text-success-text">
                  <strong>Active:</strong>{" "}
                  <code className="font-mono text-xs text-foreground">content/voice.md</code> is loaded and preserved
                  unless you choose to regenerate it below.
                </p>
                <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-4 text-sm text-foreground">
                  {content}
                </pre>
              </div>
            ) : (
              <p className="mt-3 rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-warning-text">
                No <code className="font-mono text-xs text-foreground">content/voice.md</code> file exists yet. Drafts
                will use a neutral voice until you generate one below.
              </p>
            )}
          </>
        )}
      </section>

      <section
        aria-labelledby="regen-voice"
        className="rounded-xl border border-border bg-surface p-5"
      >
        <h2 id="regen-voice" className="text-lg font-semibold text-foreground">
          Regenerate voice.md (optional)
        </h2>
        <p className="mt-1 text-sm text-muted">
          Paste 3 to 5 of your own writing samples. Generating will overwrite{" "}
          <code className="font-mono text-xs text-foreground">content/voice.md</code>.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {samples.map((sample, idx) => (
            <div key={idx} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`voice-sample-${idx}`} className="text-sm font-medium text-foreground">
                  Sample {idx + 1}
                </label>
                {samples.length > MIN_SAMPLES && (
                  <button
                    type="button"
                    onClick={() => removeSample(idx)}
                    disabled={busy}
                    className="inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
              </div>
              <textarea
                id={`voice-sample-${idx}`}
                value={sample}
                onChange={(e) => updateSample(idx, e.target.value)}
                rows={4}
                disabled={busy}
                placeholder="Paste a real post or paragraph written in your voice..."
                className="w-full rounded-lg border border-border-strong bg-background p-3 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
              />
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            {samples.length < MAX_SAMPLES && (
              <button
                type="button"
                onClick={addSample}
                disabled={busy}
                className="min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
              >
                Add sample ({samples.length} of {MAX_SAMPLES})
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !isValidCount}
              className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
            >
              {busy ? "Generating voice.md..." : "Regenerate voice.md"}
            </button>
          </div>

          {!isValidCount && (
            <p className="text-xs text-muted">
              Provide 3 to 5 non-empty writing samples to enable generation.
            </p>
          )}
        </form>

        <div role="alert" aria-live="assertive" className="mt-3">
          {error && (
            <p className="rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger-text">
              {error}
            </p>
          )}
        </div>
        {status && (
          <p
            role="status"
            className="mt-3 rounded-lg border border-success-border bg-success-bg p-3 text-sm text-success-text"
          >
            {status}
          </p>
        )}
      </section>
    </div>
  );
}
