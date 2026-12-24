// Runs the built page in a real browser: npm run build, then CHROME=<path to chrome> npm run test:browser
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { headcount, history } from '../../src/headcount.js';
import { deposits, feesOf, loadSnapshot, withdrawals } from '../../src/snapshot.js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url)), type = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', woff2: 'font/woff2' };
const snap = loadSnapshot(JSON.parse(await readFile(new URL('../../data/snapshot.json', import.meta.url), 'utf8')));
const [first] = snap.tokens, usdt = snap.tokens.find((t) => t.symbol === 'USDT');
let server, browser, page; const trouble = [], asked = new Set();
const shot = async (name) => { if (process.env.SHOTS) { await page.waitForTimeout(900); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const settled = () => page.waitForFunction(() => document.querySelectorAll('#steps li.on').length === 5);
const text = (id) => page.locator(`#${id}`).textContent();

before(async () => {
  server = createServer(async (q, r) => { const f = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'; try { const b = await readFile(dist + f); r.writeHead(200, { 'content-type': type[f.split('.').pop()] ?? 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); } });
  await new Promise((d) => server.listen(0, '127.0.0.1', d));
  browser = await chromium.launch({ executablePath: process.env.CHROME });
  page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  page.on('console', (m) => m.type() === 'error' && trouble.push(m.text())); page.on('pageerror', (e) => trouble.push(e.message));
  page.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http')) asked.add(u.hostname); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await settled();
});
after(async () => { await browser?.close(); server?.close(); });

test('the opening plan shows the same count as the library', async () => {
  const own = headcount([{ who: 'you', amount: 100e6, time: snap.takenAt - 3 * 86400 }, ...deposits(first)], { amount: 100e6, time: snap.takenAt, to: 'x' }, { fees: feesOf(first) });
  assert.equal(Number(await text('num')), own.count);
  assert.equal(await page.locator('#field .p:not(.out)').count(), own.count);
  await shot('h1-count');
});
test('changing the plan recounts at once', async () => {
  await page.fill('#outAmt', '37'); await settled(); const wide = Number(await text('num'));
  await page.selectOption('#to', 'same'); await settled(); assert.equal(Number(await text('num')), 1);
  assert.match(await text('numText'), /It is you/); await shot('h2-same');
  await page.selectOption('#to', 'new'); await settled(); assert.equal(Number(await text('num')), wide); assert.ok(wide > 1);
  await shot('h3-crowd');
});
test('every suggestion is really better than the plan', async () => {
  await page.fill('#outAmt', '100'); await settled(); await page.locator('#bigger').scrollIntoViewIfNeeded();
  const n = (await page.locator('#moves tr td:nth-child(2)').allTextContents()).map(Number).filter(Number.isFinite);
  assert.ok(n.length > 1); assert.ok(n.slice(1).every((x) => x > n[0]), n.join()); await shot('h4-bigger');
});
test('the totals on the page match the library', async () => {
  const h = history(deposits(usdt), withdrawals(usdt), { fees: feesOf(usdt) }), row = await page.locator('#poolRows tr', { hasText: 'USDT' }).locator('td').allTextContents();
  assert.equal(Number(row[2]), h.counted); assert.ok(row[3].startsWith(`${h.one} (`)); assert.equal(Number(row[5]), h.more);
  await page.waitForFunction(() => /Live from BNB Chain|did not answer/.test(document.querySelector('#live').textContent)); assert.match(await text('live'), /^Live from BNB Chain/);
  await page.locator('#pool h2').scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector('#pool').scrollIntoView()); await shot('h5-pool');
});
test('a Pay Address comes apart, and one wrong letter is caught', async () => {
  await page.click('#sample'); await page.waitForSelector('#parts dl'); assert.equal(await page.locator('#parts dt').count(), 4);
  await page.evaluate(() => document.querySelector('#sees').scrollIntoView()); await shot('h6-sees');
  await page.click('#typo'); await page.waitForSelector('#parts .bad'); assert.equal(await page.locator('#parts dl').count(), 0); await shot('h7-typo');
});
test('it fits a phone', async () => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => scrollTo(0, 0)); await settled();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await shot('h8-phone');
});
test('no errors, and only one outside server was asked', () => { assert.deepEqual(trouble, []); assert.deepEqual([...asked].sort(), ['127.0.0.1', 'bsc-rpc.publicnode.com']); });
