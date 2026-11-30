# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dkqmc/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dkqmc/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads one sealed DefiLlama snapshot, fits a value model on the protocols whose
token already trades, tests it on the half it never saw, and ranks the protocols still waiting on a token
by what a launch would be worth — with a farm plan for each one that states its cost, its time and its
net return per hour of the reader's work.

## The model, fitted and then tested

The snapshot carries 128 protocols whose token already trades, with TVL and market cap both in the file.
That is a labelled sample. `lib/model.ts` fits `ln(market cap)` on `ln(TVL)` over a deterministic half of
it, then scores the other half:

| | |
| --- | --- |
| Fit half | r = 0.38 |
| Held-out half | r = 0.47 (it holds, slightly stronger out of sample) |
| Held-out error | median ×3.5 multiplicative |
| 90% band | the 5th to 95th percentile of market cap over TVL, ×0.01 to ×12 |

```
implied = exp(intercept + slope × ln(TVL))
```

Three other fields the snapshot carries were tested against the same held-out split and **did not
survive it**: seven-day growth (r = −0.15), the age without a token (r = −0.00) and the number of chains
(r = −0.02). They stay on every row as context and are weighted nowhere — a term that cannot be shown to
predict anything is a guess wearing a formula. The coefficients are re-derived from the snapshot at every
run, never hardcoded, and no protocol is special-cased by name.

## The farm plans

Six steps per protocol, generated from the protocol's own record. Each states its cost and its time, and
the row carries the net return per hour of the reader's work: a launch allocation goes to depositors in
proportion to what they hold, so a $150 position in a $2.75B protocol earns 1/18,000,000 of the token's
value, less the gas to open and to claim. Some rows come out negative, and say so.

## What it writes

- `board.json` — the ranked board: rank, implied value, its 90% band, net per hour, and the six farm
  steps per protocol;
- `data.js` — the same rows as the page's data script, beside the dashboard;
- `dashboard/` and `screenshots/` — copied through;
- `dossier.json` — written by `buildDossier` from `vendor/makefun-board.ts`.

## The dashboard

A static page, no framework and no network. It shows the fit and its held-out score, the table of which
fields survived the test, the board with search, category, chain and watchlist filters plus seven sort
keys, a detail view per protocol (its value line by line above its farm plan), the live-token protocols
kept apart with their TVL over market cap, and how every plan is built.

## Run it

```shsh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22.18 or later, standard library only, nothing to install.

## Licence

MIT. See `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
