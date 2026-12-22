# Tinkeryard: notes for Claude

Luke's game (RustyBolt Labs). An online RC world in the browser: open a link and drive, in one clean low-poly yard that everyone shares, 24/7. Re-planned with Luke on 21 Dec 2026 (see `docs/DESIGN.md`); the first design was a realistic backyard, and the game code in `site/test/` is still that 0.0.2 build until the new look is approved. A fresh start from the old Unity version: browser versions start at 0.0.1.

Read `docs/DESIGN.md` (what Luke decided) and `docs/ARCHITECTURE.md` (how the code fits together) before changing anything big.

## Working with Luke

- Quick answers. Bullet lists with a single "- " per line. No em-dashes anywhere (UI text, docs, commits, replies).
- Ask before building anything big or ambiguous; small fixes can just be done.
- After every fix or change, give him the test link: https://tinker-yard.pages.dev/test/ (Pages project `tinker-yard`, publishing the `site/` folder; the separate `tinker-yard` Worker is kept for the yard server).
- He tests on his PC (keyboard) and his phone (touch). Both must work.
- Feedback from players lands in the `tinkeryard` D1 database (table `feedback`); read it with the Cloudflare D1 tools when he asks.
- Commit or push only when he asks (building an agreed change counts).

## Run, check, release

- `npm install` then `npm run serve` and open http://localhost:8080/test/ (add `?debug` to get `window.tinkeryard` in the console).
- `npm run check` type-checks everything (JSDoc + TypeScript, no build step). Must pass.
- `npm test` runs the simulation and core tests in Node. Must pass.
- `npm run vendor` re-copies three.js, Rapier and the fonts into `site/test/game/vendor` after a library version change.
- Every push to main is built and published by the Cloudflare Pages project `tinker-yard` (through the Cloudflare Workers and Pages GitHub app). If the test link stops updating after a push, the project's Deployments list will show whether a build started.
- The website is the `site/` folder (Cloudflare Pages output directory). Test builds live at `site/test/` (`/test/` online). When Luke approves one, `npm run release` copies it to the main link (`site/index.html` and `site/game/`), then commit and push.

## Rules for the code

- No bundler, no build step: plain ES modules with JSDoc types, loaded through the import map in `site/test/index.html`. Keep it that way.
- Game code is in `site/test/game/`. `sim/` and `config/` never import three.js or touch the DOM. The same simulation will run on the yard server in stage 2.
- Content is data. Vehicles in `config/vehicles.js`, props in `config/props/` (physics, one file per group) plus a builder in `render/props/` (looks), the map in `config/yard.js`, surfaces (grip, sound, dust) in `config/surfaces.js`, graphics presets in `config/quality.js`, keys in `config/controls.js`, game-wide settings in `config/game.js`. Adding a buggy colour or a prop should not need engine changes.
- The game talks to the yard only through a `Session` (`session/Session.js`). Today that is `LocalSession`; stage 2 adds an online one. Don't reach around it.
- Server code lives in `server/` (plain JS with JSDoc types, tested in Node); `functions/` only maps routes to it (Cloudflare Pages Functions, one `onRequestPost` style export per file). `wrangler.toml` holds the Pages settings and the D1 binding; table definitions are in `db/`.
- Everything static gets merged by `render/batch.js` at load. Mark anything that moves on its own with `userData.noBatch = true`.
- Every test build bumps `VERSION` in `site/test/game/version.js` and adds an entry at the top of `site/test/game/data/changelog.js` in the house format: `added` (+), `improved` (~), `fixed` (-). A test checks they match.
- Player settings are versioned (`core/Settings.js`): if the stored shape changes, bump `SETTINGS_SCHEMA` and migrate.
- Units are real: metres, kilograms, seconds. Vehicle frame is +X forward, +Y up, +Z right. World is +X east, +Z south.

## Look test (the first step of the re-plan)

- One small drivable scene for Luke to approve the look, the camera and the steering before the world gets built. Not the game, and it will be thrown away once the look is in the game.
- Test link: https://tinker-yard.pages.dev/look/ (give him this one after every change to it).
- The page is `site/look/` (plain ES modules, no build step). It borrows Tinkeryard's vendored three.js and Rapier from `site/test/game/vendor`, and has its own copy of the crawler physics from the AR game in `site/look/js/sim/`.
- What carries over into the game: the models and how they are made (`art/`, read `art/README.md`), the looks (`site/look/js/config/looks.js`), the camera numbers (`render/cameraRig.js`), the tidy-up rule (`sim/props.js`) and whichever steering style Luke picks (`input/drive.js`).
- `npm run check` and `npm test` do not cover `site/look/`. Check it by eye: `npm run serve`, then `node tools/shot_look.mjs` writes screenshots and drive tests into `out/look/` (names after the command pick which ones).
- Update `BUILT` in `site/look/js/main.js` with every push, so the menu shows which build a phone has.

## Models and looks (from the re-plan on)

- Models are made in Blender by script and exported as `.glb` (`art/`). Do not build models in game code any more: Luke found the code-built ones rough.
- A model's pieces name material roles; a look (one entry in `looks.js`) gives every role its colour and sets the light. Changing the look must never need a model change, and the other way round.
- Solid shapes for the physics are data (`PROP_KINDS` in `sim/props.js`, and `models/shapes.json` written by the Blender script). The physics never reads a model.
- Keep any single flat physics floor at 100 m across or less. With one 400 m wide the crawler sank into it and crept sideways at rest. A bigger yard needs the floor in pieces.
- Round loose things need rolling drag (`drag` in `PROP_KINDS`), or a knocked tyre rolls for half a minute and never tidies.

## AR RC (a separate game parked in this repo)

- Luke's phone AR game: drive an RC rock crawler on the real floor through the camera. It is not part of Tinkeryard; it only shares this repo and the Pages site until it has a name and a home of its own.
- Test link: https://tinker-yard.pages.dev/ar/ (give him this one after every change to that game).
- The game is `site/ar/` (public, plain ES modules, no build step). Its tools, tests and notes are in `ar-rc/` (not public). Read `ar-rc/README.md` before changing it.
- `npm run check` and `npm test` at the repo root do not cover it. Run `npm test` inside `ar-rc/`; it must pass before pushing.
- `npm run release` does not touch `site/ar/`.
- Keep the two games apart: nothing in `site/ar/` imports from `site/test/` or `site/game/`, or the other way round.

## Commits

End every commit message with:

```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_017Qz741d91HL2RnGD246LgE
```
