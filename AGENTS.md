# 50 Hz: notes for working on this repository

Keep this file up to date. When a change alters the structure, the commands,
the conventions or the rules of the game described here, update this file in
the same change. The same goes for `README.md`.

## What this is

A single-page browser game: the player runs the electricity grid of a town.
Published from `main` to GitHub Pages at
<https://taskinen.github.io/electricitygame/> by
`.github/workflows/deploy.yml`.

Vite, TypeScript (strict), Vitest and Biome. Development dependencies only:
nothing is loaded at run time except the built files, and the game makes no
network calls while it is played (system fonts, no CDN, no analytics).

## Commands

| Command           | What it does                                           |
| ----------------- | ------------------------------------------------------ |
| `npm run dev`     | development server at `/electricitygame/`              |
| `npm run check`   | Biome (lint and format check) and `tsc --noEmit`       |
| `npm run format`  | Biome with fixes applied                               |
| `npm test`        | all unit tests                                         |
| `npm run build`   | type check and production build in `dist/`             |
| `npm run preview` | serve `dist/`, with the service worker                 |
| `npm run tune`    | autopilot results per level, for balancing (see below) |

Run `npm run check`, `npm test` and `npm run build` before committing. The
workflow runs the same three.

## Structure

```
index.html              shell; inline script applies a saved theme before paint
src/main.ts             boot: language, theme, sound, screens, service worker
src/sim/                the simulation: no DOM, no Math.random, no Date.now
  engine.ts             Game: step() advances one game minute, command() takes input
  clock.ts weather.ts   time, sun at 62 degrees north, seeded weather and forecast
  demand.ts             consumer groups and their daily rhythms
  plants.ts storage.ts  plant kinds and their state machines, battery
  grid.ts               frequency model, bands, load-shedding order
  events.ts market.ts   surprise events, prices
  scoring.ts            points, goals, stars
  bot.ts                autopilot used by the tests and by `npm run tune`
src/levels/             one data file per level, endless.ts, index.ts
src/ui/                 screens and widgets, built with the helpers in dom.ts
  screens/              title, levels, settings, help, game
  scene/                the SVG town: sky, town (consumers), plants, palette
  controls.ts           plant and load cards
  charts.ts             canvas charts (forecast strip, report)
src/i18n/               en.ts (source of truth), fi.ts, index.ts (t, tr, formatting)
src/state/              save.ts (localStorage), settings.ts, progress.ts, offline.ts
src/audio/sound.ts      Web Audio, no audio files
src/styles/             tokens.css (light and dark colours), app.css, scene.css
public/                 icon.svg and the PNG icons rendered from it
tests/                  Vitest; helpers.ts has a small test level
```

## Rules of the simulation

- `src/sim/` must stay free of browser APIs so that it runs in the tests. All
  randomness comes from `rng.ts` with the level's seed: a level plays the same
  way on every device and in every test run.
- One step is one game minute. The interface calls `step()` from
  `requestAnimationFrame`; one game day takes about 150 seconds at 1x.
- Frequency: a 3 % imbalance moves the target frequency by 0.1 Hz
  (`RESERVE_SHARE`, `HZ_PER_UNIT`). 49.9 to 50.1 Hz is the normal band. Below
  49.5 Hz feeders are disconnected, above 50.5 Hz plants trip, and outside
  48 to 51.5 Hz for eight minutes the grid goes dark.
- A shortage within the reserve only lowers the frequency. Anything beyond it
  is `shortfall`: energy that connected customers do not get. It counts as
  undelivered, so nobody is served more than is produced.
- A plant with a switch that trips on high frequency stays off until the
  player starts it again. A plant that failed in an event comes back by itself.
- The first goal of a level is always a `delivered` goal and is the pass
  condition; the other two goals only earn stars when it is met.

## Balancing levels

`tests/balance.test.ts` plays every level with the autopilot and requires:
three stars with careful play, at least one star for a slower player and in
other weather (other seeds), and no stars for a player who does nothing.

After changing a level, a plant parameter or the frequency model, run
`npm run tune`. It prints, per level, the results of the autopilot, of a slow
autopilot and of an idle player. Profit and CO2 goals are set at roughly 85 %
of what the autopilot reaches. `VITE_TRACE=l06 npm run tune` adds an hourly
trace of one level. `tests/tune.test.ts` is that report; it is skipped in a
normal test run.

## Texts and languages

- All visible text is in `src/i18n/en.ts` and `src/i18n/fi.ts`. `fi.ts` is
  typed against the keys of `en.ts`, so a missing translation fails the type
  check; `tests/i18n.test.ts` also checks placeholders and the keys that are
  built at run time (`level.<id>.name`, `tip.<id>.title`, `news.<type>.start`).
- Finnish is chosen when the browser's first language is `fi` or `fi-*`,
  otherwise English. The setting can override it.
- Finnish sentences avoid inflecting plant names: use `{Plant}` at the start of
  a sentence and `{plant}` inside one, in the nominative.
- Numbers, money and times go through the helpers in `src/i18n/index.ts`
  (24-hour clock).
- No emoji anywhere. Icons are the inline SVG line icons in `src/ui/icons.ts`.
- Code, comments and documentation are in English. Do not put a person's name
  in the page, the manifest or `package.json`.

## Interface conventions

- Theme: colours are CSS custom properties in `tokens.css`. The device setting
  is followed unless `data-theme` is set on `<html>`. Canvas charts read the
  properties and redraw on the `themechange` event.
- The colours of the energy sources (`--src-*`) are a validated set: neighbours
  in `SOURCE_ORDER` (`src/ui/balance.ts`) are distinguishable with colour
  vision deficiencies, in both themes. Keep the order, and check a changed
  colour against its neighbours before using it. Coal and import are neutral
  greys on purpose; import is hatched.
- State is never shown by colour alone: bands have labels, disconnected
  buildings carry a mark, the charts have legends and a table.
- The scene is decoration and feedback. Its colours follow game time and
  season (`scene/palette.ts`), not the theme. It must stay readable at 360 px
  width and respect `prefers-reduced-motion` (`scene.css` has static fallbacks).
- Controls are native buttons and range inputs, at least 44 px tall. Keyboard:
  space pauses, 1 to 3 set the speed, Escape opens the menu.
- A new version of the game is only offered on the title screen
  (`state/offline.ts`), never during a level.

## Development helpers

- `?all` in the address opens every level and the endless mode.
- In the development server the running game is `window.hz50` (a `Game`);
  `hz50.step()` advances it from the console.
- The PNG icons in `public/` are renderings of `public/icon.svg` at 180, 192
  and 512 px; the maskable one has the drawing at 78 % on a full square.
  Render them again if the SVG changes.

## Publishing

A push to `main` runs the workflow: `npm ci`, check, test, build, then the
Pages deployment. Actions are pinned to the commit of a release tag; when
updating one, look up the tag's commit and keep the version in the comment.
The site is served under `/electricitygame/`, which is `base` in
`vite.config.ts`: change both together if the repository is renamed.
