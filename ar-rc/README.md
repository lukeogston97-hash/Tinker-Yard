# AR RC (working label, no name yet)

Luke's phone game: drive a 1:10 scale RC rock crawler around your real floor through the phone camera. Web based, no download.

- Test link: https://tinker-yard.pages.dev/ar/
- It is a separate game from Tinkeryard. It only shares this repo and its Cloudflare Pages site until it has a name and a home of its own.
- The game itself is `../site/ar/` (public). This folder holds its dev tools, tests and notes (not public).

## What Luke has decided

- One-handed play with the phone upright. One joystick. Landscape should still work.
- Menu is a small hamburger button, top left. Simple controls that stay out of the way.
- Press and hold on the screen puts the car somewhere else.
- Start with the rock crawler only. More cars later, and they should drive differently.
- No names on the cars. No croc styling on the monster truck (eyes, teeth) when it comes.
- Web based. Android first (his phone), iPhone to follow.
- The car should end up hitting real objects, not only the floor.

## Where it is up to

- 0.1 (now): finds the real floor (Chrome on Android), puts the crawler and a rock garden on it, one-thumb driving, hold to move, setup sliders, practice room for any browser.
- 0.2 (next): real objects. Use the phone's depth data (WebXR depth sensing) to build a height map of what is around the car, so it bumps into and climbs real things and hides behind them. The menu's Phone check already reports whether a phone gives depth.
- 0.3: iPhone. Safari has no WebXR, so AR there needs another provider behind the same interface (the open 8th Wall engine does camera tracking in iPhone Safari), with depth estimated by an on-device AI model.

Not tested on a real phone from here: camera AR, touch feel and phone speed all need Luke's phone. The emulator below only proves the WebXR calls are made correctly.

## Running it

```
cd ar-rc
npm install
npm run serve        # http://localhost:8081/ar/   (8080 is Tinkeryard's server)
npm test             # physics and rock tests in Node, must pass before pushing
npm run shots        # screenshots of the practice room and an emulated AR session into out/
npm run vendor       # re-copy three.js, Rapier and the fonts into site/ar/vendor after a version change
```

- No build step: plain ES modules, three.js through the import map in `site/ar/index.html`.
- Keys for desktop testing: WASD or arrows. Add `?start=practice` to skip the start screen, `?seed=3` for a fixed rock layout.
- `npm run shots` needs Chrome (`CHROME=/path/to/chrome` if it is not `/usr/bin/google-chrome`). It fakes an AR phone with Meta's IWER emulator and one of its scanned rooms.
- Every push to main publishes `site/` through the `tinker-yard` Cloudflare Pages project, the same as Tinkeryard.

## Layout

```
site/ar/                 the game, exactly as served
  index.html             page, controls markup, import map
  css/hud.css            start screen and in-game controls
  js/main.js             boot and the flow: start, practice, scan, drive
  js/game.js             the game world: steps physics, keeps the models in step with it
  js/stage.js            three.js renderer, lights, shadow floor
  js/physics/            Rapier world, the crawler rig, rock bodies (no three.js, no DOM: runs in Node)
  js/vehicles/           crawlerSpec.js (all the car's numbers), crawlerModel.js and parts.js (its looks)
  js/world/              rock garden generator and rock meshes
  js/ar/                 webxr.js (real AR), sim.js (practice room), pick.js, markers.js
  js/ui/                 hud.js (menu, messages), joystick.js, hold.js (tap and press-and-hold)
  js/util/vec.js         small vector maths shared by physics and tests
  vendor/                three.js, Rapier, fonts (copied by npm run vendor)
ar-rc/
  tests/                 node --test files, using the same physics code the browser runs
  tools/                 local server, vendoring, headless Chrome screenshots, AR emulator
```

## Rules for the code

- Units are real: metres, kilograms, seconds, newtons. The car is modelled at its true 1:10 size.
- Car axes: +Z forward, +X the car's left, +Y up. Stick right is `steer = +1`.
- Game space: the floor is y = 0 inside `stage.worldRoot`. AR only ever moves `worldRoot`; physics never knows where the real room is.
- `js/physics/`, `js/world/rockgen.js`, `js/vehicles/crawlerSpec.js` and `js/util/` must not import three.js or touch the DOM, so they stay testable in Node.
- A car is data plus two builders: a spec and tune (`crawlerSpec.js`), a physics rig, and a model. A new car gets its own files; do not bend the crawler's.
- `sim.js` and `webxr.js` give `main.js` the same small interface (`floorPoint`, `awayYaw`, `update`, `end`). A new way of seeing the world (iPhone) is a third file with that interface.
- Anything worth tuning by feel goes in `CRAWLER_TUNE`, and in the Setup sliders if Luke should be able to try it on the phone.
- The window's own `requestAnimationFrame` stops during an AR session. Drive everything from the render loop in `main.js`.
- WebXR anchors can only be requested from inside an AR frame (see `requestAnchor` in `webxr.js`).
- Rapier: forces added with `addForceAtPoint` also add torque, so clear both (`resetForces` and `resetTorques`) each step.
- Bump `VERSION` in `js/main.js` with every test build Luke gets.
- Nothing from Luke's own photos goes in `site/` (it is public).

## Moving it out later

It has no ties to Tinkeryard's code. To give it its own repo and site: copy `site/ar/` to the new repo's `site/`, copy this folder to its root, and fix the `site/ar` paths in `tools/vendor.mjs`, `tools/serve.mjs`, `tools/shot_*.mjs` and the test imports.
