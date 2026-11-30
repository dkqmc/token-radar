# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dkqmc/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dkqmc/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads one sealed DefiLlama snapshot, fits a value model on the protocols whose
token already trades, tests it on the half it never saw, and answers two questions about every protocol
still waiting on a token — what would a launch be worth, and how likely is one — then prices the farm
plan that gets a reader in.

## Two questions, kept apart

**What would it be worth?** The 128 protocols in the snapshot whose token already trades carry both TVL
and market cap, so they are a labelled sample. `lib/model.ts` fits `ln(market cap)` on `ln(TVL)` over a
deterministic half of them and scores the other half: r = 0.38 in sample, **r = 0.47 held out**, median
error ×3.5. The 90% band is the empirical 5th to 95th percentile of market cap over TVL, ×0.01 to ×12.

**Will there be one?** A base rate read off the same file, not a prediction: the share of protocols in
the same category and in the same TVL band that already record a token, each shrunk toward the whole
file's rate with 8 pseudo-observations so a three-protocol category cannot claim certainty. Dexs
launches far more often (74%) than risk curators (13%); P(launch) across the board runs 59% to 90%.

**Expected = value × P(launch)**, and net per hour divides the reader's own share of it — a launch
allocation goes to depositors in proportion to what they hold — net of gas, by the hours the plan costs.

## What did not survive the test

Three other fields were tested the same way and **dropped**: seven-day growth (r = −0.15), the age
without a token (r = −0.00) and the number of chains (r = −0.02). They stay on every row as context and
are weighted nowhere. A term that cannot be shown to predict anything is a guess wearing a formula, and
the page says so in a table the reader can check.

## What it writes

- `board.json` — the ranked board: rank, value if launched, 90% band, P(launch), expected, net per hour,
  and six farm steps per protocol, each with its cost and its time;
- `data.js` — the same rows as the page's data script, beside the dashboard;
- `dashboard/` and `screenshots/` — copied through;
- `dossier.json` — written by `buildDossier` from `vendor/makefun-board.ts`.

## The dashboard

A static page, no framework and no network. It shows the fit and its held-out score, the table of which
fields survived, the two questions side by side, an integrity strip counting what the run covered, the
board with search, category, chain and watchlist filters plus eight sort keys, a detail view per protocol
(P(launch) from both halves, then the value line by line, above its farm plan), the live-token protocols
kept apart with their TVL over market cap, and how every plan is built.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22.18 or later, standard library only, nothing to install.

## Licence

MIT. See `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
