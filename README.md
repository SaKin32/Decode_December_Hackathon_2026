# Decodify: Frostbound Castle

Our entry for the **Decode December: Online Preliminary Hackathon**. We built on the Decodify starter (Phaser 3 + TypeScript) and added a winter world: **Frostbound Castle**, with two new levels, ice that breaks under you, icicles that drop when you walk past, checkpoint flags, synth sound, and a sharper, cleaner presentation.

> **Judges:** on Level Select press **`U`** to unlock every level, then **`3`** to jump straight into 2-1.

## Quick start

Requires **Node 22.12+**.

```bash
npm install
npm run dev
```

Open the printed URL, press **Enter** on the title screen, and pick a level. `npm run check` runs the full submission gate.

## What we added

### New levels: World 2, Frostbound Castle

| Level | Idea |
| :--- | :--- |
| **2-1 Frostgate Approach** | Teaches the two ice mechanics one at a time: a crumbling ice bridge over a chasm, then an icicle gallery. Ends with a moving-platform gap tuned to be fair on the first try. |
| **2-2 Icicle Spire** | A climb over a bottomless drop: spring, moving platform, crumbling ice steps, and icicles you bait into falling before you pass. |

Both levels use the new **frost** theme: night sky, stars, snowfall, and snow-capped castle stone instead of grass.

### New mechanics and entities

- **Crumbling ice** (`platform.crumbling`, `src/entities/CrumblingIce.ts`): cracks and wobbles when you land on it, shatters after 0.5 s, reforms after 2.5 s (and waits if you are standing in the spot).
- **Falling icicles** (`hazard.icicle`, `src/entities/FallingIcicle.ts`): rattle when you pass underneath, drop, shatter on whatever they hit (ground, ice, platforms), and regrow. An icicle that falls into a pit breaks and regrows instead of falling forever.
- **Checkpoint flags** (`checkpoint`, `src/entities/Checkpoint.ts`): touch one and the banner rises. After a death you respawn there instead of at the start, with a short blinking spawn shield so a patrolling enemy can't take a life on the first frame.

### Fairness and bug fixes

We play-tested like a player trying to break things, and fixed what we found:

- **No score farming.** Coins and score now roll back on `R`, on *Restart* from the pause menu, and on death (to the level start or your last checkpoint). Collecting the same coins again can never add score twice.
- **No falling off the start of a level.** The left and right edges of every level are walls; only pits kill.
- **The timer keeps running across deaths**, so the time on the result screen is your real time for the level.
- **2-1 final jump** was at the edge of the jump range. The moving platform now sits where a normal running jump reaches it.
- **2-1 spring** was floating one tile above the ground. It now sits on the floor.
- **Level Select** overlapped once there were two worlds. Cards are resized and the layout fits.
- **Toasts** no longer fade out early when a new one replaces an older message.

### Look and feel

- **Sharp at any size.** The game renders at 2× (1920×1080) with the camera zoomed to match (`src/core/hiDpi.ts`), so text and edges stay crisp instead of being stretched by the browser.
- **One clean font everywhere.** HUD, menus, and result screen use the same clean font. Notifications appear in a soft frosted pill instead of a black box.
- **Frost-themed title and menus**, a result screen with clear stat columns and your level time.
- **Synth sound effects** (`src/core/sfx.ts`): jump, coin, stomp, spring, hurt, ice crack/shatter, icicle drop, checkpoint, level complete. Made with the Web Audio API at runtime, no audio files.

## Controls

| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or Left / Right |
| Jump (hold for higher) | `Space`, `W`, `Z`, or Up |
| Drop through one-way platforms | `S` or Down |
| Pause | `Esc` or `P` |
| Restart level | `R` |
| Mute / unmute sound | `M`, or click *Sound on/off* in the HUD |
| Unlock all levels (Level Select) | `U` |
| Quick-play a level (Level Select) | `1`–`9` |
| Tuning panel | `~` (backtick) |
| Erase saved progress | `R` twice on the title screen |

Touch devices get on-screen controls automatically.

## AI features

None. The game makes no network requests and runs fully offline; the optional AI client in `src/ai/client.ts` is left unused.

## Asset and audio credits

Everything is made by us at runtime: sprites, tiles, flags, particles, and backgrounds are drawn with the Canvas 2D API (`src/core/textures.ts`, `src/core/background.ts`), and every sound is synthesized with the Web Audio API (`src/core/sfx.ts`). No third-party assets.

## Project map (what changed)

```text
src/
  core/hiDpi.ts            2x rendering + sharp text
  core/sfx.ts              synth sound effects + mute
  core/textures.ts         + snow stone tiles, crumbling ice, icicle, checkpoint flags
  core/background.ts       + stars and snowfall for the frost theme
  entities/CrumblingIce.ts breakable ice platform
  entities/FallingIcicle.ts telegraphed falling hazard
  entities/Checkpoint.ts   respawn flag
  levels/world2/           2-1.json, 2-2.json
  systems/GameState.ts     snapshots: rollback on retry/death, checkpoint, timer
  scenes/                  GameScene (rules, camera, respawn), HUD, Level Select,
                           Title, Pause, Result: restyled and fixed
tests/unit/
  frostbound.test.ts       world 2 registration, validation, theme, sound
  runState.test.ts         no farming, checkpoint restore, timer rules
```

## Scripts

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Dev server with hot reload |
| `npm run check` | Name check, secret scan, `validate`, `typecheck`, `test`, `build` |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Playwright smoke tests (`npx playwright install chromium` once) |
| `npm run validate` | Validate every level JSON |
| `npm run format` | Run Prettier across the project |

## Deploying (optional)

`vite.config.ts` sets `base: './'`, so `dist/` works on Vercel, Netlify, or GitHub Pages. Never commit `.env.local` or put real provider keys in `VITE_` variables.

## Frostbound Castle Expansion (Hackathon Entry)

**Live Playable Build:** https://decode-december-hackathon-2026.vercel.app  
**Quick Judge Walkthrough:** Open the live link (or `npm run dev`), press `Enter` twice to reach Level Select, and press **`U`** to unlock all 4 stages immediately—including **World 2: Frostbound Castle (`2-1` & `2-2`)**.

### Added Levels (World 2: Frostbound Castle)
- **2-1 "Frostgate Approach"** (`src/levels/world2/2-1.json`, 64×16 tiles): Introduces the `frost` theme (winter night sky, twinkling stars, ambient snowfall), `Frostwatch` NPC dialogue, `platform.crumbling` ice bridges over chasms, `hazard.icicle` ceiling traps with clear flat-floor telegraphing, and a spring + moving-platform finale.
- **2-2 "Icicle Spire"** (`src/levels/world2/2-2.json`, 68×18 tiles): A vertical spire ascent featuring `Frostsmith` NPC lore, an icicle gauntlet, spring-assisted `platform.crumbling` staircases, moving platforms, and combined ice-bridge + icicle timing before the summit goal.

### Original Mechanics (Custom Entities)
- **Crumbling Ice (`src/entities/CrumblingIce.ts`, `"platform.crumbling"`)**:
  - Registered via `registerEntity` in `src/content/index.ts` and collided in `GameScene`.
  - When the player lands on top, it plays an ice-crack synth SFX, wobbles for `520 ms` as a visual telegraph, then shatters into frost particles and disables its physics body (`alpha: 0.16` ghost outline).
  - Safely reforms after `2500 ms`—checking player overlap bounds first so the player can never get stuck inside a respawning block.
- **Falling Icicle (`src/entities/FallingIcicle.ts`, `"hazard.icicle"`)**:
  - Ceiling-mounted hazard using a dedicated `icicles` physics group in `GameScene`.
  - Detects when the player passes underneath (`triggerRangeX: 68 px`, `triggerRangeY: 260 px`), plays a warning sound and rattles for `280 ms`, then drops under gravity and shatters on solid ground before regrowing after `3000 ms`.

### Visual Polish, Synth Audio, and UX Improvements
- **Frostbound Visuals (`src/config/theme.ts`, `src/core/textures.ts`, `src/core/background.ts`)**: Added `THEMES.frost`, procedural Canvas 2D sprites for `crumbling-ice` and `icicle`, twinkling stars on dark skies, and ambient snowfall particles.
- **Procedural Synth Audio (`src/core/sfx.ts`)**: Zero-dependency Web Audio API synthesizer for jump, coin, stomp, hurt, spring, ice crack, ice shatter, icicle drop, and level completion. Press **`M`** or click **`SFX ON/OFF`** in the HUD to toggle mute (persisted in `localStorage` under `decodify.muted.v1`).
- **HUD & Level Select Fixes (`src/scenes/HudScene.ts`, `src/scenes/LevelSelectScene.ts`)**: Added a live speedrun timer (`MM:SS.t`), level ID header, and clickable mute badge to the HUD; fixed `LevelSelectScene.create()` to clear `this.cards` on restart (fixing a starter bug when pressing `U`) and adjusted multi-world spacing so World 1 and World 2 both fit cleanly within `960×540`.

### Verification & Testing
- **`npm run check`**: Passes Decodify identity check, secret scan, `npm run validate` (4/4 levels valid, 0 warnings), `tsc --noEmit` (strict TypeScript), `vitest run` (5 test files, 29/29 unit tests including `tests/unit/frostbound.test.ts`), and `vite build`.
- **`npm run test:e2e`**: 3/3 Playwright Chromium smoke tests pass, verifying `1-1` → `1-2`, `U` unlock shortcut, `2-1` → `2-2`, pause/resume (`P`/`Esc`), mute (`M`), and restart (`R`) with zero console or page errors.
- **Offline Behavior**: 100% self-contained with no external API or AI gateway dependency; boots and plays completely offline.

### Asset & Audio Credits
- All sprites, tiles, particles, and sound effects are procedurally generated at runtime via the Canvas 2D API and Web Audio API (no external third-party assets).

## Note for organizers and judges

The original starter brief is in [docs/Decodify_Problem_Statement.pdf](docs/Decodify_Problem_Statement.pdf) and [docs/CHALLENGES.md](docs/CHALLENGES.md). On Level Select, press **`U`** to unlock every level immediately.
