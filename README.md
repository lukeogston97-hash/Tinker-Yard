# Tinkeryard

An RC physics playground in the browser by RustyBolt Labs. Drive RC buggies around a shared backyard on PC (keyboard) or phone (touch), no download.

- Play: https://tinker-yard.pages.dev/
- Test build: https://tinker-yard.pages.dev/test/

Also parked here for now: AR RC, a separate phone AR game (an RC rock crawler on your real floor). Test build: https://tinker-yard.pages.dev/ar/. The game is `site/ar/`; its tools, tests and notes are in `ar-rc/` (see `ar-rc/README.md`).

## Running it

```
npm install
npm run serve        # http://localhost:8080/test/
npm run check        # type check
npm test             # simulation and core tests
```

No build step: the website is the plain files in `site/`. Cloudflare Pages serves that folder as it is (no build command; `wrangler.toml` sets the output folder). `functions/` adds the one server route, `/api/feedback` (logic in `server/feedback.js`), which saves Feedback panel messages in the `tinkeryard` D1 database (table in `db/feedback.sql`). Tools, tests, docs and `node_modules` stay out of the public site.

Reading feedback: Cloudflare dashboard, Storage & databases, D1, `tinkeryard`, table `feedback`. Locally, `npm run serve` prints messages in the terminal instead of saving them.

## Layout

```
site/                 the website, exactly as served
  index.html, game/   the released build (copied from test/ by npm run release)
  test/index.html     test build page: loading screen, import map
  test/game/
    main.js           entry: browser checks, then App
    app/App.js        connects everything; menu, driving and in-game menu states
    config/           all tunable content as data (vehicles, props, map, keys, graphics)
    sim/              physics simulation (Rapier), no three.js or DOM, server-ready
    session/          how the game reaches the yard (local now, online next)
    render/           three.js: models, materials, lighting, camera, batching
    input/            keyboard and touch
    audio/            synthesised motor, tyre and crash sounds
    ui/               menu, panels, HUD, loading screen, styles
    data/changelog.js What's new entries
    icons/, app.webmanifest   home screen icon and full screen app settings
    vendor/           three.js, Rapier and fonts (copied by npm run vendor)
functions/api/        Cloudflare Pages Functions: routes only (feedback)
server/               what the routes do (tested in Node like the rest)
db/                   database tables
tests/                Node tests
tools/                vendor, local server, release
docs/                 design decisions and architecture
wrangler.toml         Cloudflare Pages settings
```

See `docs/ARCHITECTURE.md` for how it fits together and `docs/DESIGN.md` for the decisions behind it.

## Licences

Game code: all rights reserved, RustyBolt Labs. Third-party files in `site/test/game/vendor` keep their own licences (see `site/test/game/vendor/LICENSES.md`).

The game is being re-planned as a clean low-poly online yard (see `docs/DESIGN.md`). The first step is a small look test at `site/look/` (https://tinker-yard.pages.dev/look/); its models are made in Blender by the scripts in `art/`.
