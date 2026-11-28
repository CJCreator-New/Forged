# Decisions and assumptions

## Foundation step

- **Docs location.** The spec docs were at the project root. Moved into `docs/` to match `Claude.md`.
- **Git.** Repository initialised with a baseline commit of the docs. Work for this step is on a worktree branch.
- **Writes rule.** "Writes stay inside content/, templates/, config/" is read as applying to what the running app writes. Scaffolding creates `src/`, `package.json`, and similar.
- **Placeholders.** Empty folders from doc 04 section 2 (and the `perf`, `assets`, `features` folders from section 9) hold a `.gitkeep`. `content/assets/` is git-ignored as required, so it gets no placeholder file.
- **No model config yet.** `config/models.json` and `config/channels.json` are not created. Model IDs must be checked before use, not guessed.
- **Feature defaults.** Read from doc 04 section 9. Kept in `src/lib/features/defaults.ts` so the settings page can show default and current values. A test checks they match `config/features.json`.
- **Flags are static.** `flags.ts` imports the JSON at build time, so there is no runtime file access.
- **Path safety.** A path is accepted only if it resolves inside `content/`. Symlinks inside `content/` are not checked yet.
- **Packages.** `gray-matter` and `vitest` were named in the request. `@types/node` moved from `^20` to `^24` so it matches Vitest's requirement and the Node 24 install.
- **Dev server.** `next dev -H 127.0.0.1 -p 3000`.

## M1: daily flow folder (2026-11-25)

- **M1: daily flow folder is content/daily/YYYY-MM-DD/, not weeks/.** Reason: the week flow is M3 and the daily flow must not depend on it.
- Layout: ideas in `content/ideas/YYYY-MM-DD-<slug>.md`; selected posts in `content/daily/YYYY-MM-DD/<platform>.md`; variants in `variants/<platform>-v<n>.md`; pre-humanise copies in `raw/<platform>.md`.

## M2: deck file location (2026-11-25)

- **M2: deck JSON is saved to content/daily/YYYY-MM-DD/decks/<channel>-deck.json, not content/weeks/.** Reason: the week flow is M3. The save helper refuses to overwrite.

## Phase 0: baseline & shared config prep (2026-11-28)

- **Search provider: Tavily + Firecrawl replace Brave Search.** `.env.local.example` replaces `BRAVE_API_KEY` with `TAVILY_API_KEY` and `FIRECRAWL_API_KEY` (`FIRECRAWL_API_KEY` is optional when unconfigured).
- **Dynamic feature flags (`flags.ts` & `switches.ts`).** `src/lib/features/flags.ts` now reads `config/features.json` dynamically on the server per call (`fs.readFileSync`) instead of static JSON import, so `PATCH /api/features` updates take effect immediately without restarting `next dev`.
- **Expanded `PATCH /api/features`.** `src/app/api/features/patch.ts` validates and merges all 11 switches (`trend_mode`, `humanise`, `carousel_render`, `icons`, `theme`, `styling`, `logo` including all 5 sub-fields `enabled`/`corner`/`size`/`opacity`/`all_slides`, `variants` `1 | 2 | 3`, `length` `short | medium | long`, `performance_loop`, and `linter_soft_warnings`).
- **Model config update.** `config/models.json` replaces `openrouter:inclusionai/ling-3.2-flash:free` with `openrouter:nvidia/nemotron-3.5-lightning:free` across `ideas.fallback`, `slides.fallback`, and `variants.primary`.
- **ZIP export dependency & `.gitignore`.** Added `archiver` (`@types/archiver`) for week ZIP streaming, and updated `.gitignore` to ignore generated `content/daily/`, `content/ideas/*.md`, `content/weeks/*` (preserving `content/weeks/keep.txt`), and `content/log.md` while keeping `content/voice.md` and `keep.txt` files tracked.
