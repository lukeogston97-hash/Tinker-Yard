// Emulated AR, with depth packed the way a phone packs it: checks the car going behind real things,
// and the test recording (record, save, replay). Screenshots and the recording go into out/.
import { writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { installArEmulator } from './ar_emulator.mjs';

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 892, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('console', (m) => { const t = m.text(); if (/GL Driver Message|GPU stall|Multiple instances of Three/.test(t)) return; if (m.type() === 'error' || m.type() === 'warn') { errors.push(t); console.log('  [page]', m.type(), t.slice(0, 300)); } });
page.on('pageerror', (e) => { errors.push(e.message); console.log('  [pageerror]', e.message); });
await installArEmulator(page, { phoneDepth: true });
await page.goto('http://localhost:8081/ar/?seed=3', { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true', { timeout: 120000 });
await page.addStyleTag({ content: '#ui{z-index:2147483647}' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const info = () => page.evaluate(() => ({ ...window.__app.ar.info, map: window.__app.realMap.state.solidCount, scale: +window.__app.realMap.state.scale.toFixed(3), hideVisible: window.__app.occlusion.mesh.visible }));

await page.tap('#btn-ar'); await wait(6000);
await page.touchscreen.tap(200, 300); await wait(6000);
console.log('placed', JSON.stringify(await info()));
// dots off so the two pictures differ only by what is hidden
await page.evaluate(() => document.querySelector('[data-act="dots"]').click()); await wait(1500);
await page.screenshot({ path: 'out/hide_on.png' });
await page.evaluate(() => document.querySelector('[data-act="hide"]').click()); await wait(1500);
await page.screenshot({ path: 'out/hide_off.png' });
console.log('hide off', await page.evaluate(() => ({ on: window.__app.occlusion.on, visible: window.__app.occlusion.mesh.visible, label: document.getElementById('btn-hide').textContent })));
await page.evaluate(() => document.querySelector('[data-act="hide"]').click());
await page.evaluate(() => document.querySelector('[data-act="dots"]').click()); await wait(800);

// record six seconds while looking about, then leave AR and save
await page.evaluate(() => document.querySelector('[data-act="record"]').click());
for (const [p, y] of [[50, 90], [42, 70], [42, 110], [35, 90], [55, 100], [50, 90]]) { await page.evaluate((p, y) => window.__xr.aim(p, y), p, y); await wait(1300); }
await wait(1500);
const live = await info();
console.log('after recording', JSON.stringify({ map: live.map, real: live.real, read: live.read, hiding: live.hiding }), 'toast:', await page.evaluate(() => document.getElementById('toast').textContent));
await page.evaluate(() => document.querySelector('[data-act="leave"]').click()); await wait(3500);
const saved = await page.evaluate(async () => {
  const b = window.__app.recording; if (!b) return null;
  const bytes = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return { size: b.size, saveShown: !document.getElementById('btn-save').hidden, b64: btoa(s) };
});
if (saved) { writeFileSync('out/test-recording.zip', Buffer.from(saved.b64, 'base64')); console.log('recording', saved.size, 'bytes, save button shown:', saved.saveShown); }
else console.log('NO RECORDING');
await page.screenshot({ path: 'out/hide_start_with_save.png' });
console.log('errors', errors);
await browser.close();
