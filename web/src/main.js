import { growth, headcount, history, quietAmounts, RULES } from '../../src/headcount.js';
import { deposits, feesOf, loadSnapshot, withdrawals } from '../../src/snapshot.js';
import snapshotUrl from '../../data/snapshot.json?url';
import { livePool } from './live.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const E6 = 1_000_000, DAY = 86_400;
const say = (n) => (n / E6).toLocaleString('en-US', { maximumFractionDigits: 6 });
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const NAME = { before: 'Before', enough: 'Enough', amount: 'Exact amount', recent: 'Last day', address: 'Same address' };

const snap = loadSnapshot(await (await fetch(snapshotUrl)).json());
const now = snap.takenAt;
const tokens = snap.tokens.filter((t) => new Set(t.in.map((d) => d[1])).size > 1);
$('token').append(...tokens.map((t) => el('option', { value: t.symbol, textContent: t.symbol })));
const tokenNow = () => tokens.find((t) => t.symbol === $('token').value);

// ---------------------------------------------------------------- the crowd

function drawField(all) {
  const field = $('field'), w = field.clientWidth, h = field.clientHeight, n = all.length;
  const size = Math.max(7, Math.min(40, Math.sqrt((w * h * 0.42) / n)));
  field.style.setProperty('--s', `${size}px`);
  const golden = Math.PI * (3 - Math.sqrt(5)), rx = w / 2 - size, ry = h / 2 - size;
  field.replaceChildren(...all.map((who, i) => {
    const r = Math.sqrt((i + 0.5) / n), a = i * golden, dot = el('span', { className: who === 'you' ? 'p you' : 'p' });
    dot.style.left = `${w / 2 + rx * r * Math.cos(a)}px`; dot.style.top = `${h / 2 + ry * r * Math.sin(a)}px`;
    dot.who = who; return dot;
  }));
}
const plan = () => {
  const num = (id) => Math.max(0, Math.round(+$(id).value * E6) || 0), t = tokenNow();
  const mine = { who: 'you', amount: num('inAmt'), time: now - Math.max(1, +$('inAge').value * DAY) };
  return { t, all: [mine, ...deposits(t)], out: { amount: num('outAmt'), time: now, to: $('to').value === 'same' ? 'you' : 'elsewhere', takenBefore: num('before') }, fees: feesOf(t) };
};
let timers = [], lastField = '';
function verdict(n, inside) {
  if (n === 1) return inside ? 'person fits this withdrawal. It is you.' : 'person fits this withdrawal, and it is not you. That is luck, not cover.';
  return inside ? `people fit this withdrawal, and you are one of them.` : 'people fit this withdrawal, and you are not among them.';
}
function count(animate = true) {
  timers.forEach(clearTimeout); timers = [];
  const { t, all, out, fees } = plan(), r = headcount(all, out, { fees });
  const crowd = [...new Set(all.map((d) => d.who))].sort((a, b) => (a === 'you') - (b === 'you') || 0);
  // The person in the middle is drawn last, so "you" stands inside the crowd and not at its edge.
  crowd.splice(crowd.indexOf('you'), 1); crowd.splice(Math.floor(crowd.length * 0.18), 0, 'you');
  const key = `${t.symbol}${crowd.length}`;
  if (key !== lastField) { drawField(crowd); lastField = key; }
  $('steps').replaceChildren(...r.steps.map((s, i) => el('li', {}, el('b', { textContent: s.left.length }), `${i + 1}. ${s.asks}`, el('small', { textContent: s.skipped ? 'Nobody fits, so the watcher skips it' : s.left.length === (r.steps[i - 1]?.left.length ?? crowd.length) ? 'Nobody ruled out' : `${plural((r.steps[i - 1]?.left.length ?? crowd.length) - s.left.length, 'person', 'people')} ruled out` }))));
  const show = (i) => {
    const s = r.steps[i], left = new Set(s.left);
    for (const d of $('field').children) d.classList.toggle('out', !left.has(d.who));
    $('steps').children[i].classList.add('on');
    $('num').textContent = s.left.length; $('num').className = s.left.length <= 5 ? 'low' : '';
    $('numText').textContent = i === r.steps.length - 1 ? verdict(s.left.length, left.has('you')) : s.asks;
    $('field').setAttribute('aria-label', `${s.left.length} of ${crowd.length} people left`);
  };
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) r.steps.forEach((_, i) => timers.push(setTimeout(show, i * 750, i)));
  else r.steps.forEach((_, i) => show(i));
  bigger();
  return r;
}

// ---------------------------------------------------------------- what would help

function bigger() {
  const { t, all, out, fees } = plan(), base = headcount(all, out, { fees }).count, rows = [['As planned', base, '']];
  if (out.to === 'you') rows.push(['Send it to an address with no link to you', headcount(all, { ...out, to: 'elsewhere' }, { fees }).count, '']);
  if (out.takenBefore) rows.push(['Use an address that has not taken anything out', headcount(all, { ...out, takenBefore: 0 }, { fees }).count, '']);
  // Amounts close to the plan are left out: 99 taken out after 100 went in still looks like a match.
  const better = quietAmounts(all, { max: Math.floor(out.amount * 0.75), time: now, to: 'elsewhere' }, { fees }).filter((q) => q.count > base && q.amount >= Math.min(E6, out.amount / 100));
  const pick = better.length > 3 ? [better[0], better[better.length >> 1], better.at(-1)] : better;
  for (const q of pick) rows.push([`Take out ${say(q.amount)} ${t.symbol}, to an address with no link to you`, q.count, 'once, not several times to one place']);
  const most = Math.max(...rows.map((r) => r[1]));
  $('moves').replaceChildren(...rows.map(([what, n, note], i) => {
    const bar = el('span', { className: 'meter' }); bar.style.width = `${(n / most) * 180}px`;
    return el('tr', { className: i ? '' : 'now' }, el('td', {}, what, ...(note ? [el('div', { className: 'small', textContent: note })] : [])), el('td', { textContent: n }), el('td', {}, bar));
  }), el('tr', {}, el('td', { textContent: 'Pay someone inside the pool and take nothing out' }), el('td', { textContent: 'none to count' }), el('td', { textContent: 'There is no withdrawal, so no rule has anything to work on.' })));
  const g = growth(deposits(t), now), target = Math.ceil(g.total * 1.5), wait = g.daysUntil(target);
  $('wait').textContent = `Waiting helps slowly. ${plural(g.total, 'address', 'addresses')} have put in ${t.symbol} so far, with ${(g.perDay * 7).toFixed(1)} new ones a week over the last two weeks. ${Number.isFinite(wait) ? `At that pace, reaching ${target} takes about ${plural(wait, 'day')}.` : 'At that pace it does not grow.'}`;
  $('copy').onclick = async () => {
    const best = rows.reduce((a, b) => (b[1] > a[1] ? b : a));
    await navigator.clipboard.writeText(`AnomaPay plan, counted on ${new Date(now * 1000).toISOString().slice(0, 10)}\n${best[0]}: ${best[1]} people fit (as planned: ${base}).\nWait at least a day after putting money in. Use an address that never touched the pool.`);
    $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy this plan'; }, 1500);
  };
}

// ---------------------------------------------------------------- the pool so far

function pool() {
  const rows = tokens.map((t) => ({ t, h: history(deposits(t), withdrawals(t), { fees: feesOf(t) }), who: new Set(t.in.map((d) => d[1])).size })).filter((r) => r.h.counted);
  const sum = (k) => rows.reduce((s, r) => s + r.h[k], 0), all = sum('counted'), outs = snap.tokens.reduce((n, t) => n + withdrawals(t).length, 0).toLocaleString('en-US'), pct = (n, of = all) => `${Math.round((n / of) * 100)}%`;
  $('poolLead').textContent = `There are ${outs} withdrawals on record. We counted the ${all.toLocaleString('en-US')} in tokens that more than one address has put in. For ${sum('one').toLocaleString('en-US')} of ${all.toLocaleString('en-US')}, or ${pct(sum('one'))}, a watcher ends up with one person. These are totals. The page does not say which ones.`;
  const plain = tokens.reduce((n, t) => n + history(deposits(t), withdrawals(t), { rules: ['before', 'enough'] }).one, 0);
  $('plain').textContent = `With arithmetic alone, the first two rules, it is ${plain} of ${all.toLocaleString('en-US')}, or ${pct(plain)}. Everything between those two numbers comes from habits: exact amounts, quick exits and reused addresses. Habits can be changed.`;
  $('poolRows').replaceChildren(...rows.map(({ t, h, who }) => el('tr', {}, ...[t.symbol, who, h.counted, `${h.one} (${pct(h.one, h.counted)})`, h.few, h.more, h.median].map((v) => el('td', { textContent: v })))));
  const pinned = RULES.map(({ id }) => [id, rows.reduce((s, r) => s + r.h.pinned[id], 0)]), top = Math.max(...pinned.map((p) => p[1]), 1);
  $('why').replaceChildren(...pinned.flatMap(([id, n]) => { const i = el('i'); i.style.width = `${(n / top) * 75}%`; return [el('span', { textContent: NAME[id] }), el('div', {}, i, String(n))]; }));
  const first = new Map(); for (const t of snap.tokens) for (const [time, who] of t.in) if (!(first.get(who) <= time)) first.set(who, time);
  const times = [...first.values()].sort((a, b) => a - b), t0 = times[0], X = (t) => 40 + ((t - t0) / (now - t0)) * 470, Y = (n) => 172 - (n / times.length) * 150;
  const day = (t) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  $('grown').innerHTML = `<path d="M40 172 ${times.map((t, i) => `L${X(t).toFixed(1)} ${Y(i).toFixed(1)} L${X(t).toFixed(1)} ${Y(i + 1).toFixed(1)}`).join(' ')} L510 ${Y(times.length)} L510 172Z" fill="#8fe3d0" stroke="#3b9c87"/><text x="40" y="192">${day(t0)}</text><text x="510" y="192" text-anchor="end">${day(now)}</text><text x="34" y="${Y(times.length) + 5}" text-anchor="end">${times.length}</text>`;
  $('grownText').textContent = `${plural(times.length, 'address', 'addresses')} in all, any token, from ${day(t0)} to ${day(now)}.`;
  const total = snap.tokens.reduce((s, t) => s + t.in.length + t.out.length, 0);
  $('data').textContent = `${total.toLocaleString('en-US')} deposits and withdrawals, read from the AnomaPay contracts on BNB Chain from ${day(t0)} up to block ${snap.block.toLocaleString('en-US')} (${day(now)}). Swaps inside the pool, ${snap.swaps.toLocaleString('en-US')} of them, are left out because no person is on the other side. Addresses are replaced by numbers in the file this page loads. The script that collects it is in the repository.`;
  livePool(snap).then((l) => { $('live').textContent = `Live from BNB Chain: the pool holds ${l.held.map(([s, n]) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${s}`).join(' and ')}. ${plural(l.newNotes, 'private note')} added since the counts above were made.`; }).catch(() => { $('live').textContent = 'The BNB Chain node did not answer, so there is no live reading right now.'; });
}

// ---------------------------------------------------------------- pay addresses

const PARTS = [
  ['authorityPublicKey', 'Authority', 'Checks that a spend was approved by the owner.'],
  ['discoveryPublicKey', 'Discovery', 'Lets the owner find payments meant for them.'],
  ['encryptionPublicKey', 'Encryption', 'Seals the details of a payment, so only the owner can read them.'],
  ['nullifierKeyCommitment', 'Nullifier commitment', 'Makes sure a note is spent once, without showing which note.'],
];
async function readAddress() {
  const text = $('addr').value.trim(), out = $('parts');
  if (!text) { out.replaceChildren(); return; }
  const { decodePayAddress, isValidPayAddress } = await import('@anomaorg/anoma-app-sdk');
  if (!isValidPayAddress(text)) { out.replaceChildren(el('p', { className: 'bad', textContent: 'This is not a Pay Address. A letter is wrong or missing. The checksum caught it, so no money would be sent.' })); return; }
  const keys = decodePayAddress(text), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  out.replaceChildren(el('dl', {}, ...PARTS.map(([k, name, what]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: what }), el('dd', { textContent: `${hex(keys[k]).slice(0, 34)}…` })))),
    el('p', { textContent: 'None of this is on the chain when you are paid. But it never changes. Two people you give it to can compare and see that it is the same person.' }));
}
$('addr').oninput = readAddress;
$('sample').onclick = async () => {
  const { encodePayAddress } = await import('@anomaorg/anoma-app-sdk');
  const bytes = (n, head) => { const b = crypto.getRandomValues(new Uint8Array(n)); if (head) b[0] = 2; return b; };
  $('addr').value = encodePayAddress({ authorityPublicKey: bytes(33, true), discoveryPublicKey: bytes(33, true), encryptionPublicKey: bytes(33, true), nullifierKeyCommitment: bytes(32) });
  readAddress();
};
$('typo').onclick = () => { const v = $('addr').value; if (!v) return; const i = 60 % v.length; $('addr').value = v.slice(0, i) + (v[i] === 'A' ? 'B' : 'A') + v.slice(i + 1); readAddress(); };

$('plan').oninput = () => count(false);
$('token').onchange = () => count();
$('plan').onsubmit = (e) => e.preventDefault();
let width = innerWidth; addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; lastField = ''; count(false); } });
count(); pool();
