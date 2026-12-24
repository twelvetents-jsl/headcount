# Headcount

**How many people are you hiding among?** Headcount counts the crowd behind an AnomaPay withdrawal on BNB Chain, before you make it.

Try it: https://twelvetents-jsl.github.io/headcount/. No wallet, no address, no key. Nothing you type leaves the page.

![The opening screen: 103 people, 3 still fit](docs/count.png)

## Definition

A shielded pool does not make you invisible. It mixes you with everybody else who used it. The protection is the number of people a watcher cannot tell apart from you.

> The **headcount** of a withdrawal is the number of different depositing addresses that a watcher, using public data alone, cannot rule out.

One means the watcher has a name. Cryptographers call this an anonymity set.

## Principle

AnomaPay hides payments inside its pool. Money going in and money coming out are ordinary public transfers, each with an address, a token and an amount. A watcher starts there and asks five questions, in this order.

| | Question | What it rests on |
| --- | --- | --- |
| 1 | Who put this token in before the money came out? | Arithmetic |
| 2 | Who put in enough to cover it? | Arithmetic |
| 3 | Who put in exactly this much, or this much plus the usual fee? | Habit |
| 4 | Who put money in during the last day? | Habit |
| 5 | Was the money sent to an address that had put money in? | Habit |

Each question keeps only the people who fit. A question that would leave nobody is skipped, because the watcher has learned that it does not apply.

## What the pool looks like today

Counted from every deposit and withdrawal on record up to block 141,113,713 (23 December 2026), for the five tokens that more than one address has put in. That is 543 of 548 withdrawals. In the other tokens there is nobody to hide among.

| | Withdrawals with one person left |
| --- | --- |
| Questions 1 and 2 only | 21 of 543 (4%) |
| All five questions | 245 of 543 (45%) |

The distance between those rows is made of habits: exact amounts, quick exits and reused addresses. The pool cannot fix them, but the person using it can, if somebody shows them the number first. That is why this page exists.

The page shows totals only. It never says which withdrawal, and the data file it loads has numbers in place of addresses. That keeps names out of the page. It does not make the data secret, because the chain itself is public.

## Use

**On the page.** Say what you put in, when, and what you plan to take out. You get the headcount, how many people each question rules out, and smaller amounts that would hide you better. Suggestions stay below three quarters of your plan, since 99 out after 100 in still looks like a match.

**On the command line.** Node 22.17 or newer, nothing to install.

```
$ node bin/headcount.mjs --token USDC --in 100 --days 3 --out 37
$ node bin/headcount.mjs --token USDC --in 100 --days 3 --out 37 --same --json
$ node bin/headcount.mjs pool
```

**In a wallet.** One function, no dependencies. A wallet could call it on its own withdrawal screen.

```js
import { headcount } from './src/headcount.js';
const { count, left, steps } = headcount(deposits, { amount: 37_000_000, time: now, to: 'elsewhere' }, { fees: [0, 30_000] });
```

`deposits` is a list of `{ who, amount, time }`. Amounts are millionths of a token.

**Reading a Pay Address.** The page also uses `@anomaorg/anoma-app-sdk` to take a Pay Address apart into its four public values and to check its checksum. It works on public values only. It never makes, asks for or stores a private key.

## Run the page

```
cd web
npm install
npm run dev          # http://localhost:18382
npm run build        # static files in web/dist, with relative paths
```

## Verification

| Check | Result |
| --- | --- |
| `npm test` | 19 of 19. It includes 5,000 random pools counted a second way, one person at a time |
| `cd web && npm run build && CHROME=<path> npm run test:browser` | 7 of 7 in a real browser. The page and the library agree, a phone screen fits, no console errors, and only one outside server is contacted |
| `npm run collect && npm run snapshot` | Builds `data/snapshot.json` again from free public nodes. No key |

`collect` asks the AnomaPay contract how many notes it had at two blocks and skips the range when the number did not change. That is how 58 million blocks fit through a free node that hands out logs 100 blocks at a time. A full run took us about 40 minutes.

## Where the numbers come from

- `Wrapped` and `Unwrapped` events of AnomaPay's token forwarders on BNB Chain. The older pool and the current one are counted together. Their addresses are in [`src/pools.js`](src/pools.js).
- 39 swaps are left out. Money leaves and comes back in one transaction, so nobody took it out.
- The usual fees are read out of the data: amounts of up to 0.10 by which at least five withdrawals stop short of a whole number. For USDT that gives 0.01, 0.02, 0.04, 0.05 and 0.10. This is an estimate, not AnomaPay's price list.
- The page also makes three small live reads: the pool's USDT and USDC, and how many notes were added since the snapshot.

## Limits

- **It is not proof.** If you were paid inside the pool and then took the money out, every question points at the wrong person. That is the pool doing its job.
- **People are not addresses.** One person can hold several, so the true crowd may be smaller than the count.
- **A watcher may know more** than the chain shows, such as exchange records or an IP address. The count cannot see that.
- **Near misses are not counted.** Nor are several withdrawals that add up to one deposit, unless you enter what the address already took out.
- **The snapshot ages.** The page shows its date. Run `collect` and `snapshot` to refresh it.
- The same arithmetic is open to anyone who wants to look at other people. We chose to publish the count for the person making the withdrawal, and only totals for everyone else.

Headcount is an independent project. It is not made or endorsed by Anoma.

## License

MIT. `@anomaorg/anoma-app-sdk` is Apache-2.0. The font Atkinson Hyperlegible Next is under the SIL Open Font License.
