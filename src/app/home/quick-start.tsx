"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type InputHTMLAttributes } from "react";
import { Button, Card, Field, Icon } from "@/components/ui";

const TOPIC_ID = "home-topic";
const HINT_ID = "home-topic-hint";

function HeroInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type">) {
  return (
    <input
      {...props}
      type="text"
      className="min-h-14 w-full min-w-0 rounded-lg border border-border-strong bg-surface px-4 text-read text-foreground transition-[border-color,box-shadow] placeholder:text-subtle @xl:text-lg"
    />
  );
}

export function QuickStart() {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [pending, startTransition] = useTransition();

  function start(e: FormEvent) {
    e.preventDefault();
    const trimmed = topic.trim();
    startTransition(() => {
      setTopic("");
      router.push(trimmed ? `/daily?topic=${encodeURIComponent(trimmed)}` : "/daily");
    });
  }

  return (
    <Card as="form" aria-label="Quick start" onSubmit={start} pad="p-4" append="@xl:p-6">
      <div className="grid grid-cols-1 gap-x-3 @xl:grid-cols-[minmax(0,1fr)_auto]">
        <Field id={TOPIC_ID} label="Today's topic" className="row-span-2 grid-rows-subgrid">
          <HeroInput
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="e.g. Why local-first tools win"
            autoComplete="off"
            enterKeyHint="go"
            aria-describedby={HINT_ID}
          />
        </Field>
        <Button type="submit" variant="primary" loading={pending} append="mt-3 min-w-0 @max-xl:whitespace-normal @xl:col-start-2 @xl:row-start-2 @xl:mt-0 @xl:self-stretch">
          Start today&apos;s post
          {!pending && <Icon name="arrow-right" size={16} />}
        </Button>
      </div>
      <p id={HINT_ID} className="mt-3 text-meta text-subtle">
        Opens Daily with your topic filled in. Leave it empty to choose one there.
      </p>
    </Card>
  );
}
