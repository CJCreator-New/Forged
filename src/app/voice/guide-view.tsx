import type { ReactNode, Ref } from "react";
import { Badge, Card, Skeleton, SkeletonText, cls } from "@/components/ui";
import { countLabel, parseGuide, splitInline, type GuideBlock } from "./guide";

export const VOICE_FILE = "content/voice.md";

function Inline({ text }: { text: string }) {
  return (
    <>
      {splitInline(text).map((part, i) => {
        if (part.kind === "strong") {
          return (
            <strong key={i} className="font-semibold">
              {part.text}
            </strong>
          );
        }
        if (part.kind === "code") {
          return (
            <code key={i} className="rounded-xs bg-sunken px-1 font-mono text-sm">
              {part.text}
            </code>
          );
        }
        return part.text;
      })}
    </>
  );
}

function Block({ block }: { block: GuideBlock }) {
  if (block.kind === "heading") {
    if (block.level === 1) {
      return (
        <h3 className="mt-8 text-lg font-semibold text-foreground first:mt-0">
          <Inline text={block.text} />
        </h3>
      );
    }
    if (block.level === 2) {
      return (
        <h4 className="mt-8 text-base font-semibold text-foreground first:mt-0">
          <Inline text={block.text} />
        </h4>
      );
    }
    return (
      <h5 className="mt-6 text-sm font-semibold text-muted first:mt-0">
        <Inline text={block.text} />
      </h5>
    );
  }
  if (block.kind === "list") {
    const items = block.items.map((item, i) => (
      <li key={i} className="pl-1">
        <Inline text={item} />
      </li>
    ));
    return block.ordered ? (
      <ol start={block.start} className="mt-3 grid list-decimal gap-2 pl-5 marker:text-subtle first:mt-0">{items}</ol>
    ) : (
      <ul className="mt-3 grid list-disc gap-2 pl-5 marker:text-subtle first:mt-0">{items}</ul>
    );
  }
  if (block.kind === "quote") {
    return (
      <blockquote className="mt-3 whitespace-pre-line border-l-2 border-border-strong pl-4 text-muted first:mt-0">
        <Inline text={block.text} />
      </blockquote>
    );
  }
  if (block.kind === "code") {
    return <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-border bg-sunken p-3 font-mono text-sm first:mt-0">{block.text}</pre>;
  }
  return (
    <p className="mt-3 whitespace-pre-line first:mt-0">
      <Inline text={block.text} />
    </p>
  );
}

export function GuideProse({ content }: { content: string }) {
  const blocks = parseGuide(content);
  if (blocks.length === 0) {
    return <p className="text-sm text-muted">The file is empty. Rebuild it from samples so drafts have a voice to follow.</p>;
  }
  return (
    <div className="max-w-[68ch] wrap-anywhere text-read text-foreground">
      {blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </div>
  );
}

export function GuideCard({ content, titleRef, actions }: { content: string; titleRef: Ref<HTMLHeadingElement>; actions?: ReactNode }) {
  return (
    <Card as="section" aria-labelledby="voice-guide-title">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-b border-border p-4 sm:px-8 sm:py-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id="voice-guide-title" ref={titleRef} tabIndex={-1} className="text-lg font-semibold text-foreground">
              Current guide
            </h2>
            <Badge tone="success" icon="check">
              In use
            </Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-meta text-subtle">
            <code className={cls.path}>{VOICE_FILE}</code>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{countLabel(content.length, "character", "characters")}</span>
          </p>
        </div>
        {actions}
      </header>
      <div className="p-4 sm:p-8">
        <GuideProse content={content} />
      </div>
    </Card>
  );
}

export function GuideSkeleton() {
  return (
    <div role="status" aria-label="Loading voice guide" className="grid gap-6">
      <Skeleton className="h-12.5 w-56 rounded-xl" />
      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:px-8 sm:py-6">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <div className="grid max-w-[68ch] gap-8 p-4 sm:p-8">
          <Skeleton className="h-6 w-20" />
          <div className="grid gap-3">
            <Skeleton className="h-5 w-16" />
            <SkeletonText lines={3} />
          </div>
          <div className="grid gap-3">
            <Skeleton className="h-5 w-24" />
            <SkeletonText lines={2} />
          </div>
          <div className="grid gap-3">
            <Skeleton className="h-5 w-32" />
            <SkeletonText lines={4} />
          </div>
        </div>
      </Card>
    </div>
  );
}

export function BuildingSkeleton() {
  return (
    <Card pad="p-4 sm:p-6" className="grid gap-4">
      <Skeleton className="h-6 w-40" />
      <SkeletonText lines={5} className="max-w-[68ch]" />
    </Card>
  );
}
