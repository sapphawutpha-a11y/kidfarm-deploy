# แม่พลอยเลี้ยงไก่ · Mae Ploy's Chicken Farm (Phase 5.0)

Cozy pastel storybook Thai farming RPG built with **Vite + Strict TypeScript + Phaser 3 + Cloudflare Pages & D1**.

## Quick Start
```powershell
npm run dev          # Start Vite dev server
npm run check        # Full gate: typecheck + lint + unit/UI tests + cloud tests + build
npm run preview      # Preview production dist/ bundle
```

## Individual Commands
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — `eslint src tests/unit tests/ui`
- `npm run test` — `vitest run` (core simulation, QA regression, i18n parity, UI tests)
- `npm run test:cloud` — `node tests/cloud.test.mjs` (Cloudflare Pages D1 API contract)
- `npm run build` — `tsc --noEmit && vite build` (outputs to `dist/`)

## Architecture & Agent Guidelines
Read [AGENTS.md](./AGENTS.md) before modifying code.
- `src/core/` — Pure deterministic game simulation, single-source balance, save/cloud layer (zero DOM/Phaser)
- `src/i18n/` — Bilingual Thai/English dictionaries with compile-time key parity
- `src/assets/` — Lazy ESM art packs, procedural fallback sprites, and asset loader
- `src/ui/` — DOM HUD, Title screen, core panels, and interactive activity modals
- `src/game/` — Phaser 3 scenes, audio, power manager, input, NPCs, spirits, pets, and controller
- `src/styles/` — Consolidated responsive CSS
- `public/assets/` — Static images, portraits, and fonts

## Cloudflare Pages Deployment
Configured in `wrangler.toml` with `pages_build_output_dir = "dist"`. Backend API routes live in `functions/api/[[path]].js` and `cloud/api.js`.
