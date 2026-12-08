# How Tinkeryard is built

The game runs in the browser with no download and no build step. Three.js draws it, Rapier (WebAssembly) simulates it, and everything else is plain JavaScript modules with JSDoc types that TypeScript checks (`npm run check`).

## The big split: simulation and presentation

```
  config/ (data)
     |
  sim/  Simulation ── PhysicsWorld (Rapier) ── Vehicle, Prop, terrain
     |        events: vehicleAdded, vehicleRemoved, driverChanged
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
5. The shadow area follows the action, the sky follows the camera, the motor sound follows the speed, and `Graphics` renders (with post effects on Medium and High).

## Content is data

| What | Physics and rules | Looks |
| --- | --- | --- |
| Vehicles | `config/vehicles.js` (mass, wheels, suspension, motor, steering) | `render/models/` (one builder per `model`) |
| Liveries | `config/vehicles.js` `LIVERIES` | painted from the livery colours |
| Props | `config/props.js` (shapes, mass, surface) | `render/props.js` (one builder per type) |
| The map | `config/yard.js` (ground, dirt, placements, parked buggies, spawn points, surroundings, menu shot, lighting) | |
| Ground grip | `config/surfaces.js` | `render/materials.js` |
| Graphics levels | `config/quality.js` | |
| Keys and hints | `config/controls.js` | |
| Game-wide | `config/game.js` (camera order, transition times, feedback link) | |

Add a prop: give it shapes in `config/props.js`, a builder in `render/props.js`, then place it in `config/yard.js`. Add a buggy colour: one line in `LIVERIES`. Add a vehicle type: an entry in `VEHICLE_TYPES` plus a model builder.

## Physics notes

- Real scale: a 1.9 kg buggy, 56 mm wheels. Rapier's ray-cast vehicle controller handles suspension and tyre grip; grip changes per surface under each wheel.
- Static props are fixed bodies built from simple shapes. Loose props (cones, bricks, the ball) are dynamic bodies.
- The lawn is a heightfield generated from `config/yard.js` (seeded noise, dirt features), flattened under slabs.
- Collisions between buggies are ordinary rigid-body contacts, so crashes behave the same whether the other buggy is parked or driven by another player.

## Drawing performance

- Models are built from many small parts because that is easy to edit. `render/batch.js` merges every part that never moves on its own and shares a material into one mesh at load: about 650 meshes become about 180, and the shadow and post passes shrink with them.
- Anything that moves by itself is marked `userData.noBatch` (loose props, wheel spinners).
- Quality presets (`config/quality.js`) decide pixel ratio, shadows, bloom, ambient occlusion and the menu's depth of field. Auto picks one from the device. Low is one pass with no post effects, for older phones.
- Textures are drawn on canvases at load (`render/textures.js`): no image downloads, and the size follows the quality level.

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

## Tests

- `tests/core.test.mjs`: fixed step, settings and migration, maths, terrain, changelog.
- `tests/simulation.test.mjs`: parking, driving, braking, Tab switching, spare buggies (added and tidied away), flips and resets, snapshots.
- `tests/content.test.mjs`: the map's data is consistent (types exist, buggies on the apron, nothing parked inside a wall).
