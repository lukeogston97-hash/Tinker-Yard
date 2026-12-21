import puppeteer from 'puppeteer-core';
import { installArEmulator } from './ar_emulator.mjs';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 892, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('console', (m) => { const t = m.text(); if (/GL Driver Message|GPU stall|Multiple instances of Three/.test(t)) return; if (m.type() === 'error' || m.type() === 'warn') { errors.push(t); console.log('  [page]', m.type(), t.slice(0, 400)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('  [pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
await installArEmulator(page);
await page.goto('http://localhost:8081/ar/?seed=3', { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 120000 });
await page.addStyleTag({ content: '#ui{z-index:2147483647}' }); // a real phone shows the overlay on top of the AR view; the emulator needs telling
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = () => page.evaluate(() => ({ mode: window.__app.mode, coach: document.getElementById('coach').hidden ? '' : document.getElementById('coach').textContent, hint: document.getElementById('hint').hidden ? '' : document.getElementById('hint').textContent, hasHit: window.__app.ar?.hasHit, floor: window.__app.ar?.hitIsFloor, anchors: window.__app.ar?.info.anchors, toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent, fps: undefined }));
await page.tap('#btn-ar'); await wait(6000);
console.log('scan', JSON.stringify(await state()), 'ui class:', await page.evaluate(() => document.getElementById('ui').className + ' menu top ' + document.getElementById('btn-menu').getBoundingClientRect().top));
await page.screenshot({ path: 'out/ar_1_scan.png' });
await page.touchscreen.tap(200, 300); await wait(7000);
console.log('placed', JSON.stringify(await state()));
await page.screenshot({ path: 'out/ar_2_placed.png' });
const car0 = await page.evaluate(() => ({ car: window.__app.game.carState(), root: window.__app.stage.worldRoot.position.toArray().map((v) => +v.toFixed(3)), rocks: window.__app.game.rockCount }));
console.log('car', JSON.stringify(car0));
// drive forward with the stick
const sb = await (await page.$('#stick')).boundingBox(); const cx = sb.x + sb.width / 2, cy = sb.y + sb.height / 2;
await page.touchscreen.touchStart(cx, cy); await page.touchscreen.touchMove(cx, cy - 45); await wait(9000);
await page.screenshot({ path: 'out/ar_3_drive.png' });
await page.touchscreen.touchEnd();
console.log('driven', JSON.stringify(await page.evaluate(() => window.__app.game.carState())));
// hold to move
await page.touchscreen.touchStart(150, 520); await wait(2500); await page.screenshot({ path: 'out/ar_4_hold.png' }); await page.touchscreen.touchEnd(); await wait(3000);
console.log('moved', JSON.stringify(await page.evaluate(() => window.__app.game.carState())));
// menu + phone check
await page.tap('#btn-menu'); await wait(1500); await page.evaluate(() => { document.getElementById('check-fold').open = true; }); await wait(2500);
await page.screenshot({ path: 'out/ar_5_menu.png' });
console.log('check:\n' + await page.evaluate(() => document.getElementById('check').textContent));
// scan again, then leave
await page.evaluate(() => document.querySelector('[data-act="rescan"]').click()); await wait(3000);
console.log('rescan', JSON.stringify(await state()));
await page.tap('#btn-menu'); await wait(1000); await page.evaluate(() => document.querySelector('[data-act="leave"]').click()); await wait(4000);
console.log('left', JSON.stringify(await state()));
await page.screenshot({ path: 'out/ar_6_left.png' });
console.log('errors', errors);
await browser.close();
