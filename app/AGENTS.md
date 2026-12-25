# AGENTS.md — Mae Ploy's Chicken Farm (KidFarm Phase 5.0)

Authoritative engineering handbook for AI coding agents working in this repository.

## 1. Architecture Overview
- **Stack:** Vite 6 + Strict TypeScript 5 + Phaser 3.90 + Vitest + ESLint + Cloudflare Pages (`dist/`) + Pages Functions & D1 (`functions/api/[[path]].js`, `cloud/api.js`).
- **Build & Entry:** `index.html` loads `/src/main.ts` (zero legacy `<script>` tags, zero `window.MPG` globals).
- **Unidirectional Layers (strictly enforced by ESLint):**
  ```
  src/core/  ->  src/i18n/  ->  src/assets/ & src/ui/  ->  src/game/  ->  src/main.ts
  ```
  - `src/core/`: Pure deterministic simulation, data, balance, save, prefs, cloud. **ZERO DOM, ZERO Phaser, ZERO `any`.**
  - `src/i18n/`: Bilingual `th.ts` / `en.ts` with compile-time key parity + live `onLangChange()` pub/sub.
  - `src/assets/`: Lazy ESM art pack chunks (`src/assets/packs/*.ts`, ~8.4 MB split from main bundle), procedural fallback painters (`proceduralSprites.js` + `.d.ts`), canvas loader & ranch art.
  - `src/ui/`: DOM `UIManager`, `TitleScreen`, `PanelRenderer` (`panels.ts`) delegating to `ShopPanels` (`shopPanels.ts`), `InfoPanels` (`infoPanels.ts`), `HouseModals` (`houseModals.ts`), `NpcModals` (`npcModals.ts`), plus `ActivityPanels` (`activityPanels.ts`).
  - `src/game/`: `AudioManager`, `PowerManager`, `InputManager`, `WorldScene`, `OverlayScene`, `InteriorRenderer`, `NpcManager`, `SpiritSystem`, `PetSystem`, `HouseArrangeController`, `GameController`, `InteractionHandler`.
  - `src/styles/`: Consolidated CSS (`tokens.css`, `base.css`, `hud.css`, `modals.css`, `mobile.css`, `arrange.css`).

## 2. Hard Invariants (DO NOT BREAK)
1. **Zero Monkey-Patching / Zero `window.MPG`:** Never attach to `window.MPG` or `globalThis.MPG`, never use `alert()`/`confirm()`/`prompt()`. ESLint fails on violations.
2. **Zero DOM / Phaser / `any` in `src/core/`:** All simulation functions must be pure, deterministic, and runnable in Node/Vitest.
3. **Single Source of Truth:**
   - All numeric tuning lives ONLY in `src/core/config/balance.ts`.
   - All NPC schedules, hours, and weekly holidays (1 shop closed per weekday `0=Mon..6=Sun`, carpenter = Tuesday `1`) live ONLY in `src/core/data/npcs.ts`.
   - All item/money/grade mutations must validate inputs via `src/core/sim/validators.ts`.
4. **Compile-Time i18n Parity:** Every key added to `src/i18n/th.ts` MUST be added to `src/i18n/en.ts`. UI components subscribe to `onLangChange()` so switching EN↔TH updates live.
5. **Save & Cloud Compatibility (NON-NEGOTIABLE):**
   - `localStorage` prefix: `'mae-ploy-chicken-v2:'`
   - Prefs key: `'mae-ploy-chicken-v2:prefs'`
   - Envelope: `app: 'mae-ploy-chicken'`, `SAVE_VERSION = 2`
   - Preserve persisted fields: `p3`, `p34`, `ranch`, `p42`, `p43`, `p45`, `p420`, `p50`, `player.pos423`.
   - Keep `cloud/api.js`, `functions/api/[[path]].js`, and `tests/cloud.test.mjs` contract intact.
6. **Clock Pause & Blocking UI:**
   - Game clock advances in `GameController.update(dt)` ONLY when `playing && !sleeping && !ui.isBlocking() && !power.isPausedByFocus(pauseOnBlur)`.
   - `ui.isBlocking()` checks `modalOpen`, `hasDialog()`, `arrangeMode`, `isTitleVisible()`, `isNotifOpen()`, `isHubOpen()`.
   - `ui.dialog()` MUST close any open `#modal` and popovers before showing dialogue.
7. **Escape Priority Chain (`src/game/input/input.ts`):**
   `#hubPop` -> `#notifPop` -> `#toolbar` -> `modal` -> `arrangeMode` -> `dialog` -> open Menu.
8. **Popover Stacking & Layout:**
   `#notifPop` and `#hubPop` MUST remain direct children of `#ui` (never trapped inside `#rightDock`).
9. **Canvas & Sprites:**
   Always pass `{ willReadFrequently: true }` to `canvas.getContext('2d', ...)` to avoid Chromium readback warnings. Keep transparent margins clean on cutout sprites (use `tools/clean_alpha.py`).
10. **Locked Design Decisions:**
    - **Bicycle speed:** Flat `BALANCE.BIKE_SPEED_MULT = 1.85` **ONLY while actively riding outdoors (`ridingBike === true`)**. Dismounting or entering interiors resets to normal walk/sprint (`1.0×` / `1.58×`).
    - **Livestock aging:** Chill design — cows/sheep enter `elder` stage at `LIVESTOCK_ELDER_DAYS` (120 / 105) with reduced yield chance; they NEVER die of old age (only if neglected/sick until `health <= 0`). Dead history pruned to max 20.
    - **Early foraging:** Do NOT alter Day 1–7 foraging spawn rates or sell prices.
    - **Seasonal crop withering:** Out-of-season crops wilt overnight on season change (Harvest Moon By Design).
    - **House TV & Arrange Mode:** Interacting with the house TV opens a 3-channel menu (TV Shopping / Arrange House / Tomorrow's Weather); Arrange House is also reachable from `#hubPop` while inside the house.
    - **Favorite-lock & Granary cap:** `isStarred(s, key)` blocks shipping, gifting, machines (`ranch.ts`), carpenter logs (`shop.ts`), and granary rice (`spirits.ts`); `s.granary` is capped at `BALANCE.GRANARY_MAX` (999).
    - **Save debouncing:** Routine `ctl.save()` debounces by 600ms; use `ctl.saveNow()` for sleep, exit, export, `beforeunload`, `pagehide`, and WebGL context loss.

## 3. Where to Edit X
| Task | File(s) |
|---|---|
| Prices, rates, speeds, caps | `src/core/config/balance.ts` |
| NPC schedules, holidays, gifts | `src/core/data/npcs.ts` |
| Chicken / barn / crop / recipe logic | `src/core/sim/{coop,ranch,farm,cooking}.ts` |
| Day-end rollover pipeline | `src/core/sim/dayCycle.ts` |
| Save format & migration | `src/core/save/save.ts`, `src/core/sim/state.ts` |
| Translations (TH/EN) | `src/i18n/th.ts`, `src/i18n/en.ts` |
| World tilemap, rooms, doors, lamp/bed slots | `src/game/world/map.ts` |
| Shop counter depth slices & incubator glow | `src/game/world/interiors.ts` |
| NPC standing offsets (`WORK_OFF`) & idle poses | `src/game/world/npcSystem.ts` |
| Spirit & pet water/unstuck collision | `src/game/world/{spiritSystem,petSystem}.ts` |
| Core & activity modals | `src/ui/{panels,shopPanels,infoPanels,houseModals,npcModals,activityPanels}.ts` |
| World interaction & object dispatch | `src/game/controller/InteractionHandler.ts` |
| Styles & mobile landscape fixes | `src/styles/*.css` |
| Cutout sprite white-edge cleaning | `tools/clean_alpha.py` |

## 4. Verification Gate (MANDATORY)
The user playtests live; do **NOT** run Playwright or headless browser suites automatically unless explicitly requested.
Before reporting any task complete, run and pass the full fast verification & unit-test gate (`npm run check`, see `.agents/skills/kidfarm-qa/SKILL.md`):
```powershell
npm run check
```
This runs in ~5–10s and verifies everything `patch_deploy.mjs` enforces before Cloudflare Pages deployment:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm run lint` (`eslint src tests/unit tests/ui`)
3. `npm run test` (`vitest run` — pure unit tests, ~3s; keeps tests in sync with intentional balance/schedule changes)
4. `npm run test:cloud` (`node tests/cloud.test.mjs`)
5. `npm run build` (`vite build` -> `dist/`)

On Windows PowerShell 5.1, when chaining separate commands manually, use `;` (never `&&` or `||`).

## 5. Cloudflare Pages Deployment
- Output directory: `dist` (configured in `wrangler.toml`).
- API routes: `functions/api/[[path]].js` backed by `cloud/api.js` and D1 binding `DB`.
- `vite.config.ts` splits `vendor-phaser` and `art-pack*` chunks automatically to keep the entry bundle small.
