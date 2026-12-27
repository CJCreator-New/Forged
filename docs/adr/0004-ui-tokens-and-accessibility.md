# 0004. UI class tokens and accessibility invariants

Status: Accepted. Rule 1 superseded by [0011](0011-design-system.md) (2026-12-27).

## Context

Screens were migrated onto shared UI components with a hard rule: no pixel and no accessible name may change. Several form patterns also exist because the obvious markup breaks screen readers or typing.

## Decision

1. **Verbatim class strings (superseded).** Tokens once reproduced each screen's original class strings exactly, so the migration onto shared components could not move a pixel. ADR 0011 replaces those strings with a designed token system.
2. **Order-preserving join.** Classes are joined with a plain order-preserving `cx`, not clsx or tailwind-merge, so word order in the rendered HTML is predictable and no dependency is needed.
3. **Literal class names.** Always write class names as complete literal strings, never assembled from fragments, so Tailwind's scanner generates every class.
4. **Typed buttons.** `Button` requires an explicit `type`, because an untyped button inside a form defaults to submit.
5. **Group names.** FeatureCard titles are a span referenced by `aria-labelledby`, not a `<legend>`. A legend must be the fieldset's first child, and wrapping it in the flex row would stop it naming the group.
6. **Numeric inputs.**
   - Values are held as strings while typing and parsed on submit, so partial or empty values stay editable.
   - Performance-loop inputs use `min=1 step=1` without `required`. The browser blocks 0, decimals and negatives, and an empty field reaches the page's own validation.
7. **Lossy edit rating.** The 1–5 edit rating maps onto a 3-value stored enum, so a saved 4 reads back as 5 ("as-is"). Tests assert this round-trip.

## Consequences

`src/components/ui/ui.test.ts` tests each component's contract (roles, names, state attributes) with patterns, not whole literal HTML, because React's server renderer emits some `<input>` attributes in its own order.

## Code

`src/components/ui/tokens.ts`, `src/components/ui/Button.tsx`, `src/components/ui/ui.test.ts`, `src/app/settings/settings-flow.tsx`
