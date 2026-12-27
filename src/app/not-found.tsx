import Link from "next/link";
import { EmptyState, PageShell, buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <PageShell>
      <h1 className="sr-only">Page not found</h1>
      <EmptyState
        icon="search"
        title="Page not found"
        className="mx-auto mt-12 max-w-lg"
        action={
          <Link href="/" className={buttonClass("primary")}>
            Go to Studio
          </Link>
        }
      >
        No screen lives at this address. Check the link, or pick a screen from the navigation.
      </EmptyState>
    </PageShell>
  );
}
