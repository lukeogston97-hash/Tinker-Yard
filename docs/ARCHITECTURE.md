# How Tinkeryard is built

> Re-planned on 21 Dec 2026 (see DESIGN.md). Everything below describes the 0.0.2 build in `site/test/game/`,
> and the way it is put together stays. The section "Where this is going" at the end says what changes.

The game runs in the browser with no download and no build step. Three.js draws it, Rapier (WebAssembly) simulates it, and everything else is plain JavaScript modules with JSDoc types that TypeScript checks (`npm run check`).

## The big split: simulation and presentation

```
  config/ (data)
     |
  sim/  Simulation ── PhysicsWorld (Rapier) ── Vehicle, Prop, terrain
     |        events: vehicleAdded, vehicleRemoved, driverChanged, impact
  session/  Session (LocalSession now, OnlineSession in stage 2)
     |
  app/App ── render/ (WorldView, CameraRig, Graphics)
          ── input/ (keyboard, touch)   ── ui/ (menu, panels, HUD)   ── audio/
```

- `sim/` knows nothing about three.js, the DOM or the screen. It steps at a fixed 120 Hz and can save and load itself (`snapshot()` / `restore()`). That is what lets the same code become the yard server in stage 2, and what persistence in stage 3 saves.
- `render/` draws whatever the simulation holds. `WorldView` listens to simulation events, so vehicles that appear (spares, other players) or get tidied away just show up or go.
- `session/` is the only door between the game and the yard. `App` asks the session to join, switch, reset, steer and advance time. Swapping `LocalSession` for an online session changes one line in `App.start`.
- `app/App.js` connects everything and owns the three states: main menu, playing, in-game menu (paused). It holds no game rules of its own.

## One frame

1. `Input` merges keyboard and touch into `{ throttle, steer, brake }`, easing digital keys so they feel analogue.
2. The session takes the controls and advances the simulation in fixed 1/120 s steps (`core/FixedStep.js`), returning how far we are between the last two steps.
3. Views place every buggy and loose prop between their last two physics poses (smooth at any frame rate).
4. `CameraRig` follows the buggy (chase, far or bumper), or holds the menu shot in the shed. Flights between shots bend through the roller door so the camera never passes through the bench.
5. Tyres on dirt, sand and grass kick up dust (`render/Dust.js`), and every knock the simulation reports plays a sound where it happened; your own crashes also jolt the camera (and buzz phones that can).
6. The shadow area follows the action, the sky follows the camera, the motor and tyre sounds follow the speed and surface, and `Graphics` renders (with post effects on Medium and High), lowering the resolution a little if frames get slow.

## Content is data

| What | Physics and rules | Looks |
| --- | --- | --- |
| Vehicles | `config/vehicles.js` (mass, wheels, suspension, motor, steering) | `render/models/` (one builder per `model`) |
| Liveries | `config/vehicles.js` `LIVERIES` | painted from the livery colours |
| Props | `config/props/` (shapes, mass, surface; structures, garden, play, loose) | `render/props/` (one builder per type, same groups) |
| The map | `config/yard.js` (ground, dirt, placements, parked buggies, spawn points, surroundings, menu shot, lighting) | |
| Surfaces | `config/surfaces.js` (grip, knock sound, dust colour) | `render/materials.js`, `audio/AudioEngine.js` |
| Graphics levels | `config/quality.js` | |
| Keys and hints | `config/controls.js` | |
| Game-wide | `config/game.js` (camera order, transition times, feedback address) | |

Add a prop: give it shapes in the right file in `config/props/`, a builder in the matching file in `render/props/`, then place it in `config/yard.js`. A test checks every prop type has a look. Add a buggy colour: one line in `LIVERIES`. Add a vehicle type: an entry in `VEHICLE_TYPES` plus a model builder.

## Physics notes

- Real scale: a 1.9 kg buggy, 56 mm wheels. Rapier's ray-cast vehicle controller handles suspension and tyre grip; grip changes per surface under each wheel.
- Static props are fixed bodies built from simple shapes (boxes, cylinders, capsules, balls, convex hulls). Loose props are dynamic bodies with real masses, from a 58 g tennis ball to an 11 kg wheelie bin.
- Knocks: vehicle and loose prop colliders report contact forces above a few times their own weight. `PhysicsWorld.drainImpacts` turns those into one `impact` event per knock (where, how hard in newton seconds, who, which surfaces), ignoring things that just stay pressed together. Sounds, dust puffs and camera jolts all hang off that one event, and online it will come from the server the same way.
- The lawn is a heightfield generated from `config/yard.js` (seeded noise, dirt features), flattened under slabs.
- Collisions between buggies are ordinary rigid-body contacts, so crashes behave the same whether the other buggy is parked or driven by another player.

## Drawing performance

- Models are built from many small parts because that is easy to edit. `render/batch.js` merges every part that never moves on its own and shares a material into one mesh at load: about 650 meshes become about 180, and the shadow and post passes shrink with them.
- Anything that moves by itself is marked `userData.noBatch` (wheel spinners, dust). Loose props are drawn as instanced meshes, one per prop kind and material (`render/LooseProps.js`), and the grass tufts are one instanced mesh (`render/grass.js`).
- Dust is one point cloud with a fixed budget per quality level.
- If frames get slow, `Graphics` drops the resolution in steps (down to 60%) and raises it again when there's headroom.
- Quality presets (`config/quality.js`) decide pixel ratio, shadows, bloom, ambient occlusion and the menu's depth of field. Auto picks one from the device. Low is one pass with no post effects, for older phones.
- Textures are drawn on canvases at load (`render/textures.js`): no image downloads, and the size follows the quality level.

## Feedback

- The Feedback panel posts to `/api/feedback`, a Cloudflare Pages Function in `functions/api/feedback.js` that hands over to `server/feedback.js`. It checks the message, ignores bots (a hidden field), limits each network to 12 messages a day (stored as a hash, never the address) and saves it in the `tinkeryard` D1 database, table `feedback` (`db/feedback.sql`).
- Each message carries the game version, test or release, touch or desktop, graphics level, screen size and the random player id, so bugs can be matched up.
- `wrangler.toml` binds the database as `DB`. `npm run serve` answers `/api/feedback` locally and prints messages instead of saving them.

## Saved on the device

- Settings: `tinkeryard.settings` (versioned, see `core/Settings.js`).
- Player id: `tinkeryard.player`, a random id made on first visit (no sign-in, no link codes).
- Last version seen in What's new: `tinkeryard.seenVersion`.

## Stage 2: the online yard

- One Cloudflare Durable Object per yard runs `Simulation` with Rapier (the same files as `sim/` and `config/`), so every crash between players is decided in one place and looks the same for everyone.
- Players connect over a WebSocket. They send controls only when they change; the server sends compact snapshots of everything that moved, several times a second.
- `OnlineSession` implements `Session`: the local `Simulation` becomes a mirror that is corrected from snapshots, with your own buggy predicted locally so steering feels instant.
- The Durable Object sleeps when nobody is in the yard (nothing moves then), which keeps it inside Cloudflare's free allowance while testing.

## Stage 3: persistence

- The yard is the base map in `config/yard.js` plus a saved layer of changes: vehicle and prop poses from `snapshot()`, tyre ruts as a small height and dirt grid, and player builds as placements in the same format as `yard.props`.
- Saved in Durable Object storage on a timer and whenever the last player leaves.

## Stage 4: building, admin, more vehicles

- Builds are placements, so the same data path serves the map, saves and the admin tools.
- New vehicle types (diggers, dump trucks) slot into `VEHICLE_TYPES` and `render/models/`.

## Where this is going (from 23 Dec 2026)

What stays: the split between `sim/` (no three.js, fixed step, can save and load itself), `render/`, `session/` and `config/`; content as data; the feedback route; settings; the tests; the online plan in stage 2 (one yard server running the same `sim/`).

What changes, in the order it will be built:

1. Look. Models come from Blender as `.glb` (`art/`), not from builders in `render/models/` and `render/props/`. Each piece names a material role and a look colours the roles (`config/looks.js` in the look test). One fixed camera from above replaces the chase, far and bumper cameras. The look test in `site/look/` proves these before they move in here.
2. The yard. `config/yard.js` becomes the clean blank yard with its areas (pit, race track, rock garden, playground). The track is laid out from a short description of straights and turns (`render/paint.js` in the look test), and the same description gives the simulation its gates.
3. Vehicles. Everyone has their own. The crawler is a second kind of vehicle in `sim/` beside the ray-cast buggy: nine bodies on real joints and coil-over shocks, stepped at 240 Hz (`sim/crawlerRig.js` in the look test). How many of those one yard server can run is the thing to measure before promising a player count.
4. Rules in the simulation: the tidy-up rule (`sim/props.js` in the look test), race gates and the lap clock, vehicle pads in the pit. All of it in `sim/`, so the server decides it.
5. Input: one stick for one thumb on phones, the keyboard on a PC.
6. Stage 3 changes meaning. Nothing in the yard needs saving, because everything tidies itself. What is saved is lap times, and later what players build.

Two things learned in the look test that the yard has to respect:

- One flat physics floor has to stay at 100 m across or less. At 400 m the crawler sank into it and crept sideways while standing still. The 60 by 80 m yard fits in one piece; anything bigger needs the floor in pieces.
- Round loose things need rolling drag, or a knocked tyre rolls across the whole yard and never comes to rest.

## Tests

- `tests/core.test.mjs`: fixed step, settings and migration, maths, terrain, changelog.
- `tests/simulation.test.mjs`: parking, driving, braking, Tab switching, spare buggies (added and tidied away), flips and resets, snapshots, loose props settling quietly, crashes reported as knocks.
- `tests/content.test.mjs`: the map's data is consistent (types exist and have a look, buggies on the apron, nothing parked inside a wall).
- `tests/feedback.test.mjs`: the feedback API saves good messages and turns away empty, cross-site, bot and over-limit ones.
