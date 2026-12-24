import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { headcount, history } from '../src/headcount.js';
import { deposits, feesOf, loadSnapshot, withdrawals } from '../src/snapshot.js';

const text = readFileSync(new URL('../data/snapshot.json', import.meta.url), 'utf8'), raw = JSON.parse(text), snap = loadSnapshot(raw);
const cli = (...a) => execFileSync(process.execPath, [new URL('../bin/headcount.mjs', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), ...a], { encoding: 'utf8' });

test('the snapshot holds no wallet address and no transaction hash', () => {
  const known = new Set([raw.pool.adapter, raw.pool.forwarder, ...raw.tokens.map((t) => t.address)].map((a) => a.toLowerCase()));
  for (const [hex] of text.matchAll(/0x[0-9a-fA-F]{40,}/g)) assert.ok(known.has(hex.toLowerCase()), hex);
});
test('rows are in time order and amounts are whole, positive numbers', () => {
  for (const t of raw.tokens) for (const list of [t.in, t.out]) list.forEach(([time, who, amount], i) => {
    assert.ok(Number.isSafeInteger(amount) && amount >= 0 && Number.isInteger(who) && time >= (list[i - 1]?.[0] ?? 0));
  });
});
test('more of each main token went in than came out', () => {
  for (const t of snap.tokens.slice(0, 2)) { const sum = (l) => l.reduce((s, r) => s + r[2], 0); assert.ok(sum(t.in) > sum(t.out), t.symbol); }
});
test('a snapshot of another version is refused', () => assert.throws(() => loadSnapshot({ ...raw, version: 2 })));
test('the command line and the library agree', () => {
  const t = snap.tokens.find((x) => x.symbol === 'USDT');
  const r = JSON.parse(cli('--token', 'usdt', '--in', '100', '--days', '3', '--out', '100', '--json'));
  const own = headcount([{ who: 'you', amount: 100e6, time: snap.takenAt - 3 * 86400 }, ...deposits(t)], { amount: 100e6, time: snap.takenAt, to: 'x' }, { fees: feesOf(t) });
  assert.equal(r.count, own.count);
  const pool = JSON.parse(cli('pool', '--json')).find((x) => x.token === 'USDT'), h = history(deposits(t), withdrawals(t), { fees: feesOf(t) });
  assert.equal(pool.one, h.one); assert.equal(pool.one + pool.few + pool.more, pool.counted);
});
