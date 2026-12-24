#!/usr/bin/env node
// headcount --token USDT --in 100 --days 3 --out 100 [--same] [--before 0] [--json]     headcount pool
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { headcount, history } from '../src/headcount.js';
import { deposits, feesOf, loadSnapshot, withdrawals } from '../src/snapshot.js';

const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { token: { type: 'string', default: 'USDT' }, in: { type: 'string' }, days: { type: 'string', default: '1' }, out: { type: 'string' }, before: { type: 'string', default: '0' }, same: { type: 'boolean', default: false }, json: { type: 'boolean', default: false } } });
const stop = (m) => { console.error(m); process.exit(2); };
const snap = loadSnapshot(JSON.parse(readFileSync(new URL('../data/snapshot.json', import.meta.url), 'utf8')));

if (positionals[0] === 'pool') {
  const rows = snap.tokens.map((t) => ({ token: t.symbol, ...history(deposits(t), withdrawals(t), { fees: feesOf(t) }) })).filter((r) => r.counted);
  if (v.json) console.log(JSON.stringify(rows));
  else for (const r of rows) console.log(`${r.token.padEnd(6)} ${r.counted} withdrawals counted: ${r.one} with one person left, ${r.few} with 2 to 5, ${r.more} with more. Middle value ${r.median}.`);
  process.exit(0);
}
if (!v.in || !v.out) stop('Usage: headcount --token USDT --in 100 --days 3 --out 100 [--same] [--before 0] [--json]\n       headcount pool');
const token = snap.tokens.find((t) => t.symbol.toLowerCase() === v.token.toLowerCase()) ?? stop(`No ${v.token} in the snapshot. Known: ${snap.tokens.map((t) => t.symbol).join(', ')}`);
const amount = (name) => { const n = Math.round(Number(v[name]) * 1e6); return Number.isFinite(n) && n >= 0 ? n : stop(`--${name} needs a number.`); };
const all = [{ who: 'you', amount: amount('in'), time: snap.takenAt - Math.max(1, Number(v.days) * 86_400 || 0) }, ...deposits(token)];
const r = headcount(all, { amount: amount('out'), time: snap.takenAt, to: v.same ? 'you' : 'elsewhere', takenBefore: amount('before') }, { fees: feesOf(token) });
if (v.json) console.log(JSON.stringify({ count: r.count, you: r.left.includes('you'), steps: r.steps.map(({ id, left, skipped }) => ({ id, left: left.length, skipped })) }));
else {
  for (const s of r.steps) console.log(`${String(s.left.length).padStart(4)}  ${s.asks}${s.skipped ? ' (nobody fits, skipped)' : ''}`);
  console.log(`\n${r.count === 1 ? '1 person fits' : `${r.count} people fit`} this withdrawal.${r.left.includes('you') ? ' You are one of them.' : ' You are not one of them.'}`);
}
