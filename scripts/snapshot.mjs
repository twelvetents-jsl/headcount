// Turns data/raw/*.jsonl into data/snapshot.json, the one file the page and the command line read.
// Addresses become numbers, transaction hashes are dropped, amounts are cut to millionths of a token.
import { readFile, writeFile } from 'node:fs/promises';
import { NOTES_CALL, POOLS, TOPIC } from '../src/pools.js';

const NODE = process.env.BSC_NODE ?? 'https://bsc-rpc.publicnode.com';
const call = async (to, data) => (await (await fetch(NODE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }) })).json()).result;
const address = (topic) => `0x${topic.slice(-40)}`;

const seen = new Map();
for (const pool of POOLS) {
  for (const line of (await readFile(`data/raw/${pool.name}.jsonl`, 'utf8')).split('\n').filter(Boolean)) {
    for (const e of JSON.parse(line).l) seen.set(`${e.x}:${e.i}`, { time: e.t, order: e.b * 1e4 + e.i, tx: e.x, kind: e.p[0] === TOPIC.in ? 'in' : 'out', token: address(e.p[1]), who: address(e.p[2]), raw: BigInt(e.d.slice(0, 66)) });
  }
}
let events = [...seen.values()].sort((a, b) => a.order - b.order);

// Money that leaves and comes back in one transaction is a swap inside the pool. Nobody took it out.
const kinds = new Map();
for (const e of events) kinds.set(e.tx, (kinds.get(e.tx) ?? new Set()).add(e.kind));
const swaps = [...kinds.values()].filter((k) => k.size === 2).length;
events = events.filter((e) => kinds.get(e.tx).size === 1);

const start = events[0].time, numbers = new Map(), tokens = new Map();
for (const e of events) {
  if (!tokens.has(e.token)) {
    const [name, decimals] = [await call(e.token, '0x95d89b41'), await call(e.token, '0x313ce567')];
    const symbol = Buffer.from(name.slice(130), 'hex').toString().replace(/[^\x21-\x7e]/g, '') || e.token.slice(0, 8);
    tokens.set(e.token, { symbol, address: e.token, decimals: Number(decimals), fees: [], in: [], out: [] });
  }
  if (!numbers.has(e.who)) numbers.set(e.who, numbers.size);
  const t = tokens.get(e.token);
  t[e.kind].push([e.time - start, numbers.get(e.who), Number(e.raw * 1_000_000n / 10n ** BigInt(t.decimals))]);
}
// The usual fees, read out of the data: amounts of up to 0.10 by which at least five withdrawals stop short of a whole number.
for (const t of tokens.values()) {
  const short = new Map();
  for (const [, , amount] of t.out) { const s = (1_000_000 - amount % 1_000_000) % 1_000_000; if (s > 0 && s <= 100_000) short.set(s, (short.get(s) ?? 0) + 1); }
  t.fees = [0, ...[...short].filter(([, n]) => n >= 5).map(([s]) => s).sort((a, b) => a - b)];
  console.log(t.symbol, 'in', t.in.length, 'from', new Set(t.in.map((r) => r[1])).size, '| out', t.out.length, 'to', new Set(t.out.map((r) => r[1])).size, '| fees', t.fees.map((f) => f / 1e6).join(' '));
}
const now = POOLS.at(-1), end = JSON.parse(await readFile(`data/raw/${now.name}.end.json`, 'utf8'));
const out = { version: 1, start, takenAt: end.time, block: end.block, notes: end.notes, swaps, pool: { adapter: now.adapter, forwarder: now.forwarder, notesCall: NOTES_CALL }, tokens: [...tokens.values()].sort((a, b) => b.in.length - a.in.length) };
await writeFile('data/snapshot.json', JSON.stringify(out));
console.log(`${events.length} deposits and withdrawals, ${swaps} swaps left out, ${numbers.size} addresses, block ${end.block}`);
