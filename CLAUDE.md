# Tinkeryard: notes for Claude

Luke's game (RustyBolt Labs). A persistent, 24/7 multiplayer RC sandbox in the browser: one backyard map that everyone shares, builds on and expands. Rebuilt from the Unity version (0.2.1 on itch.io) starting at 0.3.0.

Read `docs/DESIGN.md` (what Luke decided) and `docs/ARCHITECTURE.md` (how the code fits together) before changing anything big.

## Working with Luke

- Quick answers. Bullet lists with a single "- " per line. No em-dashes anywhere (UI text, docs, commits, replies).
- Ask before building anything big or ambiguous; small fixes can just be done.
- After every fix or change, give him the test link: https://tinker-yard.pages.dev/test/ (confirm the Pages URL with him if it ever changes).
- He tests on his PC (keyboard) and his phone (touch). Both must work.
- Commit or push only when he asks (building an agreed change counts).

## Run, check, release

- `npm install` then `npm run serve` and open http://localhost:8080/test/ (add `?debug` to get `window.tinkeryard` in the console).
- `npm run check` type-checks everything (JSDoc + TypeScript, no build step). Must pass.
- `npm test` runs the simulation and core tests in Node. Must pass.
- `npm run vendor` re-copies three.js, Rapier and the fonts into `test/game/vendor` after a library version change.
- Test builds live at `/test/`. When Luke approves one, `npm run release` copies it to the main link (`/` and `/game/`), then commit and push.

## Rules for the code

- No bundler, no build step: plain ES modules with JSDoc types, loaded through the import map in `test/index.html`. Keep it that way.
- `sim/` and `config/` never import three.js or touch the DOM. The same simulation will run on the yard server in stage 2.
- Content is data. Vehicles in `config/vehicles.js`, props in `config/props.js` (physics) plus a builder in `render/props.js` (looks), the map in `config/yard.js`, graphics presets in `config/quality.js`, keys in `config/controls.js`, game-wide settings in `config/game.js`. Adding a buggy colour or a prop should not need engine changes.
- The game talks to the yard only through a `Session` (`session/Session.js`). Today that is `LocalSession`; stage 2 adds an online one. Don't reach around it.
- Everything static gets merged by `render/batch.js` at load. Mark anything that moves on its own with `userData.noBatch = true`.
- Every test build bumps `VERSION` in `test/game/version.js` and adds an entry at the top of `test/game/data/changelog.js` in the house format: `added` (+), `improved` (~), `fixed` (-). A test checks they match.
- Player settings are versioned (`core/Settings.js`): if the stored shape changes, bump `SETTINGS_SCHEMA` and migrate.
- Units are real: metres, kilograms, seconds. Vehicle frame is +X forward, +Y up, +Z right. World is +X east, +Z south.

## Commits

End every commit message with:

```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_017Qz741d91HL2RnGD246LgE
```
