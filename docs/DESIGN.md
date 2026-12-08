# Tinkeryard design decisions

What Luke has decided. Change these only when he does.

## The game

- Name: Tinkeryard, by RustyBolt Labs. Tagline: RC physics playground.
- A persistent, 24/7 multiplayer world. Crashes between players must feel real, because players spend a lot of time together.
- One map, the Backyard, that Luke and players build on and expand over time.
- RC buggies only to start. More vehicles come later.
- Play puts you in a free buggy. Tab (or the switch button on phones) moves you to the next free one. If every buggy is taken, a spare appears; spares are tidied away once nobody has driven them for a while.
- Everything stays as players left it: parked buggies, moved objects (pallets, bricks, cones), tyre ruts in the dirt, and things players build.
- No sign-in and no link codes. A device gets a random player id.
- PC uses the keyboard, phones use on-screen touch controls. No controller support for now.
- Main menu: Play, Settings, What's new, Feedback.
- Look: clean realistic, leaning towards Trophy RC.
- Hosting: Cloudflare, on the free plan while testing, upgraded when needed.
- Versions start again for the browser build: 0.0.1 is the first (the Unity build reached 0.2.1). Major.Minor.Patch, 1.0.0 is the full game.
- Release flow: every change goes to the test link first. Luke tests it, then it is released to the main link.
- What's new uses the house format: + Added, ~ Improved, - Fixed.

## Branding

- Style: rugged workshop. Wordmark only, no icon.
- Wordmark: TINKERYARD in Big Shoulders Stencil, weight 800.
- Menus and labels: Big Shoulders. Body text: Barlow.
- Colours: workshop orange #FF6A13, bone #EFE7D6, graphite #0D0B09 and #14110E, timber #9B6A3C, steel #8E959C.
- Small tags (version, vehicle name, panel titles) are black label tape, like a Dymo label.
- The main menu sits over the live shed: a buggy on the workbench, the roller door open to the backyard at sunset, soft depth of field. Version tape bottom left, yard status bottom right.

## The Backyard

- House along the south fence with a patio. Colorbond fences on the other sides, hedges along the west and north fences.
- Tinker shed in the south-east corner, roller door facing west across the lawn, concrete apron outside with the four buggies parked on it (orange, blue, green, yellow).
- Dirt patch in the north-west with rollers, a table top and mounds. Lawn in the middle with ramps, a Hills Hoist, a gum tree, cones, bricks and a ball.
- Sunset sits in the north-west for the menu shot through the shed door; daytime sun is high in the north, as it would be in Darwin.
