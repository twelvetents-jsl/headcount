// The shape of data/snapshot.json, turned back into plain deposits and withdrawals.
// A row is [seconds since the first event, number that stands for an address, millionths of a token].
export function loadSnapshot(raw) {
  if (raw.version !== 1) throw new Error('This snapshot was made for another version.');
  const at = ([t, who, amount]) => [t + raw.start, who, amount];
  return { ...raw, tokens: raw.tokens.map((t) => ({ ...t, in: t.in.map(at), out: t.out.map(at) })) };
}
export const deposits = (token) => token.in.map(([time, who, amount]) => ({ time, who, amount }));
export const withdrawals = (token) => token.out.map(([time, to, amount]) => ({ time, to, amount }));
export const feesOf = (token) => token.fees;
