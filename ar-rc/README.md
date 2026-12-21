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
- The car should hit real objects, not only the floor. The AR should pick up distances, objects and detail.
- The version stays at 0.0.1 until Luke says to change it. Do not bump it yourself.

His phone (Phone check, 21 Dec 2026): Chrome on Android, AR at 30 fps, hit-test, anchors and the DOM overlay all work, and it gives depth (160x90, cpu-optimized, luminance-alpha). Samsung Internet also reports AR. Use Chrome.

What his phone's depth is like (his test recording of 21 Dec 2026, 11:20, replayed here):

- It reads short, and shorter the further away. true distance = read / (a + b * read), with a about 1.07 and b about -0.10 per metre: a reading of 1 m is really 1.03 m, a reading of 2 m is really 2.3 m.
- Left alone, that stands a flat floor up as a ramp of 5 to 7 degrees. The first build corrected with one overall factor, so the far floor still rose 10 to 20 cm and the map filled with false points (6,939 on a clear tiled floor, and the car rode 15 cm up on them).
- With the fitted correction applied to each reading by its own distance, the same six seconds give about 600 points: the cabinet, the far wall, something by his feet and one small thing on the floor. The far wall comes out upright, which the fit never saw, so the model is sound.
- What is left on a clear floor is 2 to 4 cm of wobble that comes and goes in patches (shiny tiles read far in places), a soft ramp about 25 cm deep at the foot of walls, and nothing thinner than about 5 cm at 1.5 m (chair legs).

## Where it is up to

- Stage 1 (done): finds the real floor (Chrome on Android), puts the crawler and a rock garden on it, one-thumb driving, hold to move, setup sliders, practice room for any browser.
- Stage 2 (in progress): real objects. The phone's depth readings (WebXR depth sensing) are folded into a height map of what stands on the floor around the car, and the part near the car is made solid, so it bumps into and climbs real things. Orange dots show what has been picked up, and the car is hidden behind real things that are in front of it. Luke's first try on his phone (21 Dec): "not great, needs to understand depth and scale better". The menu can record a few seconds of the phone's readings to a file he sends back, to tune on his real rooms (`tools/replay.mjs`). His first recording showed why (see above), and the map now fits and removes his phone's distance error, counts close readings for more than far ones, and believes only bigger things from far away. The map is a 6 m window that travels with the car, so there is no edge. Still to do: the ground following steps and slopes and the game re-pinning itself as the player walks (today everything hangs off one anchor and one flat floor, which drifts with distance), true 3D instead of a height map (under and over things), finer detail (try an AI depth model on the camera picture).
- Stage 3: iPhone. Safari has no WebXR, so AR there needs another provider behind the same interface (the open 8th Wall engine does camera tracking in iPhone Safari), with depth estimated by an on-device AI model and scaled against the known floor.

How good can it get: a phone measures distance to within a few centimetres, so shoes, steps, table legs and walls are fair game, pebbles are not. Things lower than the "Smallest real object" setting (4 cm by default) are treated as floor.

Not tested on a real phone from here: camera AR, touch feel and phone speed all need Luke's phone. The emulator below only proves the WebXR calls are made correctly and that the map behaves on a scanned room.

## Running it

```
cd ar-rc
npm install
npm run serve        # http://localhost:8081/ar/   (8080 is Tinkeryard's server)
npm test             # physics and rock tests in Node, must pass before pushing
npm run shots        # screenshots of the practice room and an emulated AR session into out/
node tools/shot_real.mjs   # emulated AR look-around: what the real-object map picks up, into out/
node tools/shot_hide.mjs   # emulated AR with phone-style depth: car behind things, and a test recording
node tools/replay.mjs recording.zip out/replay   # play one of Luke's recordings back through the map
python3 -I tools/study.py recording.zip          # numpy look at a recording: how far off the floor reads, by distance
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
  js/physics/            Rapier world, the crawler rig, rock bodies, terrain.js (real objects made solid). No three.js, no DOM: runs in Node
  js/vehicles/           crawlerSpec.js (all the car's numbers), crawlerModel.js and parts.js (its looks)
  js/world/              rock garden generator and rock meshes, heightmap.js (the map of real objects), realDots.js (the orange dots)
  js/ar/                 webxr.js (real AR, hands depth to everything that uses it), depthReader.js (reads the depth picture), occlusion.js (car behind real things), recorder.js (test recordings), sim.js (practice room), pick.js, markers.js
  js/ui/                 hud.js (menu, messages), joystick.js, hold.js (tap and press-and-hold)
  js/util/               vec.js (small vector maths shared by physics and tests), zip.js (the recording file)
  vendor/                three.js, Rapier, fonts (copied by npm run vendor)
ar-rc/
  tests/                 node --test files, using the same physics code the browser runs (fakeDepth.mjs is a pretend depth camera)
  tools/                 local server, vendoring, headless Chrome screenshots, AR emulator
```

## Rules for the code

- Units are real: metres, kilograms, seconds, newtons. The car is modelled at its true 1:10 size.
- Car axes: +Z forward, +X the car's left, +Y up. Stick right is `steer = +1`.
- Game space: the floor is y = 0 inside `stage.worldRoot`. AR only ever moves `worldRoot`; physics never knows where the real room is.
- `js/physics/`, `js/world/rockgen.js`, `js/world/heightmap.js`, `js/vehicles/crawlerSpec.js` and `js/util/` must not import three.js or touch the DOM, so they stay testable in Node.
- A car is data plus two builders: a spec and tune (`crawlerSpec.js`), a physics rig, and a model. A new car gets its own files; do not bend the crawler's.
- `sim.js` and `webxr.js` give `main.js` the same small interface (`floorPoint`, `awayYaw`, `update`, `end`). A new way of seeing the world (iPhone) is a third file with that interface.
- Anything worth tuning by feel goes in `CRAWLER_TUNE`, and in the Setup sliders if Luke should be able to try it on the phone.
- The window's own `requestAnimationFrame` stops during an AR session. Drive everything from the render loop in `main.js`.
- WebXR anchors can only be requested from inside an AR frame (see `requestAnchor` in `webxr.js`).
- Rapier: forces added with `addForceAtPoint` also add torque, so clear both (`resetForces` and `resetTorques`) each step.
- `VERSION` in `js/main.js` is Luke's to set (0.0.1 until he says). Update `BUILT` beside it (date and time in Darwin) with every push, so the Phone check shows which build a phone has.
- Real objects: `heightmap.js` only learns (it knows nothing about physics or drawing), `terrain.js` only makes the map solid near the car, `realDots.js` only draws it. A new source of depth (the iPhone AI model) just calls `addDepthFrame` the same way `webxr.js` does.
- The phone's distance error is fitted and removed in one place: `fit` and `correct` in `heightmap.js`. Everything that uses distances takes it from there (the map itself, and `occlusion.js` through `webxr.js`). Do not go back to one overall factor: the error grows with distance, and a single factor leaves the floor standing up as a ramp.
- The fit only ever uses readings that could be floor: flat, and no higher than a phone could plausibly misplace the floor. A bed or a table top filling the view must never become "the floor" (there is a test).
- Far readings count for less and can only show bigger things (`sees`, `reach`, `w` in `heightmap.js`); a close look confirms or clears quickly. Tests with small things have to look from close, as a player would.
- Keep Luke's recordings out of the repo (they are his rooms). Tune against them locally with `tools/replay.mjs`, which moves the map's window with the car exactly as the game does.
- All depth goes through `depthReader.js`. It reads the raw buffer only after proving, on the phone itself, that this matches the browser's own `getDepthInMeters`. Do not read the buffer anywhere else, and do not sample it in a shader with your own idea of which way round it is: the occlusion texture is filled in view order through the reader for exactly that reason.
- Test recordings hold depth readings and camera positions only, no camera pictures, and nothing leaves the phone unless Luke saves the file and sends it.
- The real-object map only lowers a thing when a sight line has passed through where it was. Do not "simplify" that to an average of what is seen: a wall whose top is out of shot would shrink.
- Never let the map raise the ground under the car's own footprint (see `terrain.js`). That is what stops the car being thrown in the air.
- The map's points sit on a fixed lattice (point (ci, cj) is at x = ci * cell, z = cj * cell) and its window slides over that lattice with the car. Anything that remembers map data between frames must key it by lattice position, never by index into the window.
- Nothing from Luke's own photos goes in `site/` (it is public).

## Moving it out later

It has no ties to Tinkeryard's code. To give it its own repo and site: copy `site/ar/` to the new repo's `site/`, copy this folder to its root, and fix the `site/ar` paths in `tools/vendor.mjs`, `tools/serve.mjs`, `tools/shot_*.mjs` and the test imports.
