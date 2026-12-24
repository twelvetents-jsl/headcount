// Reads every AnomaPay deposit and withdrawal on BNB Chain into data/raw/<pool>.jsonl. Free nodes, no key.
// node scripts/collect.mjs [current|older]        Run it again to carry on after a stop.
//
// Free nodes hand out logs for 100 blocks at a time, and these pools cover 58 million blocks. So this first asks
// the contract how many notes it had at two blocks. Same number: nothing happened in between, skip it all.
// Different: look at each half. Only the 100-block pieces where something happened are read.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { NOTES_CALL, POOLS, TOPIC } from '../src/pools.js';

const NODE = process.env.BSC_ARCHIVE ?? 'https://bsc.rpc.sentio.xyz', GAP = Number(process.env.GAP ?? 60), WIDE = 102_400, NARROW = 100, WORKERS = 12;
const hex = (n) => `0x${n.toString(16)}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));

let slot = 0, hold = 0;
async function turn() { // one request every GAP ms, and none at all while the node asks for a pause
  for (;;) {
    const now = Date.now();
    if (now < hold) { await wait(hold - now + Math.random() * 300); continue; }
    slot = Math.max(slot + GAP, now);
    await wait(slot - now);
    if (Date.now() >= hold) return;
  }
}
async function rpc(method, params) {
  for (let tries = 0; ; tries++) {
    try {
      await turn();
      const r = await fetch(NODE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(15_000) });
      const { result, error } = await r.json();
      if (error) throw new Error(error.message);
      return result;
    } catch (e) {
      if (tries > 60) throw e;
      hold = Date.now() + (/too many/i.test(e.message) ? 20_000 : 1_500);
    }
  }
}
const load = async (path, otherwise) => { try { return await readFile(path, 'utf8'); } catch { return otherwise; } };

async function collect(pool) {
  const counts = JSON.parse(await load(`data/raw/${pool.name}.counts.json`, '{}')), logs = `data/raw/${pool.name}.jsonl`;
  const end = pool.to ?? Number(await rpc('eth_blockNumber', [])) - 20;
  const notes = async (block) => (counts[block] ??= Number(await rpc('eth_call', [{ to: pool.adapter, data: NOTES_CALL }, hex(block)])) || 0);
  const stack = [], pieces = [];
  for (let a = pool.from; a < end; a += WIDE) stack.unshift([a, Math.min(end, a + WIDE)]);
  let busy = 0;
  const save = () => writeFile(`data/raw/${pool.name}.counts.json`, JSON.stringify(counts));
  const timer = setInterval(() => { save(); console.log(`${pool.name}: ${stack.length} ranges to look at, ${pieces.length} pieces with activity`); }, 15_000);
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (;;) {
      const range = stack.pop();
      if (!range) { if (!busy) return; await wait(50); continue; }
      busy++;
      const [a, b] = range, [x, y] = await Promise.all([notes(a), notes(b)]);
      if (x !== y) { if (b - a <= NARROW) pieces.push([a + 1, b]); else { const m = (a + b) >> 1; stack.push([m, b], [a, m]); } }
      busy--;
    }
  }));
  await save();
  const done = new Set((await load(logs, '')).split('\n').filter(Boolean).map((l) => JSON.parse(l).a)), left = pieces.filter(([a]) => !done.has(a));
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let p; (p = left.pop());) {
      const found = await rpc('eth_getLogs', [{ address: pool.forwarder, topics: [[TOPIC.in, TOPIC.out]], fromBlock: hex(p[0]), toBlock: hex(p[1]) }]);
      await appendFile(logs, `${JSON.stringify({ a: p[0], l: found.map((e) => ({ b: Number(e.blockNumber), t: Number(e.blockTimestamp), x: e.transactionHash, i: Number(e.logIndex), p: e.topics, d: e.data })) })}\n`);
    }
  }));
  clearInterval(timer);
  await writeFile(`data/raw/${pool.name}.end.json`, JSON.stringify({ block: end, notes: await notes(end), time: Number((await rpc('eth_getBlockByNumber', [hex(end), false])).timestamp) }));
  console.log(`${pool.name}: done up to block ${end}`);
}
await mkdir('data/raw', { recursive: true });
for (const pool of POOLS) if (!process.argv[2] || process.argv[2] === pool.name) await collect(pool);
