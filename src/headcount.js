// Headcount: how many different people could a watcher still suspect behind one withdrawal?
//
// Amounts are whole numbers of millionths of a token. Times are seconds. `who` is any value that
// stands for one address. Nothing here needs a network, a key or an address.

/**
 * @typedef {{ who: any, amount: number, time: number }} Deposit
 * @typedef {{ amount: number, time: number, to?: any, takenBefore?: number }} Withdrawal
 * @typedef {{ id: string, asks: string, left: any[], skipped: boolean }} Step
 */

const DAY = 86_400;
const people = (deposits) => [...new Set(deposits.map((d) => d.who))];

/**
 * The rules a watcher can apply with public data alone, in the order they are applied.
 * A rule that would leave nobody is skipped: the watcher has learned that it does not fit.
 */
export const RULES = [
  { id: 'before', asks: 'Who put this token in before the money came out?', keep: (ds) => people(ds) },
  {
    id: 'enough', asks: 'Who put in enough to cover it?',
    keep: (ds, w) => { const sum = new Map(); for (const d of ds) sum.set(d.who, (sum.get(d.who) ?? 0) + d.amount); return [...sum].filter(([, s]) => s >= w.amount + (w.takenBefore ?? 0)).map(([who]) => who); },
  },
  {
    id: 'amount', asks: 'Who put in exactly this much?',
    keep: (ds, w, o) => people(ds.filter((d) => o.fees.some((f) => d.amount === w.amount + (w.takenBefore ?? 0) + f))),
  },
  { id: 'recent', asks: 'Who put money in during the last day?', keep: (ds, w) => people(ds.filter((d) => w.time - d.time <= DAY)) },
  { id: 'address', asks: 'Was the money sent to an address that had put money in?', keep: (ds, w) => people(ds.filter((d) => w.to !== undefined && d.who === w.to)) },
];

/**
 * @param {Deposit[]} deposits deposits of one token
 * @param {Withdrawal} withdrawal
 * @param {{ fees?: number[], rules?: string[] }} [options] `fees`: amounts a watcher knows may have been taken off
 * @returns {{ count: number, left: any[], steps: Step[] }}
 */
export function headcount(deposits, withdrawal, { fees = [0], rules } = {}) {
  let pool = deposits.filter((d) => d.time < withdrawal.time);
  const steps = [];
  let left = [];
  for (const rule of RULES) {
    if (rules && !rules.includes(rule.id)) continue;
    const kept = rule.keep(pool, withdrawal, { fees: fees.includes(0) ? fees : [0, ...fees] });
    const skipped = kept.length === 0;
    if (!skipped) { left = kept; const set = new Set(kept); pool = pool.filter((d) => set.has(d.who)); }
    steps.push({ id: rule.id, asks: rule.asks, left: [...left], skipped });
  }
  return { count: left.length, left, steps };
}

/** Headcounts for every past withdrawal, as totals only. */
export function history(deposits, withdrawals, options) {
  const counts = withdrawals.map((w) => headcount(deposits, w, options)).filter((r) => r.count > 0);
  const last = counts.map((r) => r.count).sort((a, b) => a - b);
  const pinned = Object.fromEntries(RULES.map(({ id }) => [id, 0]));
  for (const r of counts) { const s = r.steps.find((x) => !x.skipped && x.left.length === 1); if (s) pinned[s.id]++; }
  return { withdrawals: withdrawals.length, counted: last.length, one: last.filter((n) => n === 1).length, few: last.filter((n) => n > 1 && n <= 5).length, more: last.filter((n) => n > 5).length, median: last[last.length >> 1] ?? 0, pinned };
}

/**
 * Amounts up to `max` worth considering, largest first. An amount is listed only if it hides you
 * among more people than every larger one, so going down the list always buys something.
 */
export function quietAmounts(deposits, { max, time, to }, options) {
  const step = Math.max(1, Math.ceil(max / 4_000_000_000)) * 1_000_000, amounts = new Set();
  for (const d of deposits) for (const f of options?.fees ?? [0]) if (d.amount - f > 0 && d.amount - f <= max) amounts.add(d.amount - f);
  for (let a = step; a <= max; a += step) amounts.add(a);
  let best = 0; const list = [];
  for (const amount of [...amounts].sort((a, b) => b - a)) {
    const { count } = headcount(deposits, { amount, time, to }, options);
    if (count > best) { best = count; list.push({ amount, count }); }
  }
  return list;
}

/** New depositing addresses per day over the last `days`, and the wait until there are `target` of them. */
export function growth(deposits, now, days = 14) {
  const first = new Map();
  for (const d of deposits) if (d.time <= now && (!first.has(d.who) || d.time < first.get(d.who))) first.set(d.who, d.time);
  const total = first.size, fresh = [...first.values()].filter((t) => now - t <= days * DAY).length, perDay = fresh / days;
  return { total, perDay, daysUntil: (target) => target <= total ? 0 : perDay > 0 ? Math.ceil((target - total) / perDay) : Infinity };
}
