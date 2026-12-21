// Headless Chrome helper for looking at the game from here (software WebGL, so slow but faithful).
import puppeteer from 'puppeteer-core';

export async function openPage(url, { width = 412, height = 892, dpr = 1, log = true, mobile = true } = {}) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  const errors = [];
  page.on('console', (m) => { const t = m.text(); if (/GL Driver Message|GPU stall/.test(t)) return; if (m.type() === 'error') errors.push(t); if (log) console.log('  [page]', m.type(), t.slice(0, 300)); });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('  [pageerror]', e.message); });
  page.on('requestfailed', (r) => console.log('  [requestfailed]', r.url()));
  await page.goto(url, { waitUntil: 'load' });
  return { browser, page, errors };
}
