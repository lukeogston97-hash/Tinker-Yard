// Screenshots of the look test in a headless browser, for checking the look by eye.
//   node tools/shot_look.mjs            (needs `npm run serve` running, and Chrome installed)
// Writes PNGs into out/look/. Set CHROME to the browser's path if it is not /usr/bin/google-chrome.
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = process.env.BASE || 'http://localhost:8080/look/';
const out = 'out/look';
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];

/**
 * @param {string} name file name without .png
 * @param {{ w: number, h: number, query?: string, touch?: boolean, settle?: number, run?: (page: import('puppeteer-core').Page) => Promise<void> }} o
 */
async function shot(name, o) {
  const page = await browser.newPage();
  await page.setViewport({ width: o.w, height: o.h, deviceScaleFactor: 1, isMobile: !!o.touch, hasTouch: !!o.touch });
  page.on('console', (m) => { const t = m.text(); if (/GL Driver Message|GPU stall/.test(t)) return; if (m.type() === 'error' || m.type() === 'warn') { errors.push(t); console.log('  [page]', m.type(), t.slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(String(e)); console.log('  [pageerror]', String(e).slice(0, 300)); });
  await page.goto(base + (o.query || ''), { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', { timeout: 180000 });
  await new Promise((r) => setTimeout(r, o.settle ?? 2500));
  if (o.run) await o.run(page);
  await page.screenshot({ path: `${out}/${name}.png` });
  const info = await page.evaluate('({ car: window.__look.car(), fps: window.__look.stats.fps, stepMs: window.__look.stats.stepMs })');
  console.log(name, JSON.stringify(info));
  await page.close();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Seconds of game time (a headless browser draws slowly, so the game runs slower than the clock). @param {import('puppeteer-core').Page} page @param {number} seconds */
async function gameTime(page, seconds) {
  await page.evaluate(`window.__t0 = 0; (function tick(prev) { requestAnimationFrame((now) => { window.__t0 += Math.min(0.05, (now - prev) / 1000); tick(now); }); })(performance.now());`);
  while (Number(await page.evaluate('window.__t0')) < seconds) await wait(150);
}
/** @param {import('puppeteer-core').Page} page */
const car = (page) => page.evaluate('(() => { const c = window.__look.car(); return { x: +c.x.toFixed(2), z: +c.z.toFixed(2), yaw: +c.yaw.toFixed(2), upY: +c.upY.toFixed(2), speed: +c.speed.toFixed(2) }; })()');
/** @param {import('puppeteer-core').Page} page */
const moved = (page) => page.evaluate(`window.__look.props.items.filter((it) => !it.fixed && Math.hypot(it.body.translation().x - it.home.pos.x, it.body.translation().z - it.home.pos.z) > 0.03).length`);

const only = process.argv.slice(2);
/** @type {Record<string, Parameters<typeof shot>[1]>} */
const shots = {
  phone: { w: 412, h: 892, touch: true },
  desktop: { w: 1366, h: 768 },
  overview: { w: 1100, h: 1100, query: '?cam=0.6,0.6,13' },
  car: { w: 1000, h: 800, query: '?cam=0,0.15,1.15' },
  knock: { w: 1000, h: 800, query: '?cam=1.2,3.9,5.2' },
  toys: { w: 1000, h: 800, query: '?cam=2.1,4.1,2.6' },
  board: { w: 1000, h: 800, query: '?cam=-3.6,3.0,3.4' },
  rocks: { w: 1000, h: 800, query: '?cam=3.1,0.5,4.2' },
  bend: { w: 1000, h: 800, query: '?cam=-1.2,-2.2,7' },
  night: { w: 1000, h: 800, query: '?look=night&cam=0.9,1.2,7' },
  fresh: { w: 1000, h: 800, query: '?look=fresh&cam=0.9,1.2,7' },
  workshop: { w: 1000, h: 800, query: '?look=workshop&cam=0.9,1.2,7' },
  // the car from four sides, close up
  turnaround: {
    w: 700, h: 700, query: '?cam=0,0.2,1.0', settle: 1500, run: async (page) => {
      for (const yaw of [0, 60, 180, 290]) {
        await page.evaluate(`window.__look.setDown(0, 0.2, ${yaw}); document.getElementById('hint').hidden = true; document.getElementById('stick').hidden = true;`);
        await wait(2500);
        await page.screenshot({ path: `${out}/turn_${yaw}.png` });
      }
    },
  },
  // drive north with the keys (pointing style), then back up south through the slalom into the wall of boxes
  drive: {
    w: 412, h: 892, touch: true, query: '?steer=point', run: async (page) => {
      await page.keyboard.down('ArrowUp'); await gameTime(page, 1.6); await page.keyboard.up('ArrowUp');
      console.log('  north 1.6 s', JSON.stringify(await car(page)));
      await page.screenshot({ path: `${out}/drive_1_north.png` });
      await page.keyboard.down('ArrowDown'); await gameTime(page, 6.5); await page.keyboard.up('ArrowDown');
      console.log('  then south 6.5 s', JSON.stringify(await car(page)), 'things knocked', await moved(page));
      await page.screenshot({ path: `${out}/drive_2_wall.png` });
      await page.keyboard.down('ArrowRight'); await gameTime(page, 4); await page.keyboard.up('ArrowRight');
      console.log('  then east 4 s', JSON.stringify(await car(page)), 'things knocked', await moved(page));
    },
  },
  // set down facing the wall of boxes, drive through it, drive away, and wait for it to tidy itself
  smash: {
    w: 412, h: 892, touch: true, query: '?steer=point', run: async (page) => {
      await page.evaluate('window.__look.setDown(-0.1, 2.9, 0)');
      await gameTime(page, 0.6);
      await page.keyboard.down('ArrowDown'); await gameTime(page, 2.6); await page.keyboard.up('ArrowDown');
      console.log('  into the wall', JSON.stringify(await car(page)), 'things knocked', await moved(page));
      await page.screenshot({ path: `${out}/smash_1.png` });
      await page.keyboard.down('ArrowRight'); await gameTime(page, 3.5); await page.keyboard.up('ArrowRight');
      console.log('  drove away east', JSON.stringify(await car(page)), 'things knocked', await moved(page));
      await gameTime(page, 9);
      console.log('  9 s later', 'things still out of place', await moved(page));
      await gameTime(page, 9);
      console.log('  18 s later', 'things still out of place', await moved(page));
      await page.keyboard.down('ArrowUp'); await gameTime(page, 2.5); await page.keyboard.up('ArrowUp');
      await gameTime(page, 30);
      console.log('  drove off north, 30 s more', JSON.stringify(await car(page)), 'things still out of place', await moved(page));
      await page.screenshot({ path: `${out}/smash_2_tidied.png` });
      console.log('  sets', await page.evaluate(`JSON.stringify([...window.__look.props.sets.entries()].filter(([, s]) => s.quiet > 0 || s.away || s.members.length > 3).map(([k, s]) => [k, +s.quiet.toFixed(1), +s.since.toFixed(1), s.away, s.members.map((it) => { const v = it.body.linvel(), w = it.body.angvel(); return (it.body.isSleeping() ? 'z' : '') + Math.hypot(v.x, v.y, v.z).toFixed(2) + '/' + Math.hypot(w.x, w.y, w.z).toFixed(1); }).join(' ')]))`));
    },
  },
  // driving on the open floor, close up, to see the dust
  dust: {
    w: 412, h: 892, touch: true, query: '?steer=point&look=workshop', run: async (page) => {
      await page.evaluate('window.__look.setDown(-0.4, 0.9, 135)');
      await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowUp'); await gameTime(page, 1.6);
      await page.screenshot({ path: `${out}/dust.png` });
      await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowUp');
    },
  },
  // crawl east through the rock garden, then up the ramp
  crawl: {
    w: 412, h: 892, touch: true, query: '?steer=point&look=workshop', run: async (page) => {
      await page.evaluate('window.__look.setDown(1.6, 0.55, 90)');
      await page.keyboard.down('ArrowRight');
      const heights = [];
      for (let i = 0; i < 12; i++) { await gameTime(page, 0.2); heights.push(await page.evaluate('+window.__look.car().y.toFixed(3)')); if (i === 4) await page.screenshot({ path: `${out}/crawl_1_rocks.png` }); }
      console.log('  over the slab, car height every 0.2 s', heights.join(' '), JSON.stringify(await car(page)));
      await page.keyboard.up('ArrowRight');
      await page.evaluate('window.__look.setDown(0.1, 2.75, 90)');
      await page.keyboard.down('ArrowRight');
      for (let i = 0; i < 4; i++) { await gameTime(page, 0.8); console.log('  ramp', JSON.stringify(await car(page)), 'height', await page.evaluate('+window.__look.car().y.toFixed(3)')); if (i === 1) await page.screenshot({ path: `${out}/crawl_2_ramp.png` }); }
      await page.keyboard.up('ArrowRight');
    },
  },
  // a thumb on the stick, pushed up and to the right, then the menu opened
  touch: {
    w: 412, h: 892, touch: true, query: '?steer=point&look=workshop', run: async (page) => {
      const box = await (await page.$('#stick'))?.boundingBox();
      if (!box) throw new Error('no stick on the page');
      const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      await page.touchscreen.touchStart(cx, cy); await page.touchscreen.touchMove(cx + 34, cy - 34);
      await gameTime(page, 3);
      await page.screenshot({ path: `${out}/touch_1_driving.png` });
      console.log('  stick up and right for 3 s', JSON.stringify(await car(page)), 'hint hidden', await page.evaluate(`document.getElementById('hint').hidden`));
      await page.touchscreen.touchEnd();
      await page.tap('#btn-menu'); await wait(600);
      await page.screenshot({ path: `${out}/touch_2_menu.png` });
      await page.tap('#btn-look'); await wait(1200);
      await page.tap('#btn-steer'); await wait(300);
      console.log('  after tapping Look and Steering', await page.evaluate(`JSON.stringify([window.__look.state, document.getElementById('btn-look').textContent, document.getElementById('btn-steer').textContent, localStorage.getItem('tinkeryard.look.v1')])`));
      await page.screenshot({ path: `${out}/touch_3_fresh.png` });
    },
  },
  // the same with real-RC steering: forward and right for a few seconds
  rc: {
    w: 1000, h: 800, query: '?steer=rc', run: async (page) => {
      await page.keyboard.down('ArrowUp'); await gameTime(page, 1.2);
      await page.keyboard.down('ArrowRight'); await gameTime(page, 2.5);
      await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowUp');
      console.log('  forward then right', JSON.stringify(await car(page)));
    },
  },
};
for (const [name, o] of Object.entries(shots)) if (!only.length || only.includes(name)) await shot(name, o);
console.log('errors', errors.length);
await browser.close();
