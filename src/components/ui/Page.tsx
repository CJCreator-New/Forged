import type { ReactNode } from "react";
import { cx } from "./tokens";

export function PageShell({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <main id="main-content" tabIndex={-1} className={cx("mx-auto w-full max-w-(--page) px-4 pt-6 pb-16 focus-visible:outline-none sm:px-6 lg:px-10 lg:pt-8", className)}>
      {children}
    </main>
  );
}

export type PageHeaderProps = {
  overline: string;
  title: string;
  lede?: ReactNode;
  actions?: ReactNode;
};

export function PageHeader({ overline, title, lede, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <p className="text-overline uppercase text-accent-text">{overline}</p>
        <h1 className="mt-1.5 font-serif text-display font-medium text-foreground">{title}</h1>
        {lede && <p className="mt-2 max-w-prose text-base text-muted">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export type SectionHeaderProps = {
  title: ReactNode;
  id?: string;
  as?: "h2" | "h3";
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export function SectionHeader({ title, id, as: Tag = "h2", description, actions, className }: SectionHeaderProps) {
  return (
    <div className={cx("flex flex-wrap items-end justify-between gap-x-4 gap-y-3", className)}>
      <div className="min-w-0">
        <Tag id={id} className={Tag === "h2" ? "text-lg font-semibold text-foreground" : "text-base font-semibold text-foreground"}>
          {title}
        </Tag>
        {description && <p className="mt-0.5 text-meta text-subtle">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
