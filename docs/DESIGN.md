# Tinkeryard design decisions

What Luke has decided. Change these only when he does.

## The game

Re-planned with Luke on 21 Dec 2026, building from 23 Dec. Lines marked "was" replace an earlier decision.

- Name: Tinkeryard, by RustyBolt Labs. Tagline: RC physics playground.
- An online RC world in the browser. Open the link and drive: no download, no sign-in. One world that everyone shares, 24/7, with people joining from anywhere. The feel Luke is after is Bruno Simon's drive-around portfolio site, but with real multiplayer.
- Look: clean low poly. Models are made in Blender, flat colours, one palette. (Was: clean realistic, leaning towards Trophy RC.)
- World: a clean blank yard with themed areas, 60 by 80 m to start and built to grow outward. (Was: the Backyard, with a house, shed and lawn.)
- Camera: from above at a fixed angle. It moves in close at crawling speed and pulls back as you go faster, so one camera works for every vehicle. (Was: chase, far and bumper cameras.)
- Joining: straight into the pit, driving within seconds. Settings, What's new and Feedback sit behind a small menu button. (Was: main menu first.)
- Vehicles: everyone has their own. You pick by driving onto a display pad in the pit and can swap any time. First the rock crawler and a fast buggy, then a monster truck, then a drift car. (Was: shared buggies, Tab to hop into a free one.)
- Everything players knock over or move tidies itself: each set piece pops back about 30 seconds after it was knocked, once nobody is touching it. What lasts is lap times now and player builds later. (Was: everything stays as players left it.)
- Crashes between players are real, because players spend a lot of time together. Inside the pit cars pass through each other, so nobody gets shoved about while choosing.
- Fast vehicles are tuned to what is drivable from above (roughly 20 km/h), not to real RC speeds.
- No sign-in and no link codes. A device gets a random player id.
- PC uses the keyboard. Phones use one on-screen stick that works with one thumb, upright. No controller support for now.
- Feedback is written in the game and sent straight to Luke (saved on Cloudflare); there are no outside pages.
- Hosting: Cloudflare, on the free plan while testing, upgraded when needed.
- Versions start again for the browser build: 0.0.1 is the first (the Unity build reached 0.2.1). Major.Minor.Patch, 1.0.0 is the full game.
- Release flow: every change goes to the test link first. Luke tests it, then it is released to the main link.
- What's new uses the house format: + Added, ~ Improved, - Fixed.

## The yard

60 by 80 m. End to end is about 15 seconds in the buggy and about 80 seconds in the crawler, so the pit sits in the middle and every area is a short drive from it. One world holds a set number of players at once (aim for 20 to 30 and measure it); more than that needs a second copy of the world.

- Pit (middle, 12 by 10 m). Where you land. Four display pads, one per vehicle: drive onto a pad and you become that vehicle. A paint arch beside them changes your colour. Big arrows painted on the ground point to each area. A sign shows how many players are in the yard, and one opens What's new and Feedback.
- Race track (top, 52 by 26 m). See "The race" below.
- Rock garden (20 by 20 m). Three marked lines like ski runs: easy (pebbles, low logs), medium (slab steps, ledges, a boulder pile) and hard (a steep climb, side slopes, big step-ups). Each line has a start flag and a finish flag, with a time. A hill in the middle with a flag on top. No tunnels or roofs, because the camera is above: open canyons instead. Most rocks are fixed; a few dozen loose ones roll, then tidy themselves.
- Playground (26 by 20 m). A jump line (three ramps, small to big, with distance marks on the ground), skate bits (two quarter pipes facing each other, a funbox), a bowling lane with pins and a score sign, car football (a big ball and two goals with a score sign), a wall of boxes to smash through and a domino run, tyre pyramids, a cone slalom, and a row of junk for the monster truck to drive over. Luke wants all four toys (jump line, bowling, football, smash wall and dominoes) in the first version.
- Later areas go in the spaces beside the pit. A drift pad comes first, for the drift car.

## The race

- No menu. Cross the start line the right way and the clock starts; cross it again for your lap time. Every lap after the first is a flying lap.
- About 170 m a lap and 4 m wide (three cars side by side), one direction only, with arrows painted on the track. A long start straight, a tight S-bend, a jump and banked turns. A lap takes 35 to 40 seconds in the buggy.
- You must follow the track: about 12 hidden gates, in order. Miss one and the clock keeps running until you go back through it. Slow ground outside the track edges, cones on the corners.
- Flip or get stuck: a reset button puts you back at the last gate, clock still running.
- On screen: a lap timer, and green or red against your own best at three points round the lap.
- Cars on the track crash for real, but a car that sits still on the track turns see-through after a few seconds, so nobody can block.
- A public 3D leaderboard stands beside the start line, angled to the camera: top 10 for the vehicle you are in, your own best and rank underneath, this week and all time. One board per vehicle type. The server keeps the clock, so nobody can fake a time. A country flag by each name would suit the round-the-world idea.

## Build order

1. Look test: one small drivable scene for Luke to approve the look, the camera and the steering (`site/look/`).
2. The track and the knock-about things, playable on your own, on the test link.
3. Online: everyone in one world, with the public leaderboard.
4. More areas and vehicles, then building.

## Still open

- Steering with the camera above: turn the car left and right like a real RC, or push the stick the way you want to go. The look test has both so Luke can choose by feel.
- Names on the public board. Suggested: a three-letter tag, arcade style, so there is almost nothing to moderate.
- How many players one world holds. Measure it, do not guess.

## Branding

- Style: rugged workshop. Wordmark only; the browser tab and home screen icon use the stencil T from it.
- Wordmark: TINKERYARD in Big Shoulders Stencil, weight 800.
- Menus and labels: Big Shoulders. Body text: Barlow.
- Colours: workshop orange #FF6A13, bone #EFE7D6, graphite #0D0B09 and #14110E, timber #9B6A3C, steel #8E959C.
- Small tags (version, vehicle name, panel titles) are black label tape, like a Dymo label.
- The first design had a main menu over a live shed scene (a buggy on the workbench, the roller door open to the backyard at sunset). That is replaced: you now land straight in the pit, and the menu is a small panel behind a button.

The colours above are the brand. Whether the game world itself uses them is part of the look test.

The earlier Backyard design (house, shed, lawn, parked buggies) is in this file's history before 23 Dec 2026.
