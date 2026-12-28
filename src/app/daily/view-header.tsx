import type { ReactNode, Ref } from "react";

export type ViewHeaderProps = {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
};

export function ViewHeader({ id, title, description, actions, headingRef }: ViewHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 flex-1 basis-72">
        <h2 id={id} ref={headingRef} tabIndex={-1} className="scroll-mt-28 rounded-sm text-xl font-semibold text-foreground">
          {title}
        </h2>
        {description && <p className="mt-0.5 wrap-anywhere text-meta text-subtle">{description}</p>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
    </div>
  );
}
