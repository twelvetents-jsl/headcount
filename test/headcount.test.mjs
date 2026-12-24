import test from 'node:test';
import assert from 'node:assert/strict';
import { growth, headcount, history, quietAmounts, RULES } from '../src/headcount.js';

const D = 86_400, M = 1_000_000;
const dep = (who, amount, day) => ({ who, amount: Math.round(amount * M), time: day * D });
const out = (amount, day, more = {}) => ({ amount: Math.round(amount * M), time: day * D, ...more });
const lefts = (r) => r.steps.map((s) => s.left.length);

test('a deposit made after the withdrawal, or in the same second, does not count', () => {
  const r = headcount([dep('a', 10, 1), dep('b', 10, 5), dep('c', 10, 6)], out(3, 5));
  assert.deepEqual(r.left, ['a']);
});
test('an address with too little in total is ruled out, and several small deposits add up', () => {
  const r = headcount([dep('a', 4, 1), dep('a', 7, 2), dep('b', 10, 1), dep('c', 30, 1)], out(11, 9), { rules: ['before', 'enough'] });
  assert.deepEqual(r.left, ['a', 'c']);
});
test('an exact amount singles a person out', () => {
  const r = headcount([dep('a', 123.45, 1), dep('b', 500, 1), dep('c', 500, 1)], out(123.45, 9));
  assert.equal(r.count, 1); assert.deepEqual(r.left, ['a']);
  assert.deepEqual(lefts(r), [3, 3, 1, 1, 1]);
});
test('an amount short by the usual fee is still an exact amount', () => {
  const ds = [dep('a', 50, 1), dep('b', 500, 1)];
  assert.equal(headcount(ds, out(49.98, 9)).count, 2);
  assert.deepEqual(headcount(ds, out(49.98, 9), { fees: [20_000] }).left, ['a']);
});
test('people who came in during the last day stand out', () => {
  const r = headcount([dep('a', 50, 1), dep('b', 70, 8.5), dep('c', 90, 2)], out(10, 9));
  assert.deepEqual(r.left, ['b']);
});
test('sending to an address that put money in names it', () => {
  const r = headcount([dep('a', 50, 1), dep('b', 70, 1), dep('c', 90, 2)], out(10, 9, { to: 'c' }));
  assert.deepEqual(r.left, ['c']); assert.equal(r.steps.at(-1).skipped, false);
});
test('a rule that leaves nobody is skipped and the count stays', () => {
  const r = headcount([dep('a', 50, 1), dep('b', 70, 1)], out(1000, 9));
  assert.equal(r.count, 2); assert.equal(r.steps[1].skipped, true);
});
test('nobody before means a count of zero, not an error', () => { assert.equal(headcount([dep('a', 5, 9)], out(1, 2)).count, 0); assert.equal(headcount([], out(1, 2)).count, 0); });
test('earlier withdrawals to the same place are added to the amount', () => {
  const ds = [dep('a', 100, 1), dep('b', 60, 1), dep('c', 55, 1)];
  assert.equal(headcount(ds, out(50, 9)).count, 3);
  assert.deepEqual(headcount(ds, out(50, 9, { takenBefore: 50 * M })).left, ['a']);
});
test('history gives totals and names nobody', () => {
  const h = history([dep('a', 10, 1), dep('b', 25, 1), dep('c', 40, 1)], [out(10, 5), out(3, 5), out(1, 0)]);
  assert.deepEqual([h.withdrawals, h.counted, h.one, h.few, h.pinned.amount], [3, 2, 1, 1, 1]);
  assert.ok(!JSON.stringify(h).includes('"a"'));
});
test('growth counts new addresses, not deposits', () => {
  const g = growth([dep('a', 1, 1), dep('a', 1, 29), dep('b', 1, 20), dep('c', 1, 28)], 30 * D, 14);
  assert.equal(g.total, 3); assert.equal(g.perDay, 2 / 14); assert.equal(g.daysUntil(3), 0); assert.equal(g.daysUntil(5), 14);
  assert.equal(growth([dep('a', 1, 1)], 60 * D).daysUntil(9), Infinity);
});

// A second, slower count written another way. It asks about one person at a time.
function byHand(ds, w, fees) {
  const names = [...new Set(ds.map((d) => d.who))], of = (n) => ds.filter((d) => d.who === n && d.time < w.time);
  const asks = [
    (n) => of(n).length > 0,
    (n) => of(n).reduce((s, d) => s + d.amount, 0) >= w.amount + (w.takenBefore ?? 0),
    (n) => of(n).some((d) => [0, ...fees].includes(d.amount - w.amount - (w.takenBefore ?? 0))),
    (n) => of(n).some((d) => w.time - d.time <= D),
    (n) => n === w.to && of(n).length > 0,
  ];
  let left = names.filter(asks[0]);
  for (const ask of asks.slice(1)) { const kept = left.filter(ask); if (kept.length) left = kept; }
  return left.sort();
}
test('5,000 random pools agree with a second way of counting', () => {
  let s = 4363; const rnd = (n) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return Math.floor((s / 2 ** 32) * n); };
  for (let k = 0; k < 5000; k++) {
    const ds = Array.from({ length: rnd(14) }, () => ({ who: `p${rnd(7)}`, amount: (1 + rnd(6)) * M + (rnd(3) ? 0 : 20_000), time: rnd(6 * D) }));
    const w = { amount: (1 + rnd(7)) * M, time: rnd(8 * D), to: `p${rnd(12)}`, takenBefore: rnd(3) ? 0 : M }, fees = rnd(2) ? [20_000] : [];
    const r = headcount(ds, w, { fees });
    assert.deepEqual([...r.left].sort(), byHand(ds, w, fees));
    for (let i = 1; i < r.steps.length; i++) assert.ok(r.steps[i].left.length <= r.steps[i - 1].left.length);
  }
});
test('suggested amounts go down in size and up in cover', () => {
  const ds = [dep('a', 10, 1), dep('b', 10, 1), dep('c', 35.5, 1)], q = quietAmounts(ds, { max: 30 * M, time: 9 * D }, {});
  assert.deepEqual(q, [{ amount: 30 * M, count: 1 }, { amount: 10 * M, count: 2 }, { amount: 9 * M, count: 3 }]);
  assert.deepEqual(quietAmounts([], { max: M, time: 1 }, {}), []);
});
test('there are five rules, and each asks a question', () => { assert.equal(RULES.length, 5); for (const r of RULES) assert.match(r.asks, /\?$/); });
