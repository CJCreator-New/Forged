"use client";

import Link from "next/link";
import { Button, Icon, PageShell, buttonClass } from "@/components/ui";

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <PageShell>
      <div role="alert" className="mx-auto mt-12 grid max-w-lg justify-items-start gap-3 rounded-xl border border-danger-border bg-danger-bg p-6">
        <span className="grid size-9 place-items-center rounded-lg border border-danger-border bg-surface text-danger-text">
          <Icon name="circle-alert" />
        </span>
        <h1 className="font-serif text-xl font-medium text-foreground">This screen stopped working</h1>
        <p className="text-sm text-muted">
          Nothing was deleted. Your saved posts stay in <code className="text-xs">content/</code>. Try again, or go back to Studio.
        </p>
        {digest && <p className="font-mono text-xs text-subtle">Error reference {digest}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="primary" icon="refresh-cw" onClick={() => retry()}>
            Try again
          </Button>
          <Link href="/" className={buttonClass("secondary")}>
            Go to Studio
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
