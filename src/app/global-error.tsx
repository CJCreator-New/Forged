"use client";

import "./globals.css";

export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
        <main role="alert" className="grid max-w-lg justify-items-start gap-3 rounded-xl border border-danger-border bg-danger-bg p-6">
          <h1 className="text-xl font-semibold">Postline could not start this screen</h1>
          <p className="text-sm text-muted">
            Nothing was deleted. Your saved posts stay in <code className="text-xs">content/</code>. Try again, or reload the page.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => retry()}
              className="inline-flex min-h-(--control) items-center rounded-lg bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-hover"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-(--control) items-center rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium text-foreground hover:bg-sunken"
            >
              Reload page
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
