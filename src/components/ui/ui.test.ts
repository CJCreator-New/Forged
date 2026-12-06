import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Alert, Button, Card, Checkbox, DefaultCurrent, Field, RadioCards, Select, StatusText, Switch, TextArea, TextInput } from "./index";
import type { ButtonVariant, InputLook } from "./index";

const html = (node: ReactNode) => renderToStaticMarkup(node);
const noop = () => {};
const screenCheckbox = (label: string, input: Record<string, unknown>, text: ReactNode) =>
  html(h("label", { className: label }, h("input", { type: "checkbox", ...input }), text));
const screenRadio = (label: string, input: Record<string, unknown>, ...rest: ReactNode[]) =>
  h("label", { key: String(input.value), className: label }, h("input", { type: "radio", ...input, onChange: noop, className: RADIO_INPUT }), ...rest);

const BUTTON_CASES = [
  ["primary", "min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["primary-offset", "min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"],
  ["primary-hero", "min-h-[42px] rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"],
  ["primary-38", "min-h-[38px] rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["primary-36", "min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["primary-36-xs", "min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["primary-36-xs-nofade", "min-h-[36px] rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"],
  ["primary-34-xs", "min-h-[34px] rounded-md bg-accent px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["success-38", "min-h-[38px] rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary", "min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary-offset", "min-h-[40px] rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"],
  ["secondary-38-offset", "min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"],
  ["secondary-38", "min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary-36", "min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary-36-xs", "min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary-36-xs-muted", "min-h-[36px] rounded-lg border border-border-strong bg-background px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary-34-xs", "min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary-34-xs-muted", "min-h-[34px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs text-muted transition-colors hover:bg-surface-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["secondary-32-xs", "min-h-[32px] rounded-md border border-border-strong bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["surface-36-xs", "min-h-[36px] rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"],
  ["surface-36-xs-tight", "min-h-[36px] rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["surface-32-xs-outline", "inline-flex min-h-[32px] items-center rounded-md border border-border-strong bg-surface px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"],
  ["icon-36", "inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring md:hidden"],
  ["link", "inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["link-nofade", "inline-flex min-h-[32px] items-center rounded px-2 py-1 text-xs font-medium text-muted underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"],
  ["link-accent", "inline-flex min-h-[32px] items-center self-start rounded px-2 py-1 text-xs font-medium text-accent-text underline hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"],
] as const;

const INPUT_CASES = [
  ["field", "min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-normal text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"],
  ["field-tight", "min-h-[38px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"],
  ["field-tight-w32", "min-h-[38px] w-32 rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"],
  ["field-xs", "min-h-[34px] w-full rounded-md border border-border-strong bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"],
  ["surface", "mt-1 min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"],
  ["offset", "min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"],
  ["offset-auto", "min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"],
  ["hero", "min-h-[42px] flex-1 rounded-lg border border-border-strong bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"],
  ["select-xs", "min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["select-sm", "min-h-[36px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"],
  ["select-field", "min-h-[38px] rounded-lg border border-border-strong bg-background px-2.5 py-1.5 text-sm font-normal text-foreground focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"],
  ["select-field-xs", "min-h-[34px] rounded-md border border-border-strong bg-background px-2 py-1 text-xs text-foreground focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"],
  ["area-lg", "w-full rounded-lg border border-border-strong bg-background p-3 text-base text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"],
  ["area", "w-full rounded-lg border border-border-strong bg-background p-3 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"],
  ["area-mono", "w-full rounded-lg border border-border-strong bg-background p-3.5 font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"],
] as const;

describe("Button", () => {
  it.each(BUTTON_CASES)("%s", (variant, cls) => {
    expect(html(h(Button, { type: "button", variant: variant as ButtonVariant }, "Go"))).toBe(`<button type="button" class="${cls}">Go</button>`);
  });
  it("submit + disabled keeps the screen's attributes (voice-flow.tsx:200)", () => {
    expect(html(h(Button, { type: "submit", variant: "primary", disabled: true }, "Regenerate voice.md"))).toBe(
      '<button type="submit" disabled="" class="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50">Regenerate voice.md</button>',
    );
  });
  it("prefix goes first (post-card.tsx:384)", () => {
    expect(html(h(Button, { type: "button", variant: "primary-34-xs", className: "ml-auto" }, "x"))).toBe(
      '<button type="button" class="ml-auto min-h-[34px] rounded-md bg-accent px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50">x</button>',
    );
  });
  it("append goes last (carousel-flow.tsx:767)", () => {
    expect(html(h(Button, { type: "button", variant: "secondary-38-offset", append: "px-2.5 py-1 text-xs" }, "x"))).toBe(
      '<button type="button" class="min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface px-2.5 py-1 text-xs">x</button>',
    );
  });
});

describe("inputs", () => {
  it.each(INPUT_CASES)("%s on input, select and textarea", (look, cls) => {
    const l = look as InputLook;
    expect(html(h(TextInput, { look: l, id: "a", type: "text" }))).toBe(`<input id="a" type="text" class="${cls}"/>`);
    expect(html(h(Select, { look: l, id: "a", defaultValue: "1" }, h("option", { value: "1" }, "One")))).toBe(
      `<select id="a" class="${cls}"><option value="1" selected="">One</option></select>`,
    );
    expect(html(h(TextArea, { look: l, id: "a", rows: 4 }))).toBe(`<textarea id="a" rows="4" class="${cls}"></textarea>`);
  });
  it("voice-flow.tsx:177 textarea", () => {
    expect(html(h(TextArea, { look: "area", id: "voice-sample-0", value: "", onChange: noop, rows: 4, disabled: false, placeholder: "Paste a real post or paragraph written in your voice..." }))).toBe(
      '<textarea id="voice-sample-0" rows="4" placeholder="Paste a real post or paragraph written in your voice..." class="w-full rounded-lg border border-border-strong bg-background p-3 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"></textarea>',
    );
  });
  it("prefix (week-flow.tsx:777) and append (carousel-flow.tsx:588)", () => {
    expect(html(h(TextArea, { look: "field", className: "w-full leading-relaxed" }))).toBe(
      '<textarea class="w-full leading-relaxed min-h-[38px] rounded-lg border border-border-strong bg-background px-3 py-2 text-sm font-normal text-foreground placeholder:text-muted focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/40"></textarea>',
    );
    expect(html(h(TextInput, { look: "offset", append: "font-mono" }))).toBe(
      '<input class="min-h-[38px] w-full rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface font-mono"/>',
    );
  });
});

describe("Alert live", () => {
  it("week-flow.tsx:536 with and without a message", () => {
    expect(html(h(Alert, { mode: "live" }, "Boom"))).toBe(
      '<div role="alert" aria-live="assertive"><p class="rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger-text">Boom</p></div>',
    );
    expect(html(h(Alert, { mode: "live" }, ""))).toBe('<div role="alert" aria-live="assertive"></div>');
  });
  it("voice-flow.tsx:216 region class", () => {
    expect(html(h(Alert, { mode: "live", className: "mt-3" }, "e"))).toBe(
      '<div role="alert" aria-live="assertive" class="mt-3"><p class="rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger-text">e</p></div>',
    );
  });
  it("carousel-flow.tsx:422 / settings-flow.tsx:470 padding", () => {
    expect(html(h(Alert, { mode: "live", pad: "px-4 py-3" }, "e"))).toBe(
      '<div role="alert" aria-live="assertive"><p class="rounded-lg border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text">e</p></div>',
    );
  });
  it("week-flow.tsx:543 status region, hidden while an error shows", () => {
    expect(html(h(Alert, { mode: "live", role: "status" }, "Saved"))).toBe(
      '<div role="status" aria-live="polite"><p class="rounded-lg border border-success-border bg-success-bg p-3 text-sm text-success-text">Saved</p></div>',
    );
    expect(html(h(Alert, { mode: "live", role: "status", show: false }, "Saved"))).toBe('<div role="status" aria-live="polite"></div>');
  });
});

describe("Alert bare", () => {
  const cases: [string, Parameters<typeof Alert>[0], string][] = [
    ["voice-flow.tsx:117", { mode: "bare", className: "mt-3" }, '<p role="alert" class="mt-3 rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger-text">m</p>'],
    ["carousel-flow.tsx:701", { mode: "bare", className: "mt-2", pad: "px-3 py-2" }, '<p role="alert" class="mt-2 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-text">m</p>'],
    ["perf-panel.tsx:443", { mode: "bare", className: "mt-3", pad: "p-2.5", size: "xs" }, '<p role="alert" class="mt-3 rounded-lg border border-danger-border bg-danger-bg p-2.5 text-xs text-danger-text">m</p>'],
    ["post-card.tsx:395", { mode: "bare", radius: "md", pad: "p-2", size: "xs" }, '<p role="alert" class="rounded-md border border-danger-border bg-danger-bg p-2 text-xs text-danger-text">m</p>'],
    ["result-card.tsx:645", { mode: "bare", pad: "p-2.5" }, '<p role="alert" class="rounded-lg border border-danger-border bg-danger-bg p-2.5 text-sm text-danger-text">m</p>'],
    ["voice-flow.tsx:225", { mode: "bare", role: "status", className: "mt-3" }, '<p role="status" class="mt-3 rounded-lg border border-success-border bg-success-bg p-3 text-sm text-success-text">m</p>'],
    ["carousel-flow.tsx:416", { mode: "bare", role: "status", tone: "accent", pad: "px-4 py-3" }, '<p role="status" class="rounded-lg border border-accent/30 bg-accent-soft px-4 py-3 text-sm text-foreground">m</p>'],
    ["result-card.tsx:653", { mode: "bare", role: "status", tone: "warning", pad: "p-2.5" }, '<p role="status" class="rounded-lg border border-warning-border bg-warning-bg p-2.5 text-sm text-warning-text">m</p>'],
    ["carousel-flow.tsx:272", { mode: "bare", role: "note", tone: "warning", className: "mt-3", pad: "px-3 py-2.5" }, '<p role="note" class="mt-3 rounded-lg border border-warning-border bg-warning-bg px-3 py-2.5 text-sm text-warning-text">m</p>'],
    ["voice-flow.tsx:76", { mode: "bare", role: "note", tone: "warning", className: "mt-3" }, '<p role="note" class="mt-3 rounded-lg border border-warning-border bg-warning-bg p-3 text-sm text-warning-text">m</p>'],
    ["result-card.tsx:666", { mode: "bare", role: "status", tone: "neutral", pad: "p-2.5" }, '<p role="status" class="rounded-lg border border-border bg-background p-2.5 text-sm text-muted">m</p>'],
  ];
  it.each(cases)("%s", (_src, props, expected) => {
    expect(html(h(Alert, props, "m"))).toBe(expected);
  });
  it("renders nothing when empty, like {error && ...}", () => {
    expect(html(h(Alert, { mode: "bare" }, ""))).toBe("");
    expect(html(h(Alert, { mode: "bare" }))).toBe("");
  });
});

describe("StatusText", () => {
  const cases: [string, Parameters<typeof StatusText>[0], string][] = [
    ["carousel-flow.tsx:520", { ink: "success" }, "text-sm text-success-text"],
    ["carousel-flow.tsx:621", { className: "mt-3" }, "mt-3 text-sm text-muted"],
    ["carousel-flow.tsx:708", { className: "mt-2", ink: "success" }, "mt-2 text-sm text-success-text"],
    ["carousel-flow.tsx:762", { className: "mt-2", size: "xs" }, "mt-2 text-xs text-muted"],
    ["carousel-flow.tsx:799", { className: "mt-2", size: "xs", ink: "foreground" }, "mt-2 text-xs text-foreground"],
    ["week-flow.tsx:434", { className: "mt-6" }, "mt-6 text-sm text-muted"],
    ["perf-panel.tsx:448", { className: "mt-3", size: "xs", ink: "success" }, "mt-3 text-xs text-success-text"],
    ["post-card.tsx:400", { size: "xs", ink: "success" }, "text-xs text-success-text"],
    ["settings-flow.tsx:477", {}, "text-sm text-muted"],
    ["result-card.tsx:660", { size: "xs" }, "text-xs text-muted"],
  ];
  it.each(cases)("%s", (_src, props, cls) => {
    expect(html(h(StatusText, props, "note"))).toBe(`<p role="status" class="${cls}">note</p>`);
  });
});

describe("Checkbox", () => {
  it("carousel-flow.tsx:447", () => {
    expect(html(h(Checkbox, { look: "card", box: "plain", checked: true, onChange: noop }, "Carousel rendering on"))).toBe(
      screenCheckbox(
        "flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-border-strong bg-background px-3 py-2 text-sm text-foreground hover:border-accent/60",
        { checked: true, onChange: noop, className: "h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring" },
        "Carousel rendering on",
      ),
    );
  });
  it("settings-flow.tsx:495", () => {
    expect(html(h(Checkbox, { look: "row-strong", box: "plain", checked: false, disabled: true, onChange: noop }, "Render"))).toBe(
      '<label class="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground"><input type="checkbox" disabled="" class="h-4 w-4 accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"/>Render</label>',
    );
  });
  it("result-card.tsx:815", () => {
    expect(html(h(Checkbox, { look: "row", box: "boxed", checked: false, onChange: noop }, "x"))).toBe(
      '<label class="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-foreground"><input type="checkbox" class="h-4 w-4 rounded border-border-strong bg-background accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"/>x</label>',
    );
  });
  it("week-flow.tsx:708 (prefix, span text)", () => {
    expect(html(h(Checkbox, { look: "inline-muted", box: "boxed-focus", className: "mt-4", spanText: true, checked: true, onChange: noop }, "Require manual review before export (healthcare / HR topics)"))).toBe(
      screenCheckbox(
        "mt-4 inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-muted",
        { checked: true, onChange: noop, className: "h-4 w-4 rounded border-border-strong bg-background accent-accent focus:ring-2 focus:ring-focus-ring" },
        h("span", null, "Require manual review before export (healthcare / HR topics)"),
      ),
    );
  });
  it("post-card.tsx:293", () => {
    expect(html(h(Checkbox, { look: "compact", box: "boxed-focus", spanText: true, checked: false, disabled: false, onChange: noop }, "review_required"))).toBe(
      '<label class="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 text-muted"><input type="checkbox" class="h-4 w-4 rounded border-border-strong bg-background accent-accent focus:ring-2 focus:ring-focus-ring"/><span>review_required</span></label>',
    );
  });
});

describe("Field", () => {
  it("label and control as siblings (voice-flow.tsx:163)", () => {
    expect(html(h(Field, { id: "voice-sample-0", look: "inline", label: "Sample 1" }, h("textarea", { id: "voice-sample-0" })))).toBe(
      '<label for="voice-sample-0" class="text-sm font-medium text-foreground">Sample 1</label><textarea id="voice-sample-0"></textarea>',
    );
  });
  it("wrapped, with a label prefix", () => {
    expect(html(h(Field, { id: "f", look: "block", labelClassName: "mt-3", wrap: "flex flex-col gap-1", label: "Topic" }, h("input", { id: "f" })))).toBe(
      '<div class="flex flex-col gap-1"><label for="f" class="mt-3 block text-xs font-medium text-muted">Topic</label><input id="f"/></div>',
    );
  });
  it("sr-only and mb-1 looks", () => {
    expect(html(h(Field, { id: "s", look: "sr-only", label: "Search" }, null))).toBe('<label for="s" class="sr-only">Search</label>');
    expect(html(h(Field, { id: "w", look: "inherit", label: "Saved weeks" }, null))).toBe('<label for="w">Saved weeks</label>');
    expect(html(h(Field, { id: "s", look: "block-mb", label: "L" }, null))).toBe('<label for="s" class="mb-1 block text-xs font-medium text-muted">L</label>');
  });
});

const ACTIVE = "border-accent bg-accent-soft text-foreground";
const IDLE = "border-border-strong bg-background text-muted hover:border-accent/60 hover:text-foreground";
const RADIO_INPUT = "accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring";
const SWATCH = (cs: string[]) =>
  `<span aria-hidden="true" class="flex overflow-hidden rounded border border-border-strong">${cs.map((c) => `<span class="inline-block h-3.5 w-3.5" style="background:${c}"></span>`).join("")}</span>`;

describe("RadioCards", () => {
  const swatch = (cs: string[]) =>
    h("span", { "aria-hidden": "true", className: "flex overflow-hidden rounded border border-border-strong" }, ...cs.map((c) => h("span", { key: c, className: "inline-block h-3.5 w-3.5", style: { background: c } })));
  it("swatch markup matches carousel-flow.tsx:498", () => {
    expect(html(swatch(["#000"]))).toBe(SWATCH(["#000"]));
  });
  it("carousel-flow.tsx:481 theme cards with swatches and no disabled attribute", () => {
    const L = "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors";
    const out = html(
      h(RadioCards<string>, {
        name: "theme",
        value: "a",
        onChange: noop,
        look: "card",
        className: "mt-2 flex flex-wrap gap-2",
        options: [
          { value: "a", label: "Alpha", swatch: ["#000", "#fff"] },
          { value: "b", label: "Beta", swatch: ["#111"] },
        ],
      }),
    );
    expect(out).toBe(
      html(
        h(
          "div",
          { className: "mt-2 flex flex-wrap gap-2" },
          screenRadio(`${L} ${ACTIVE}`, { name: "theme", value: "a", checked: true }, swatch(["#000", "#fff"]), "Alpha"),
          screenRadio(`${L} ${IDLE}`, { name: "theme", value: "b", checked: false }, swatch(["#111"]), "Beta"),
        ),
      ),
    );
    expect(out).not.toContain("disabled");
  });
  it("settings-flow.tsx:750 numeric variants, disabled", () => {
    const L = "flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors";
    const out = html(
      h(RadioCards<number>, { name: "variants", value: 2, onChange: noop, look: "card-sm", className: "mt-3 flex flex-wrap gap-2", disabled: true, options: [{ value: 1, label: "1" }, { value: 2, label: "2" }] }),
    );
    expect(out).toBe(
      html(
        h(
          "div",
          { className: "mt-3 flex flex-wrap gap-2" },
          screenRadio(`${L} ${IDLE}`, { name: "variants", value: 1, checked: false, disabled: true }, "1"),
          screenRadio(`${L} ${ACTIVE}`, { name: "variants", value: 2, checked: true, disabled: true }, "2"),
        ),
      ),
    );
  });
  it("settings-flow.tsx:531 theme (taller)", () => {
    expect(html(h(RadioCards<string>, { name: "t", value: "x", onChange: noop, look: "card-tall", className: "w", options: [{ value: "x", label: "X" }] }))).toBe(
      html(h("div", { className: "w" }, screenRadio(`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${ACTIVE}`, { name: "t", value: "x", checked: true }, "X"))),
    );
  });
  it("settings-flow.tsx:577 plain list has no active/idle classes", () => {
    expect(html(h(RadioCards<string>, { name: "styling-corner", value: "r", onChange: noop, look: "plain", className: "mt-2 flex flex-col gap-1.5", disabled: false, options: [{ value: "r", label: "Round" }, { value: "s", label: "Square" }] }))).toBe(
      html(
        h(
          "div",
          { className: "mt-2 flex flex-col gap-1.5" },
          screenRadio("flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-foreground", { name: "styling-corner", value: "r", checked: true, disabled: false }, "Round"),
          screenRadio("flex min-h-[32px] cursor-pointer items-center gap-2 text-sm text-foreground", { name: "styling-corner", value: "s", checked: false, disabled: false }, "Square"),
        ),
      ),
    );
  });
});

describe("DefaultCurrent", () => {
  it("settings-flow.tsx:520 (accent)", () => {
    expect(html(h(DefaultCurrent, { def: "light", current: "dark" }))).toBe(
      '<span class="text-xs text-muted">Default: <span class="font-mono text-foreground">light</span> · Current: <span class="font-mono text-accent-text">dark</span></span>',
    );
  });
  it("settings-flow.tsx:505 (boolean: success when saved on, foreground when off)", () => {
    expect(html(h(DefaultCurrent, { def: "off", current: "on", tone: "success" }))).toContain('<span class="font-mono text-success-text">on</span>');
    expect(html(h(DefaultCurrent, { def: "off", current: "off", tone: "foreground" }))).toContain('<span class="font-mono text-foreground">off</span></span>');
  });
});

describe("Switch", () => {
  const BTN = "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50";
  const KNOB = "inline-block h-4 w-4 transform rounded-full transition-transform";
  const LABEL = '<label for="ws-trend-mode" class="cursor-pointer py-1 text-xs font-medium text-foreground">Trend mode</label>';
  it("daily-flow.tsx:340 on", () => {
    expect(html(h(Switch, { id: "ws-trend-mode", on: true, label: "Trend mode", disabled: false, onToggle: noop }))).toBe(
      `<div class="flex min-h-[36px] items-center gap-2"><button type="button" role="switch" id="ws-trend-mode" aria-checked="true" class="${BTN} border-accent bg-accent"><span class="${KNOB} translate-x-5 bg-white"></span></button>${LABEL}</div>`,
    );
  });
  it("daily-flow.tsx:340 loading (null) is off and disabled", () => {
    expect(html(h(Switch, { id: "ws-trend-mode", on: null, label: "Trend mode", disabled: true, onToggle: noop }))).toBe(
      `<div class="flex min-h-[36px] items-center gap-2"><button type="button" role="switch" id="ws-trend-mode" aria-checked="false" disabled="" class="${BTN} border-border-strong bg-background"><span class="${KNOB} translate-x-1 bg-muted"></span></button>${LABEL}</div>`,
    );
  });
});

describe("Card", () => {
  const cases: [string, Parameters<typeof Card>[0], string][] = [
    ["voice-flow.tsx:105", { as: "section", "aria-labelledby": "current-voice", pad: "p-5" }, '<section aria-labelledby="current-voice" class="rounded-xl border border-border bg-surface p-5">c</section>'],
    ["p-4 shadow-sm", { pad: "p-4", append: "shadow-sm" }, '<div class="rounded-xl border border-border bg-surface p-4 shadow-sm">c</div>'],
    ["mt-6 p-4 sm:p-5", { className: "mt-6", pad: "p-4 sm:p-5" }, '<div class="mt-6 rounded-xl border border-border bg-surface p-4 sm:p-5">c</div>'],
    ["flex row px-4 py-3", { className: "flex flex-wrap items-center gap-2", pad: "px-4 py-3" }, '<div class="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3">c</div>'],
    ["overflow-x-auto, no pad", { className: "overflow-x-auto" }, '<div class="overflow-x-auto rounded-xl border border-border bg-surface">c</div>'],
  ];
  it.each(cases)("%s", (_src, props, expected) => {
    expect(html(h(Card, props, "c"))).toBe(expected);
  });
});
