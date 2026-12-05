"use client";

import { useState } from "react";
import { apiJson, errorText } from "@/lib/client/api";
import { useAction, useMountLoad } from "@/lib/client/use-action";
import { Alert, Button, Card, Field, TextArea } from "@/components/ui";

const MIN_SAMPLES = 3;
const MAX_SAMPLES = 5;
const H2 = "text-lg font-semibold text-foreground";
const FILE = <code className="font-mono text-xs text-foreground">content/voice.md</code>;

export default function VoiceFlow() {
  const [loading, setLoading] = useState(true);
  const [exists, setExists] = useState(false);
  const [content, setContent] = useState("");
  const [loadError, setLoadError] = useState("");
  const [samples, setSamples] = useState<string[]>(["", "", ""]);
  const { busy: busyKey, error, status, setError, setStatus, run } = useAction<"generate">();
  const busy = busyKey !== "";
  // Locked until the profile load settles, so nothing typed early can race the load result.
  const locked = busy || loading;

  useMountLoad(async (cancelled) => {
    const { ok, data } = await apiJson<{ exists?: boolean; content?: unknown }>("/api/voice");
    if (cancelled()) return;
    if (!ok) setLoadError(errorText(data, "Could not load voice profile."));
    else {
      setExists(data.exists === true);
      setContent(typeof data.content === "string" ? data.content : "");
    }
    setLoading(false);
  }, []);

  const nonEmptySamples = samples.map((s) => s.trim()).filter((s) => s !== "");
  const isValidCount = nonEmptySamples.length === samples.length && samples.length >= MIN_SAMPLES && samples.length <= MAX_SAMPLES;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (locked) return;
    if (!isValidCount) {
      setStatus("");
      setError("Please fill in 3 to 5 non-empty writing samples (or remove empty boxes).");
      return;
    }
    await run("generate", async () => {
      const { ok, data } = await apiJson<{ content?: unknown }>("/api/voice", { body: { samples: nonEmptySamples } });
      if (!ok) return setError(errorText(data, "Could not generate voice profile."));
      setExists(true);
      setContent(typeof data.content === "string" ? data.content : "");
      setStatus("Saved new voice profile to content/voice.md.");
    });
  }

  return (
    <div className="mt-6 flex flex-col gap-8">
      <Card as="section" aria-labelledby="current-voice" pad="p-5">
        <h2 id="current-voice" className={H2}>
          Current voice profile
        </h2>
        {loading && <p className="mt-2 text-sm text-muted">Loading content/voice.md...</p>}
        <Alert mode="bare" className="mt-3">
          {loadError}
        </Alert>
        {!loading &&
          !loadError &&
          (exists ? (
            <div className="mt-3 flex flex-col gap-3">
              <p className="rounded-lg border border-success-border bg-success-bg p-3 text-sm text-success-text">
                <strong>Active:</strong> {FILE} is loaded and preserved unless you choose to regenerate it below.
              </p>
              <pre className="whitespace-pre-wrap break-words rounded-lg border border-border bg-background p-4 text-sm text-foreground">
                {content}
              </pre>
            </div>
          ) : (
            <p className="mt-3 rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-warning-text">
              No {FILE} file exists yet. Drafts will use a neutral voice until you generate one below.
            </p>
          ))}
      </Card>

      <Card as="section" aria-labelledby="regen-voice" pad="p-5">
        <h2 id="regen-voice" className={H2}>
          Regenerate voice.md (optional)
        </h2>
        <p className="mt-1 text-sm text-muted">
          Paste 3 to 5 of your own writing samples. Generating will overwrite {FILE}.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {samples.map((sample, idx) => (
            <div key={idx} className="flex flex-col gap-1.5">
              <Field id={`voice-sample-${idx}`} label={`Sample ${idx + 1}`} look="inline" wrap="flex items-center justify-between gap-2">
                {samples.length > MIN_SAMPLES && (
                  <Button type="button" variant="link" onClick={() => setSamples((p) => (p.length > MIN_SAMPLES ? p.filter((_, i) => i !== idx) : p))} disabled={locked}>
                    Remove
                  </Button>
                )}
              </Field>
              <TextArea
                look="area"
                id={`voice-sample-${idx}`}
                value={sample}
                onChange={(e) => setSamples((p) => p.map((s, i) => (i === idx ? e.target.value : s)))}
                rows={4}
                disabled={locked}
                placeholder="Paste a real post or paragraph written in your voice..."
              />
            </div>
          ))}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            {samples.length < MAX_SAMPLES && (
              <Button type="button" variant="secondary" onClick={() => setSamples((p) => (p.length < MAX_SAMPLES ? [...p, ""] : p))} disabled={locked}>
                Add sample ({samples.length} of {MAX_SAMPLES})
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={locked || !isValidCount}>
              {busy ? "Generating voice.md..." : "Regenerate voice.md"}
            </Button>
          </div>

          {!isValidCount && <p className="text-xs text-muted">Provide 3 to 5 non-empty writing samples to enable generation.</p>}
        </form>

        <Alert mode="live" className="mt-3">
          {error}
        </Alert>
        <Alert mode="bare" role="status" className="mt-3">
          {status}
        </Alert>
      </Card>
    </div>
  );
}
