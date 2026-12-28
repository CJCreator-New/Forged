# 0011. Design system: semantic tokens, one component kit, one shell

Status: Accepted (2026-12-27). Supersedes rule 1 of [0004](0004-ui-tokens-and-accessibility.md).

## Context

ADR 0004 froze every screen's original class strings so a refactor could not move a pixel. That kept the refactor safe and left the product with 26 button looks, 15 input looks, six control heights between 32 and 42 px, drafts set in monospace, no shared states for loading, empty or error, and a phone layout whose navigation wrapped into a block of chips above the content. The owner approved a redesign from first principles; "no pixel may change" no longer serves it.

## Decision

1. **Colour is semantic, OKLCH, and defined once.** `src/app/globals.css` declares every colour as a `light-dark()` pair in `@theme static`. Components name a role (`background`, `surface`, `sunken`, `raised`, `border`, `border-strong`, `foreground`, `muted`, `subtle`, `accent`, `accent-text`, `accent-soft`, `accent-line`, `on-accent`, `focus-ring`, and `success`, `warning`, `danger` as text, bg and border). Raw hex, Tailwind palette colours (`text-white`, `bg-emerald-700`) and `dark:` variants are not used. `data-theme` on `<html>` sets `color-scheme`, which flips every pair; with no attribute the system scheme applies.
   - Neutrals share one warm hue (85) so surfaces read as paper, not blue-grey. One accent hue (indigo, 275) carries selection, primary actions and links, and nothing else.
   - Dark mode raises surfaces by lightness (`sunken` < `background` < `surface` < `raised`); shadows there only separate overlays.
   - Text pairs meet WCAG AA (4.5:1); control borders and focus rings meet 3:1.
2. **Scales, not one-off values.**
   - Spacing is Tailwind's 4 px step, used on an 8 px rhythm (4 only inside controls).
   - Type: `overline` 11, `xs` 12, `meta` 13, `sm` 14, `base` 15, `read` 16 (draft text, 1.65 leading, at most 68 characters wide), `lg` 18, `xl` 20, `display` (fluid 28 to 38, page titles only). Geist for interface, Newsreader for page titles, Geist Mono only for paths, ids and counts. Numbers that change use `tabular-nums`.
   - Radius: `xs` 4, `sm` 6, `md` 8, `lg` 10 (controls), `xl` 14 (cards), `2xl` 20 (dialogs). A nested radius is its parent's minus the padding between them.
   - Elevation: `shadow-1` resting cards and raised controls, `shadow-2` popovers and toasts, `shadow-3` dialogs. Flat sections use a hairline `border` instead.
   - Layering: `--z-sticky`, `--z-rail`, `--z-popover`, `--z-scrim`, `--z-dialog`, `--z-toast`, `--z-skip`. No numeric `z-` utilities.
   - Motion: 120 ms for hover and press, 200 ms for enter and exit, one standard easing, `ease-spring` only for the switch thumb. Motion moves `transform` and `opacity`, never layout. `prefers-reduced-motion` removes it.
   - Controls are 40 px tall (`--control`) and 32 px in dense rows (`--control-sm`); both become 44 px on coarse pointers.
3. **One kit.** Screens build from `src/components/ui`: `Button` (primary, secondary, ghost, danger, link; md, sm; `loading`, `icon`), `IconButton`, `Field` with `TextInput`, `TextArea`, `Select`, `Checkbox`, `Switch`, `Segmented`, `RadioCards`, `Tabs`, `Stepper`, `Badge`, `Kbd`, `Card`, `Alert`, `StatusText`, `Toast`, `Dialog`, `Disclosure`, `EmptyState`, `Skeleton`, `Table`, `PageShell`, `PageHeader`, `SectionHeader`, `Icon`.
   - A screen may add layout classes. It does not restyle a kit component or write a control's colours, radius or height by hand; a missing variant is added to the kit.
   - Recipes live in `src/components/ui/tokens.ts`. Rules 2 to 4 of ADR 0004 still hold: order-preserving `cx`, literal class names, explicit button `type`.
   - Icons are Lucide outlines at one stroke (1.75). `scripts/gen-icons.mjs` copies the named subset from `lucide-static` into `src/components/ui/icon-nodes.ts`, so client code never imports the server-side icon index. Icons are decorative (`aria-hidden`); an icon-only control gets its name from `IconButton`'s `label`, which is also its tooltip.
4. **One primary action per view.** A view has at most one `primary` button. Everything else is `secondary`, `ghost` or a link. Destructive actions are `danger` and are undone from a toast where the data allows; a confirmation dialog is for what cannot be undone.
5. **Every async surface has five states.** Loading (a skeleton with the final layout's dimensions), empty (`EmptyState` with the next action), error (`Alert` that says what failed and what to do, with a retry), success (inline status or toast) and overflow (long text wraps or truncates with the full value reachable). Screens list their states in `tests/visual/states/` and every state is a screenshot.
6. **Feedback has a fixed place.** Validation appears under its field through `Field`'s `error`, and is linked with `aria-describedby`. A result that belongs to one card appears in that card. A result of a finished action that needs no reading in place is a toast; toasts are polite live regions, never the only record of an error. Live regions stay mounted and empty (ADR 0003) so announcements fire and nothing shifts.
7. **One shell.** `src/components/nav.tsx` is a sidebar from 1024 px and, below that, a top bar plus a bottom tab bar holding the same six links. On viewports shorter than 480 px (a phone on its side, or 400% zoom) the bars stop being fixed. `Ctrl K` opens the jump menu in `src/components/command-palette.tsx`: screens, "New daily post", the theme, and any typed text as a daily topic. The theme is applied by an inline script in `src/app/layout.tsx` before first paint.
8. **Fallback screens.** `src/app/error.tsx`, `src/app/not-found.tsx` and `src/app/loading.tsx` use the kit, so a crash, a bad address and a slow route look like the product.
9. **Accessibility floor.** Focus is the browser outline in `focus-ring`, 2 px with a 2 px offset, set once in `globals.css`; `outline-none` needs a visible replacement on the same element or its label. Selection is never colour alone: selected items also change weight, gain a border or a check, and get an outline under `forced-colors`. Layout uses logical, wrapping, container-aware rules with no fixed heights on text.
10. **Copy.** Sentence case. Labels start with the verb and name the object ("Copy draft", "Export week"). Errors start with what failed, then the fix. Placeholders are examples, never labels.

### How it is checked

`npm run test:quality` drives every state in `tests/visual/states/` through a browser: layout shift on a slowed CPU and network (0.05 while a page loads, 0.1 including what a user action brings in), a full Tab walk in light, dark and forced colours, reflow at 320 px and at enlarged text, the five states, lead words of headings and controls, one primary action per view, and token contrast. `tests/quality/selftest.spec.ts` plants a defect of each kind and expects the detector to report it. Judgements that need people (five-second tests, first-click tests, a real screen reader) are not automated.

### Deliberate trade-offs

- **Calm over dense.** One channel per tab and 40 px controls show less at once than the old stacked cards. The page is several times shorter and the next action is always in view.
- **Native over custom.** Dialogs are `<dialog>`, disclosures are `<details>`, selects are `<select>`, tooltips are CSS on `data-tip`. They look slightly less bespoke and bring focus trapping, Escape, and mobile pickers for free, with no new dependency.
- **A serif for titles only.** Newsreader gives the studio an editorial voice in one place; using it more widely would cost legibility in dense controls.
- **Six tabs on phones.** Keeping Settings in the tab bar leaves 53 px a tab at 320 px. A "More" menu would hide a destination to save 7 px.
- **Left out on purpose:** avatars (single user), pagination and infinite scroll (lists are grouped by day or week), drag and drop, gestures, haptics, scroll-linked animation, an Open Graph image (the app is local and never shared as a link), and RTL or translated copy (logical properties keep the layout direction-neutral for later).

## Consequences

- `src/components/ui/ui.test.ts` no longer pins class strings. It tests the contract: roles, names, state attributes, wiring between labels and controls, and that kit sources use only tokens.
- All visual baselines were regenerated. A visual diff is again a real signal, and updating a baseline is an explicit `--update-snapshots` run.
- Legacy variant names (`primary-38`, `look="field-tight"` and the rest) were mapped to the new variants during the migration and then removed.
- Turbopack can serve a stale stylesheet after `globals.css` changes; delete `.next` if tokens look wrong in `next dev`.

## Code

`src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/tokens.ts`, `src/components/ui/index.ts`, `src/components/ui/ui.test.ts`, `src/components/ui/icon-nodes.ts`, `scripts/gen-icons.mjs`, `src/components/nav.tsx`, `src/components/command-palette.tsx`, `src/app/error.tsx`, `src/app/not-found.tsx`, `src/app/loading.tsx`, `tests/visual/states/index.ts`, `tests/e2e/nav.spec.ts`, `tests/quality/selftest.spec.ts`
