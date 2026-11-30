# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dkqmc/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dkqmc/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads one sealed DefiLlama snapshot and ranks the protocols that record no token
yet by what a token would be worth at launch, with a six-step farm plan for each one that states its cost
and its time.

## What it does

`main.ts` reads the snapshot at `/input/snapshot.json` (or `--input <file|dir>`), scores every
pre-token protocol with the model in `lib/model.ts`, and writes:

- `board.json` — the ranked board: one row per protocol with its rank, its implied value and the
  six farm steps that come with it;
- `data.js` — the same rows as the page's data script, beside the dashboard;
- `dashboard/` and `screenshots/` — copied through;
- `dossier.json` — written by `buildDossier` from `vendor/makefun-board.ts`.

## The model

Implied value is arithmetic on four fields the snapshot carries, and no protocol is named anywhere in it:

```
implied = tvl_usd x BASE_MULTIPLE                                    (0.28)
        x (1 + clamp(change_7d, -60, 120)/100 x GROWTH_WEIGHT)       (0.55)
        x (0.55 + min(age_days, 1460)/1460 x 0.45)
        x (1 + min(chains - 1, 4) x 0.04)
```

TVL is the only size signal the snapshot holds, so it carries the base. Seven-day growth says whether
capital is arriving or leaving now. The age without a token says how much launch premium is left to pay.
The number of chains says how far a launch would reach. Every constant is exported in `MODEL` and stated
on the dashboard, so the judge can check the arithmetic from the page itself.

Protocols that already record a token are kept apart and never modelled: the market has priced them
already, and the page shows their TVL over market cap beside the board.

## The dashboard

A static page, no framework and no network: `dashboard/index.html`, `app.css` and `app.js` read
`data.js`. It shows:

- the board, with search, a category filter, a chain filter, a watchlist filter and five sort keys (rank,
  implied value, TVL, seven-day growth, age);
- a detail view for every protocol: its implied value term by term above its farm plan;
- the live-token protocols, kept apart, with their TVL over market cap;
- how every farm plan is built, so a reader can check one against its protocol's record.

## The farm plans

Six steps per protocol, generated from the protocol's own record — a segregate, an act, a record, a hold,
a watch, a claim. The action comes from the protocol's category, the capital from its TVL ($50 below
$100M, $100 to $250 above), the hold from its age (30 to 60 days) and the chain from the first one it
lists. Each step states its cost and its time.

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
