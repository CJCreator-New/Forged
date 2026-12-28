import fs from "node:fs";
import path from "node:path";
import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  DefaultCurrent,
  Dialog,
  Disclosure,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Kbd,
  PageHeader,
  PageShell,
  RadioCards,
  SectionHeader,
  Segmented,
  Select,
  Skeleton,
  SkeletonPage,
  StatusText,
  Stepper,
  Switch,
  Table,
  Tabs,
  Td,
  TextArea,
  TextInput,
  Th,
  buttonClass,
  cx,
  iconButtonClass,
  linkClass,
  tabPanelProps,
} from "./index";
import { ICON_NODES } from "./icon-nodes";
import { nextTab } from "./Tabs";
import { BUTTON_SIZE, BUTTON_VARIANT, CONTROL_SIZE, INPUT, TONE, controlClass } from "./tokens";

const html = (node: ReactNode) => renderToStaticMarkup(node);
const noop = () => {};
const KIT_DIR = path.resolve(import.meta.dirname);
const kitSources = fs
  .readdirSync(KIT_DIR)
  .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts") && f !== "icon-nodes.ts")
  .map((f) => [f, fs.readFileSync(path.join(KIT_DIR, f), "utf8")] as const);

describe("cx", () => {
  it("keeps order and drops falsy parts", () => {
    expect(cx("a", false, "b", null, undefined, "", "c")).toBe("a b c");
    expect(cx()).toBe("");
  });
});

describe("token discipline", () => {
  const BANNED: [string, RegExp][] = [
    ["raw hex colour", /#[0-9a-fA-F]{3,8}\b/],
    ["pixel literal", /\[\d+(\.\d+)?px\]/],
    ["palette colour", /\b(?:bg|text|border|ring|outline)-(?:white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d+)?\b/],
    ["removed focus outline", /\boutline-none\b(?![^"]*focus)/],
  ];
  it.each(kitSources)("%s uses only design tokens", (file, source) => {
    for (const [name, pattern] of BANNED) {
      if (name === "removed focus outline" && file === "Page.tsx") continue;
      expect(source.match(pattern)?.[0], `${file}: ${name}`).toBeUndefined();
    }
  });
});

describe("buttonClass", () => {
  const kinds = Object.keys(BUTTON_VARIANT) as (keyof typeof BUTTON_VARIANT)[];
  it.each(kinds)("%s carries the shared base, a size and its own look", (kind) => {
    const out = buttonClass(kind);
    expect(out).toContain("inline-flex");
    expect(out).toContain("disabled:opacity-50");
    expect(out).toContain(BUTTON_VARIANT[kind]);
    expect(out).toMatch(/min-h-\(--control(-sm)?\)/);
  });
  it("labels may wrap inside a narrow container instead of overflowing it", () => {
    expect(buttonClass("primary")).toContain("max-w-full");
    expect(buttonClass("primary")).not.toContain("whitespace-nowrap");
  });
  it("sizes map to the control height tokens", () => {
    expect(buttonClass("primary", "md")).toContain(BUTTON_SIZE.md);
    expect(buttonClass("primary", "sm")).toContain(BUTTON_SIZE.sm);
    expect(buttonClass("link")).toContain("min-h-(--control-sm)");
    expect(buttonClass("link")).not.toContain("px-3");
  });
  it("legacy names resolve to a current variant", () => {
    expect(buttonClass("primary-hero")).toBe(buttonClass("primary", "md"));
    expect(buttonClass("secondary-34-xs")).toBe(buttonClass("secondary", "sm"));
    expect(buttonClass("link-accent")).toBe(buttonClass("link", "sm"));
  });
  it("icon buttons are square at the control size", () => {
    expect(iconButtonClass()).toContain("size-(--control)");
    expect(iconButtonClass("secondary", "sm")).toContain("size-(--control-sm)");
  });
});

describe("linkClass", () => {
  it("is an underlined inline link that can wrap", () => {
    expect(linkClass()).toContain("underline");
    expect(linkClass()).toContain("text-accent-text");
    expect(linkClass("muted")).toContain("text-muted");
    expect(linkClass()).not.toContain("inline-flex");
  });
});

describe("Button", () => {
  it("renders the given type and label", () => {
    expect(html(h(Button, { type: "submit", variant: "primary" }, "Save draft"))).toBe(`<button type="submit" class="${buttonClass("primary")}">Save draft</button>`);
  });
  it("loading disables, marks busy and shows a spinner before the label", () => {
    const out = html(h(Button, { type: "button", variant: "primary", loading: true }, "Saving"));
    expect(out).toContain('disabled=""');
    expect(out).toContain('aria-busy="true"');
    expect(out).toMatch(/<svg[^>]*animate-spin[^>]*>.*<\/svg>Saving<\/button>$/);
  });
  it("icon is decorative and comes before the label", () => {
    const out = html(h(Button, { type: "button", variant: "secondary", icon: "copy" }, "Copy"));
    expect(out).toMatch(/<svg[^>]*aria-hidden="true"[^>]*>.*<\/svg>Copy<\/button>$/);
  });
  it("className goes first and append last", () => {
    const out = html(h(Button, { type: "button", variant: "ghost", className: "first", append: "last" }, "x"));
    expect(out).toContain(`class="first ${buttonClass("ghost")} last"`);
  });
});

describe("IconButton", () => {
  it("names itself and offers the same text as a tooltip", () => {
    const out = html(h(IconButton, { label: "Copy draft", icon: "copy" }));
    expect(out).toContain('type="button"');
    expect(out).toContain('aria-label="Copy draft"');
    expect(out).toContain('data-tip="Copy draft"');
  });
  it("tooltip can be turned off, flipped below and aligned to an edge", () => {
    expect(html(h(IconButton, { label: "x", icon: "x", tip: false }))).not.toContain("data-tip");
    const placed = html(h(IconButton, { label: "x", icon: "x", tipSide: "bottom", tipAlign: "end" }));
    expect(placed).toContain('data-tip-side="bottom"');
    expect(placed).toContain('data-tip-align="end"');
  });
});

describe("Icon", () => {
  const names = Object.keys(ICON_NODES) as (keyof typeof ICON_NODES)[];
  it("every icon has shapes and shares one stroke", () => {
    for (const name of names) {
      expect(ICON_NODES[name].length, name).toBeGreaterThan(0);
      const out = html(h(Icon, { name }));
      expect(out).toContain('stroke-width="1.75"');
      expect(out).toContain('aria-hidden="true"');
    }
  });
  it("size sets width and height, in rem so icons follow text zoom", () => {
    const out = html(h(Icon, { name: "check", size: 14 }));
    expect(out).toContain('width="14" height="14"');
    expect(out).toContain("width:0.875rem;height:0.875rem");
  });
});

describe("inputs", () => {
  it("default text input fills its field at the control height", () => {
    expect(html(h(TextInput, { id: "a" }))).toBe(`<input id="a" class="${controlClass()} w-full"/>`);
    expect(controlClass()).toContain(CONTROL_SIZE.md);
    expect(controlClass("sm")).toContain(CONTROL_SIZE.sm);
    expect(html(h(TextInput, { size: "lg" }))).toContain("min-h-14");
  });
  it("invalid state is styled from aria-invalid", () => {
    expect(controlClass()).toContain("aria-invalid:border-danger-text");
  });
  it("select and textarea share the control recipe", () => {
    expect(html(h(Select, { id: "s" }))).toContain(controlClass());
    expect(html(h(TextArea, { id: "t" }))).toContain("block w-full rounded-lg p-3");
  });
  it.each(Object.keys(INPUT) as (keyof typeof INPUT)[])("legacy look %s still resolves", (look) => {
    expect(html(h(TextInput, { look }))).toContain(INPUT[look]);
  });
});

describe("Field", () => {
  it("wires label, help and error to the control", () => {
    const out = html(h(Field, { id: "topic", label: "Topic", help: "One idea per post.", error: "Enter a topic to draft angles." }, h(TextInput, {})));
    expect(out).toContain('<label for="topic"');
    expect(out).toContain('id="topic"');
    expect(out).toContain('aria-describedby="topic-help topic-error"');
    expect(out).toContain('aria-invalid="true"');
    expect(out).toMatch(/<p id="topic-error" role="alert"[^>]*>.*Enter a topic to draft angles\./);
    expect(out).toContain('<p id="topic-help"');
  });
  it("has no error wiring when valid", () => {
    const out = html(h(Field, { id: "topic", label: "Topic" }, h(TextInput, {})));
    expect(out).not.toContain("aria-invalid=");
    expect(out).not.toContain("aria-describedby=");
    expect(out).not.toContain('role="alert"');
  });
  it("marks optional fields in words", () => {
    expect(html(h(Field, { id: "n", label: "Notes", optional: true }, h(TextInput, {})))).toContain("Optional");
  });
  it("legacy look renders the label alone", () => {
    expect(html(h(Field, { id: "x", look: "sr-only", label: "Hidden" }))).toBe('<label for="x" class="sr-only">Hidden</label>');
  });
});

describe("Alert", () => {
  it("live mode keeps the region mounted and announces by role", () => {
    expect(html(h(Alert, { mode: "live" }))).toBe('<div role="alert" aria-live="assertive"></div>');
    expect(html(h(Alert, { mode: "live", role: "status" }))).toBe('<div role="status" aria-live="polite"></div>');
    expect(html(h(Alert, { mode: "live", show: false }, "hidden"))).toBe('<div role="alert" aria-live="assertive"></div>');
  });
  it("defaults to danger for alerts and success for status, with an icon", () => {
    const alert = html(h(Alert, { mode: "live" }, "Could not save"));
    expect(alert).toContain(TONE.danger.box);
    expect(alert).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html(h(Alert, { mode: "live", role: "status" }, "Saved"))).toContain(TONE.success.box);
  });
  it("bare mode renders nothing when empty", () => {
    expect(html(h(Alert, { mode: "bare" }))).toBe("");
    expect(html(h(Alert, { mode: "bare" }, ""))).toBe("");
    expect(html(h(Alert, { mode: "bare", tone: "warning", role: "note" }, "Heads up"))).toMatch(/^<p role="note" class="[^"]*border-warning-border[^"]*">/);
  });
});

describe("StatusText", () => {
  it("is a polite status line", () => {
    expect(html(h(StatusText, {}, "Saved 2 files"))).toBe('<p role="status" class="text-sm text-muted">Saved 2 files</p>');
    expect(html(h(StatusText, { ink: "success", size: "xs" }, "ok"))).toBe('<p role="status" class="text-meta text-success-text">ok</p>');
  });
});

describe("Checkbox", () => {
  it("wraps the input in its label with optional help", () => {
    const out = html(h(Checkbox, { checked: true, onChange: noop, help: "Runs after drafting." }, "Humanise"));
    expect(out).toMatch(/^<label [^>]*><input type="checkbox"[^>]*checked=""[^>]*\/>/);
    expect(out).toContain("Humanise");
    expect(out).toContain("Runs after drafting.");
  });
  it("legacy look keeps label then text", () => {
    const out = html(h(Checkbox, { look: "row", checked: false, onChange: noop }, "Trend mode"));
    expect(out).toMatch(/^<label class="[^"]+"><input type="checkbox" class="[^"]+"\/>Trend mode<\/label>$/);
  });
});

describe("Switch", () => {
  it("exposes state through role and aria-checked", () => {
    const on = html(h(Switch, { id: "s", on: true, label: "Humanise", onToggle: noop }));
    expect(on).toContain('role="switch"');
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain('<label for="s"');
    expect(html(h(Switch, { id: "s", on: null, label: "Humanise", onToggle: noop }))).toContain('aria-checked="false"');
  });
  it("links help text", () => {
    expect(html(h(Switch, { id: "s", on: false, label: "L", help: "More", onToggle: noop }))).toContain('aria-describedby="s-help"');
  });
});

describe("Segmented", () => {
  const options = [
    { value: "short", label: "Short" },
    { value: "medium", label: "Medium" },
  ] as const;
  it("is a labelled radio group with one checked option", () => {
    const out = html(h(Segmented, { name: "len", label: "Length", value: "medium", options, onChange: noop }));
    expect(out).toMatch(/^<div role="radiogroup" aria-label="Length"/);
    expect(out.match(/type="radio"/g)).toHaveLength(2);
    expect(out.match(/checked=""/g)).toHaveLength(1);
    expect(out).toMatch(/value="medium"[^>]*checked=""|checked=""[^>]*value="medium"/);
  });
  it("shows selection without relying on colour alone", () => {
    const out = html(h(Segmented, { name: "len", label: "Length", value: "short", options, onChange: noop }));
    expect(out).toContain("has-checked:shadow-1");
    expect(out).toContain("forced-colors:has-checked:outline-2");
  });
});

describe("Tabs", () => {
  const tabs = [
    { id: "linkedin", label: "LinkedIn" },
    { id: "instagram", label: "Instagram", disabled: true },
    { id: "facebook", label: "Facebook" },
  ] as const;
  it("uses roving tabindex and links tabs to panels", () => {
    const out = html(h(Tabs, { idBase: "d", label: "Channel", tabs, value: "linkedin", onChange: noop }));
    expect(out).toMatch(/^<div role="tablist" aria-label="Channel"/);
    expect(out).toContain('id="d-tab-linkedin" aria-selected="true" aria-controls="d-panel-linkedin" tabindex="0"');
    expect(out).toContain('id="d-tab-facebook" aria-selected="false" aria-controls="d-panel-facebook" tabindex="-1"');
    expect(tabPanelProps("d", "linkedin")).toEqual({ role: "tabpanel", id: "d-panel-linkedin", "aria-labelledby": "d-tab-linkedin", tabIndex: 0 });
  });
  it("arrow keys wrap and skip disabled tabs", () => {
    expect(nextTab(tabs, "linkedin", "ArrowRight")).toBe("facebook");
    expect(nextTab(tabs, "facebook", "ArrowRight")).toBe("linkedin");
    expect(nextTab(tabs, "linkedin", "ArrowLeft")).toBe("facebook");
    expect(nextTab(tabs, "facebook", "Home")).toBe("linkedin");
    expect(nextTab(tabs, "linkedin", "End")).toBe("facebook");
    expect(nextTab(tabs, "linkedin", "a")).toBeNull();
    expect(nextTab([], "x", "Home")).toBeNull();
  });
});

describe("Stepper", () => {
  const steps = [
    { id: "topic", label: "Topic", state: "done" as const, detail: "AI in ops" },
    { id: "angle", label: "Angle", state: "current" as const },
    { id: "drafts", label: "Drafts", state: "todo" as const },
  ];
  it("marks the current step and says each state in words", () => {
    const out = html(h(Stepper, { label: "Progress", steps }));
    expect(out).toMatch(/^<ol aria-label="Progress"/);
    expect(out.match(/aria-current="step"/g)).toHaveLength(1);
    expect(out).toContain("Completed: ");
    expect(out).toContain("Current: ");
  });
  it("steps with an action are buttons", () => {
    const out = html(h(Stepper, { label: "Progress", steps: [{ ...steps[0], action: "Change", onSelect: noop }] }));
    expect(out).toContain('<button type="button"');
    expect(out).toContain("Change");
  });
});

describe("small pieces", () => {
  it("Badge pairs tone with optional icon", () => {
    const out = html(h(Badge, { tone: "success", icon: "check" }, "Reviewed"));
    expect(out).toContain(TONE.success.ink);
    expect(out).toMatch(/<svg.*<\/svg>Reviewed<\/span>$/);
  });
  it("Kbd is a kbd element", () => {
    expect(html(h(Kbd, {}, "Ctrl K"))).toMatch(/^<kbd [^>]*>Ctrl K<\/kbd>$/);
  });
  it("Card composes pad and append around the surface recipe", () => {
    expect(html(h(Card, { pad: "p-4", className: "mt-2", append: "grid" }, "c"))).toBe('<div class="mt-2 rounded-xl border border-border bg-surface shadow-1 p-4 grid">c</div>');
    expect(html(h(Card, { as: "section" }, "c"))).toMatch(/^<section /);
  });
  it("EmptyState shows title, help and a recovery action", () => {
    const out = html(h(EmptyState, { icon: "file-text", title: "No drafts yet", action: h("button", { type: "button" }, "Draft angles") }, "Enter a topic to begin."));
    expect(out).toContain("No drafts yet");
    expect(out).toContain("Enter a topic to begin.");
    expect(out).toContain("Draft angles");
  });
  it("Skeleton is hidden from assistive tech, the page skeleton announces loading", () => {
    expect(html(h(Skeleton, { className: "h-4 w-10" }))).toBe('<span aria-hidden="true" class="skeleton block h-4 w-10"></span>');
    expect(html(h(SkeletonPage, {}))).toMatch(/^<div role="status" aria-label="Loading"/);
  });
  it("Table scrolls inside a named, focusable region", () => {
    const out = html(h(Table, { label: "Reach by post" }, h("thead", {}, h("tr", {}, h(Th, {}, "Post"), h(Th, { numeric: true }, "Reach"))), h("tbody", {}, h("tr", {}, h(Td, {}, "a"), h(Td, { numeric: true }, "12")))));
    expect(out).toMatch(/^<div role="region" aria-label="Reach by post" tabindex="0"/);
    expect(out.match(/scope="col"/g)).toHaveLength(2);
    expect(out).toContain("tabular-nums");
  });
  it("PageShell is the skip-link target and PageHeader owns the h1", () => {
    const out = html(h(PageShell, {}, h(PageHeader, { overline: "Daily", title: "Daily posts", lede: "One topic, three drafts." })));
    expect(out).toMatch(/^<main id="main-content" tabindex="-1"/);
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain("font-serif text-display");
  });
  it("SectionHeader renders the requested level", () => {
    expect(html(h(SectionHeader, { title: "Checks", id: "checks" }))).toContain('<h2 id="checks"');
    expect(html(h(SectionHeader, { title: "Checks", as: "h3" }))).toContain("<h3");
  });
  it("Disclosure is a native details element", () => {
    const out = html(h(Disclosure, { summary: "Advanced", defaultOpen: true }, "body"));
    expect(out).toMatch(/^<details open=""/);
    expect(out).toContain("<summary");
  });
  it("Dialog renders no content while closed and labels itself by its title", () => {
    const out = html(h(Dialog, { open: false, onClose: noop, title: "Export week" }, "body"));
    expect(out).toMatch(/^<dialog aria-labelledby="[^"]+"/);
    expect(out).not.toContain("body");
    expect(html(h(Dialog, { open: true, onClose: noop, title: "Export week" }, "body"))).toContain("<h2");
  });
  it("DefaultCurrent prints both values", () => {
    expect(html(h(DefaultCurrent, { def: "Off", current: "On", tone: "success" }))).toMatch(/Default: <span[^>]*>Off<\/span> · Current: <span[^>]*text-success-text[^>]*>On<\/span>/);
  });
  it("RadioCards checks the active option and marks it beyond colour", () => {
    const out = html(h(RadioCards, { name: "t", value: "b", options: [{ value: "a", label: "A" }, { value: "b", label: "B", swatch: ["red"] }], onChange: noop }));
    expect(out.match(/checked=""/g)).toHaveLength(1);
    expect(out).toContain("forced-colors:outline");
    expect(out).toContain('aria-hidden="true"');
  });
});
