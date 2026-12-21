// Emulated AR session that looks around a scanned room, so the real-object map has something
// to learn. Saves screenshots and a top-down picture of what the map picked up into out/.
import { writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { installArEmulator } from './ar_emulator.mjs';

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 892, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('console', (m) => { const t = m.text(); if (/GL Driver Message|GPU stall|Multiple instances of Three/.test(t)) return; if (m.type() === 'error' || m.type() === 'warn') { errors.push(t); console.log('  [page]', m.type(), t.slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('  [pageerror]', e.message); });
await installArEmulator(page);
await page.goto('http://localhost:8081/ar/?seed=3', { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 120000 });
await page.addStyleTag({ content: '#ui{z-index:2147483647}' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const real = () => page.evaluate(() => ({ ...window.__app.realMap.state, info: window.__app.ar?.info.real, dots: window.__app.dots.count, terrain: { ...window.__app.game.terrain.stats, collider: window.__app.game.terrain.hasCollider } }));

await page.tap('#btn-ar'); await wait(6000);
await page.touchscreen.tap(200, 300); await wait(5000);
console.log('placed', await page.evaluate(() => window.__app.mode), JSON.stringify(await real()));
await page.screenshot({ path: 'out/real_1_placed.png' });

// look around the way someone would: sweep left and right, near and far
const sweep = [];
for (const pitch of [55, 40, 28]) for (let yaw = 40; yaw <= 140; yaw += 12.5) sweep.push([pitch, pitch === 40 ? 180 - yaw : yaw]);
for (const [pitch, yaw] of sweep) { await page.evaluate((p, y) => window.__xr.aim(p, y), pitch, yaw); await wait(450); }
await page.evaluate(() => window.__xr.aim(50, 90)); await wait(1500);
console.log('after look-around', JSON.stringify(await real()));
await page.screenshot({ path: 'out/real_2_scanned.png' });
await page.evaluate(() => window.__xr.aim(32, 90)); await wait(2500);
await page.screenshot({ path: 'out/real_3_far.png' });
await page.evaluate(() => window.__xr.aim(38, 55)); await wait(2500);
await page.screenshot({ path: 'out/real_4_left.png' });
await page.evaluate(() => window.__xr.aim(38, 125)); await wait(2500);
await page.screenshot({ path: 'out/real_5_right.png' });

// drive straight at whatever is ahead: the car has to stop against it
await page.evaluate(() => window.__xr.aim(50, 90)); await wait(1500);
const car = () => page.evaluate(() => { const c = window.__app.game.carState(); return { x: +c.x.toFixed(3), y: +c.y.toFixed(3), z: +c.z.toFixed(3), upY: +c.upY.toFixed(2), speed: +c.speed.toFixed(2) }; });
console.log('before driving', JSON.stringify(await car()));
const sb = await (await page.$('#stick')).boundingBox(); const sx = sb.x + sb.width / 2, sy = sb.y + sb.height / 2;
await page.touchscreen.touchStart(sx, sy); await page.touchscreen.touchMove(sx, sy - 48); await wait(9000);
await page.screenshot({ path: 'out/real_6_wall.png' });
console.log('after 9 s of full throttle', JSON.stringify(await car()));
await page.touchscreen.touchEnd(); await wait(500);
// press and hold on the low thing to the right: the car should be set down on top of it
await page.evaluate(() => window.__xr.aim(38, 125)); await wait(2500);
await page.touchscreen.touchStart(215, 440); await wait(2500); await page.screenshot({ path: 'out/real_7_hold.png' }); await page.touchscreen.touchEnd(); await wait(4000);
await page.screenshot({ path: 'out/real_8_ontop.png' });
console.log('set down on the low thing', JSON.stringify(await car()), JSON.stringify(await real()));
// hide the dots from the menu
await page.tap('#btn-menu'); await wait(800); await page.screenshot({ path: 'out/real_9_menu.png' });
await page.evaluate(() => document.querySelector('[data-act="dots"]').click()); await wait(1500);
console.log('dots off', await page.evaluate(() => ({ on: window.__app.dots.on, visible: window.__app.dots.mesh.visible, label: document.getElementById('btn-dots').textContent })));
await page.evaluate(() => document.querySelector('[data-act="dots"]').click()); await wait(500);

// dump the map for a top-down picture
const dump = await page.evaluate(() => {
  const pts = []; const map = window.__app.realMap;
  map.forEachSolid(0, 0, 5, (x, z, h) => pts.push([+x.toFixed(3), +z.toFixed(3), +h.toFixed(3)]));
  const cam = window.__app.stage.camera.matrixWorld.clone(); const inv = window.__app.stage.worldRoot.matrixWorld.clone().invert();
  const c = cam.premultiply(inv).elements;
  return { pts, camera: [c[12], c[13], c[14]], car: window.__app.game.carState() };
});
writeFileSync('out/real_map.json', JSON.stringify(dump));
console.log('map points', dump.pts.length, 'camera in game space', dump.camera.map((v) => +v.toFixed(2)), 'errors', errors.length);
await browser.close();
