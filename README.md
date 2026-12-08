# Tinkeryard

An RC physics playground in the browser by RustyBolt Labs. Drive RC buggies around a shared backyard on PC (keyboard) or phone (touch), no download.

- Test build: `/test/` on the Cloudflare Pages site
- Current release: the site root (a holding page until the first browser release)
- Older Unity version: https://rustybolt-labs.itch.io/tinkeryard

## Running it

```
npm install
npm run serve        # http://localhost:8080/test/
npm run check        # type check
npm test             # simulation and core tests
```

No build step: the website is the plain files in `site/`. Cloudflare Pages serves that folder as it is (framework preset None, build command empty, build output directory `site`). Tools, tests, docs and `node_modules` stay out of the public site.

## Layout

```
site/                 the website, exactly as served
  index.html          main link (holding page until the first release)
  test/index.html     test build page: loading screen, import map
  test/game/
    main.js           entry: browser checks, then App
    app/App.js        connects everything; menu, driving and in-game menu states
    config/           all tunable content as data (vehicles, props, map, keys, graphics)
    sim/              physics simulation (Rapier), no three.js or DOM, server-ready
    session/          how the game reaches the yard (local now, online next)
    render/           three.js: models, materials, lighting, camera, batching
    input/            keyboard and touch
    audio/            synthesised motor sound
    ui/               menu, panels, HUD, loading screen, styles
    data/changelog.js What's new entries
    vendor/           three.js, Rapier and fonts (copied by npm run vendor)
tests/                Node tests
tools/                vendor, local server, release
docs/                 design decisions and architecture
```

See `docs/ARCHITECTURE.md` for how it fits together and `docs/DESIGN.md` for the decisions behind it.

## Licences

Game code: all rights reserved, RustyBolt Labs. Third-party files in `site/test/game/vendor` keep their own licences (see `site/test/game/vendor/LICENSES.md`).
