import type { ReactNode } from "react";
import { Alert, Badge, Button, Card, EmptyState, SectionHeader, Skeleton, Table, Td, Th, Tr, cls, cx } from "@/components/ui";
import { orderedTasks, type KeyField, type ModelRoute } from "./features";
import type { DetailsState } from "./use-settings-details";

const KEY_ROWS: { field: KeyField; provider: string; envName: string; purpose: string }[] = [
  { field: "openrouter", provider: "OpenRouter", envName: "OPENROUTER_API_KEY", purpose: "Main gateway for primary and fallback models" },
  { field: "anthropic", provider: "Anthropic", envName: "ANTHROPIC_API_KEY", purpose: "Optional. Direct Anthropic models" },
  { field: "openai", provider: "OpenAI", envName: "OPENAI_API_KEY", purpose: "Optional. Direct OpenAI models" },
  { field: "tavily", provider: "Tavily", envName: "TAVILY_API_KEY", purpose: "Trend mode web search" },
  { field: "firecrawl", provider: "Firecrawl", envName: "FIRECRAWL_API_KEY", purpose: "Optional. Trend mode page scraping" },
];

const MODEL_SKELETON_ROWS = ["w-12", "w-14", "w-12", "w-14", "w-20", "w-16"] as const;

function Section({ id, title, description, busy, children }: { id: string; title: string; description: ReactNode; busy: boolean; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} aria-busy={busy || undefined} className="grid scroll-mt-4 gap-4">
      <SectionHeader id={`${id}-title`} title={title} description={description} />
      {children}
    </section>
  );
}

function KeyStatus({ phase, set }: { phase: DetailsState["phase"]; set: boolean }) {
  if (phase === "loading" || phase === "retrying") return <Skeleton className="h-5.5 w-16 rounded-full" />;
  if (phase === "error") return <Badge icon="minus">Unknown</Badge>;
  return set ? (
    <Badge tone="success" icon="check">
      Set
    </Badge>
  ) : (
    <Badge icon="minus">Missing</Badge>
  );
}

export function KeysSection({ state }: { state: DetailsState }) {
  const { phase, error, details, retry } = state;
  const waiting = phase === "loading" || phase === "retrying";
  return (
    <Section
      id="keys"
      title="API keys"
      busy={waiting}
      description={
        <>
          Read from <code className={cls.path}>.env.local</code> on this computer. Only whether a key is set is shown, never its value.
        </>
      }
    >
      {(phase === "error" || phase === "retrying") && error && (
        <Alert mode="bare">
          <span className="block">{error}</span>
          <span className="block">Key status, model routes and search usage are not shown until this loads.</span>
          <Button type="button" variant="secondary" size="sm" icon="refresh-cw" className="mt-3" loading={phase === "retrying"} onClick={retry}>
            {phase === "retrying" ? "Trying again…" : "Try again"}
          </Button>
        </Alert>
      )}
      <div className="@container">
        <Table label="API key status">
          <thead>
            <Tr>
              <Th>Key</Th>
              <Th className="@max-xl:hidden">Used for</Th>
              <Th className="w-32">Status</Th>
            </Tr>
          </thead>
          <tbody>
            {KEY_ROWS.map(({ field, provider, envName, purpose }) => (
              <Tr key={field}>
                <Td>
                  <span className="block font-medium text-foreground">{provider}</span>
                  <span className="block text-meta text-subtle @xl:hidden">{purpose}</span>
                  <code className={cls.path}>{envName}</code>
                </Td>
                <Td className="text-muted @max-xl:hidden">{purpose}</Td>
                <Td className="w-32 whitespace-nowrap">
                  <KeyStatus phase={phase} set={details.keys[field]} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </div>
    </Section>
  );
}

function Fallbacks({ ids }: { ids: readonly string[] }) {
  if (ids.length === 0) return <span className="text-meta text-subtle">None</span>;
  return (
    <ol className="grid gap-1.5">
      {ids.map((id, i) => (
        <li key={`${id}-${i}`} className="font-mono text-xs break-all text-muted">
          {id}
        </li>
      ))}
    </ol>
  );
}

function ModelRows({ models }: { models: Record<string, ModelRoute> }) {
  return (
    <>
      {orderedTasks(models).map((task) => {
        const route = models[task];
        return (
          <Tr key={task}>
            <Td className="w-24 font-mono text-xs font-medium wrap-anywhere text-foreground">{task}</Td>
            <Td>
              <span className="block font-mono text-xs break-all text-foreground">{route.primary}</span>
              <div className="mt-3 grid gap-1.5 @2xl:hidden">
                <span className="text-overline uppercase text-subtle">Fallbacks</span>
                <Fallbacks ids={route.fallback} />
              </div>
            </Td>
            <Td className="@max-2xl:hidden">
              <Fallbacks ids={route.fallback} />
            </Td>
          </Tr>
        );
      })}
    </>
  );
}

export function ModelsSection({ state }: { state: DetailsState }) {
  const { phase, details } = state;
  const waiting = phase === "loading" || phase === "retrying";
  const empty = phase === "ready" && Object.keys(details.models).length === 0;
  return (
    <Section
      id="models"
      title="Models"
      busy={waiting}
      description={
        <>
          Which model each task uses, from <code className={cls.path}>config/models.json</code>. Fallbacks are tried in order.
        </>
      }
    >
      {empty && (
        <EmptyState icon="cpu" title="No model routes found">
          Add a task with a primary model to <code className={cls.path}>config/models.json</code>, then reload this page.
        </EmptyState>
      )}
      {phase === "error" && <p className={cx(cls.well, "p-4 text-sm text-muted")}>Model routes are not shown because the settings details did not load.</p>}
      {(waiting || (phase === "ready" && !empty)) && (
        <div className="@container">
          <Table label="Model routing">
            <thead>
              <Tr>
                <Th className="w-24">Task</Th>
                <Th>Primary model</Th>
                <Th className="@max-2xl:hidden">Fallbacks</Th>
              </Tr>
            </thead>
            <tbody>
              {waiting ? (
                MODEL_SKELETON_ROWS.map((width, i) => (
                  <Tr key={i}>
                    <Td>
                      <Skeleton className={cx("h-4", width)} />
                    </Td>
                    <Td>
                      <Skeleton className="h-4 w-full max-w-64" />
                    </Td>
                    <Td className="@max-2xl:hidden">
                      <Skeleton className="h-4 w-full max-w-56" />
                    </Td>
                  </Tr>
                ))
              ) : (
                <ModelRows models={details.models} />
              )}
            </tbody>
          </Table>
        </div>
      )}
    </Section>
  );
}

function NotLoaded() {
  return (
    <>
      <span aria-hidden="true" className="text-subtle">
        –
      </span>
      <span className="sr-only">Not loaded</span>
    </>
  );
}

export function UsageSection({ state }: { state: DetailsState }) {
  const { phase, details } = state;
  const waiting = phase === "loading" || phase === "retrying";
  const tiles = [
    ["Tavily searches", details.searchCalls.tavily],
    ["Firecrawl scrapes", details.searchCalls.firecrawl],
    ["Total calls", details.searchCalls.total],
  ] as const;
  return (
    <Section id="usage" title="Search usage" busy={waiting} description="Trend mode lookups since the app last started. Stays at 0 while Trend mode is off.">
      <Card>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] divide-x divide-border">
          {tiles.map(([name, n]) => (
            <div key={name} className="flex min-w-0 flex-col-reverse justify-end gap-1 p-4 sm:px-6">
              <dt className="text-meta text-subtle">{name}</dt>
              <dd className="text-xl font-semibold text-foreground tabular-nums">
                {waiting ? <Skeleton className="h-6.5 w-10" /> : phase === "error" ? <NotLoaded /> : n.toLocaleString("en-US")}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    </Section>
  );
}
