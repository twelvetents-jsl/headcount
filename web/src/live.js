// Three small reads from a public BNB Chain node. If it does not answer, the page works without them.
const NODE = 'https://bsc-rpc.publicnode.com';
async function call(to, data) {
  const r = await fetch(NODE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }), signal: AbortSignal.timeout(12_000) });
  const { result, error } = await r.json();
  if (error || !result) throw new Error(error?.message ?? 'no answer');
  return BigInt(result);
}
export async function livePool(snap) {
  const main = snap.tokens.filter((t) => t.symbol === 'USDT' || t.symbol === 'USDC');
  const [notes, ...held] = await Promise.all([
    call(snap.pool.adapter, snap.pool.notesCall),
    ...main.map((t) => call(t.address, `0x70a08231${snap.pool.forwarder.slice(2).padStart(64, '0')}`)),
  ]);
  return { newNotes: Math.max(0, Number(notes) - snap.notes), held: main.map((t, i) => [t.symbol, Number(held[i] / 10n ** BigInt(t.decimals - 6)) / 1e6]) };
}
