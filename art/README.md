# Tinkeryard models

Every model in the game is made in Blender, by script, and exported as a small `.glb` file.
Nothing here is published: the game only ever loads the exported files.

```
pip install bpy                         # Blender as a Python module (once)
python3 art/blender/build_models.py     # build every model
python3 art/blender/build_models.py crawler cone   # or just some of them
```

That writes:

- `site/look/models/<name>.glb`: the model the game loads.
- `site/look/models/shapes.json`: simple solid shapes for the physics, for the models that need them.
- `art/blend/<name>.blend`: the same model as a Blender file, to look at or reshape by hand. Not kept in git (the script remakes them, and Blender can also open any `.glb` directly with File, Import, glTF).

## House style (clean low poly)

- Chunky, simple shapes with softened edges. Exaggerate what matters: big wheels, short overhangs.
- Flat colours only. No textures, no painted-on detail.
- Made things (cars, cones, boxes) are smooth with crisp edges. Natural things (rocks, trees) are faceted.
- Sizes are real, in metres. Vehicles are 1:10 RC cars; props are sized to play with them (a cone is 14 cm tall, a box 14 cm).
- Game axes everywhere: +X is the left side, +Y is up, +Z is forwards. `G(x, y, z)` in `lib.py` turns a game point into a Blender one.

## Roles, not colours

A model never has a final colour. Each piece names a material role (`body`, `trim`, `tyre`, `rim`,
`glass`, `metal`, `wood`, `rock`, `leaf`...), and the game gives each role its colour from the
current look (`site/look/js/config/looks.js`). The colours in `lib.py` are only there so a model
looks right when opened in Blender.

- New role? Add it to `ROLE_COLOURS` in `lib.py` and to every look in `looks.js`. A role a look forgot shows up bright pink in the game.
- A copy of a model can swap roles when it is placed (`tint: { red: 'white' }`), which is how one barrier model gives red and white barriers.

## Adding a model

1. Write a function in `build_models.py` that returns one or more Parts, and add it to `MODELS`.
   A Part is one mesh; give a model several Parts only when they move separately (the crawler's chassis, axle, wheel and shock).
2. Put its origin on the ground under its middle (or, for a vehicle part, where the physics body sits).
3. If the physics needs more than a box, cylinder, cone or ball for it, add an entry to `SHAPES` so the script writes its solid pieces into `shapes.json`. The physics never reads a model.
4. Run the script, then `node tools/shot_look.mjs` (with `npm run serve` running) and look at the pictures in `out/look/`.

## What the crawler has to fit

The crawler's physics lives in `site/look/js/sim/crawlerSpec.js` and `crawlerRig.js` (wheel radius 58 mm,
wheelbase 313 mm, track 224 mm, and a set of boxes for the body). The model has to stay inside those,
or what you see and what you hit stop matching. The numbers are repeated at the top of `build_models.py`.
