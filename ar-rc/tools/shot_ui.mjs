import { openPage } from './browser.mjs';
const out = (n) => `out/${n}.png`;
const { browser, page, errors } = await openPage('http://localhost:8081/ar/?manual=1&seed=3', { log: false, dpr: 2 });
await page.waitForFunction('window.__ready === true', { timeout: 120000 });
const frames = (n, dt = 1 / 60) => page.evaluate((n, dt) => { for (let i = 0; i < n; i++) window.__app.frame(dt); return window.__app.mode; }, n, dt);
const sim = (seconds, input) => page.evaluate((seconds, input) => { const g = window.__app.game; const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { if (input) Object.assign(g.rig.input, input); g.update(1 / 60); } return g.carState(); }, seconds, input);
await frames(40); await page.screenshot({ path: out('ui_start') });
await page.click('#btn-practice'); await frames(30); await page.screenshot({ path: out('ui_practice') });
console.log('hint', await page.evaluate(() => { const h = document.getElementById('hint'); const r = h.getBoundingClientRect(); return { hidden: h.hidden, text: h.textContent, rect: [r.x, r.y, r.width, r.height], disp: getComputedStyle(h).display }; }));
// drive with the real stick: press and drag up-right
const stick = await page.$('#stick'); const sb = await stick.boundingBox();
const cx = sb.x + sb.width / 2, cy = sb.y + sb.height / 2;
await page.touchscreen.touchStart(cx, cy); await page.touchscreen.touchMove(cx + 12, cy - 40);
console.log('stick', await page.evaluate(() => ({ x: window.__app.stick.x, y: window.__app.stick.y, active: window.__app.stick.active })));
for (let i = 0; i < 6; i++) await frames(20);
await page.screenshot({ path: out('ui_drive') });
await page.touchscreen.touchEnd();
console.log('car', await page.evaluate(() => window.__app.game.carState()));
// press and hold on the floor to move the car
await page.touchscreen.touchStart(110, 380); await frames(2);
await new Promise((r) => setTimeout(r, 200)); await frames(2); await page.screenshot({ path: out('ui_hold1') });
await new Promise((r) => setTimeout(r, 320)); await frames(2); await page.touchscreen.touchMove(120, 400); await frames(2); await page.screenshot({ path: out('ui_hold2') });
await page.touchscreen.touchEnd(); await frames(30);
await page.screenshot({ path: out('ui_moved') });
console.log('car after move', await page.evaluate(() => window.__app.game.carState()));
console.log('errors', errors);
await browser.close();
