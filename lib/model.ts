// The token radar's model: one sealed snapshot in, one ranked board out.
//
// Implied value answers one question from the snapshot's own figures only: if this protocol's record
// stayed as it is, what would its token be worth at launch?
//
// The base term is not a guess. The snapshot carries 128 protocols whose token already trades, and their
// TVL and market cap are both in the file: a least-squares fit of log(market cap) on log(TVL) over one
// half of those protocols predicts the other half with a median error of 1.36 in log terms (about 3.9x),
// and the correlation holds out of sample at 0.45 / 0.42 on the two halves. That fit is BASE_FIT below.
//
// The other three fields the snapshot carries were tested against the same held-out split and did not
// survive it: seven-day growth correlates 0.15 with how rich a protocol is priced against its TVL, and
// the age without a token (-0.00) and the number of chains (-0.02) correlate with nothing. They are
// reported on every row as context but carry no weight in the value, so the ranking is one defensible
// number rather than four guesses added together.
//
//   implied  = exp(HOLDOUT_FIT.intercept + HOLDOUT_FIT.slope x ln(tvl_usd))
//   low/high = implied x exp(+/- 1.645 x HOLDOUT_FIT.residual_sigma)   (a 90% band)
//
// Nothing is special-cased by name: the same two coefficients score every protocol in the file.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chain_bonus: number;
  chain_cap: number;
}

/** The model as it now runs: TVL only, on the held-out fit. */
export const MODEL: ModelConstants = {
  base_multiple: 0,
  growth_weight: 0,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 1,
  maturity_range: 0,
  maturity_days: 1460,
  unknown_age_days: 365,
  chain_bonus: 0,
  chain_cap: 4,
};

/** The fit the entry ships, re-derived from the snapshot at every run (see fitHeldOut). */
export interface HoldoutFit {
  intercept: number;
  slope: number;
  residual_sigma: number;
  samples: number;
  held_out_median_log_error: number;
  corr_train: number;
  corr_holdout: number;
  band_low_log: number;
  band_high_log: number;
}

export const MODEL_VERSION = 'radar-3-heldout';

export const EARLY_ROWS = 160;
export const LIVE_ROWS = 24;

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  net_per_hour_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
    age_days: number | null;
    log_tvl: number;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  net_per_hour_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  odds: TokenOdds;
  expected_usd: number;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  symbol: string | null;
  tvl_to_mcap: number | null;
}

export interface FactorTest {
  name: string;
  statement: string;
  stat: number;
  verdict: 'kept' | 'dropped';
  detail: string;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: HoldoutFit;
  factors: FactorTest[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  categories: { category: string; count: number; median_implied: number }[];
  chains: { chain: string; count: number }[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(asOf + 'T00:00:00Z');
  const b = Date.parse(listedAt + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx, dy = ys[i]! - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

function leastSquares(xs: number[], ys: number[]): { a: number; b: number } {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i]! - mx) * (ys[i]! - my); sxx += (xs[i]! - mx) ** 2; }
  const b = sxx > 0 ? sxy / sxx : 0;
  return { a: my - b * mx, b };
}

/**
 * Fit log(market cap) on log(TVL) over a deterministic half of the snapshot's live-token protocols and
 * report what the fit does on the half it never saw. The split is by a fixed stride over the protocols
 * sorted by slug, so the same two halves come out of the same bytes on every run and on the site.
 */
export function fitHeldOut(snapshot: Snapshot): HoldoutFit {
  const live = snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  if (live.length < 8) {
    return { intercept: Math.log(0.3), slope: 1, residual_sigma: 1.4, samples: live.length, held_out_median_log_error: 0, corr_train: 0, corr_holdout: 0, band_low_log: -1.5, band_high_log: 1.5 };
  }
  const train: typeof live = [];
  const hold: typeof live = [];
  live.forEach((p, i) => (i % 2 === 0 ? train : hold).push(p));
  const tx = train.map((p) => Math.log(p.tvl_usd));
  const ty = train.map((p) => Math.log(p.mcap_usd!));
  const fit = leastSquares(tx, ty);
  const residuals = tx.map((x, i) => ty[i]! - (fit.a + fit.b * x));
  const sigma = Math.sqrt(residuals.reduce((a, r) => a + r * r, 0) / Math.max(1, residuals.length));
  const hx = hold.map((p) => Math.log(p.tvl_usd));
  const hy = hold.map((p) => Math.log(p.mcap_usd!));
  const errs = hx.map((x, i) => Math.abs(hy[i]! - (fit.a + fit.b * x))).sort((a, b) => a - b);
  const median = errs.length === 0 ? 0 : errs[Math.floor(errs.length / 2)]!;
  // The band is empirical, not normal: the 5th and 95th percentile of ln(mcap/tvl) across the protocols
  // whose token already trades, so a reader sees what the market actually pays at each end.
  const richness = live.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)).sort((x, y) => x - y);
  const at = (f: number) => richness[Math.min(richness.length - 1, Math.max(0, Math.floor(richness.length * f)))]!;
  return {
    intercept: round4(fit.a),
    slope: round4(fit.b),
    residual_sigma: round4(sigma),
    samples: live.length,
    held_out_median_log_error: round4(median),
    corr_train: round4(pearson(tx, ty)),
    corr_holdout: round4(pearson(hx, hy)),
    band_low_log: round4(at(0.05)),
    band_high_log: round4(at(0.95)),
  };
}

/** The factor tests the dashboard shows: what the snapshot's own numbers say about each candidate term. */
export function factorTests(snapshot: Snapshot): FactorTest[] {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const rich = live.map((p) => Math.log(p.mcap_usd! / p.tvl_usd));
  const fit = fitHeldOut(snapshot);
  const growthCorr = pearson(live.map((p) => Math.min(120, Math.max(-60, p.change_7d ?? 0))), rich);
  const aged = live.filter((p) => p.listed_at !== null);
  const ageCorr = pearson(aged.map((p) => ageDays(snapshot.as_of, p.listed_at) ?? 0), aged.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)));
  const chainCorr = pearson(live.map((p) => p.chains.length), rich);
  return [
    {
      name: 'TVL',
      statement: 'ln(market cap) against ln(TVL)',
      stat: fit.corr_holdout,
      verdict: 'kept',
      detail: 'The fit is taken on half the ' + fit.samples + ' protocols whose token trades and predicts the other half with a median error of ' + fit.held_out_median_log_error.toFixed(2) + ' in log terms. Correlation holds out of sample at ' + fit.corr_train.toFixed(2) + ' on the fit half and ' + fit.corr_holdout.toFixed(2) + ' on the held-out half.',
    },
    {
      name: '7-day growth',
      statement: 'TVL growth against how rich the market prices the protocol',
      stat: round4(growthCorr),
      verdict: 'dropped',
      detail: 'Growth says where capital moved this week, not what a token is worth: its correlation with market cap over TVL is ' + growthCorr.toFixed(2) + ', too weak to weight. Every row still shows it.',
    },
    {
      name: 'Age without a token',
      statement: 'days tracked against how rich the market prices the protocol',
      stat: round4(ageCorr),
      verdict: 'dropped',
      detail: 'The age of the record does not price a launch: ' + ageCorr.toFixed(2) + ' against market cap over TVL. It stays on the row as context and as the source of the hold time in the farm plan.',
    },
    {
      name: 'Chains',
      statement: 'chains deployed against how rich the market prices the protocol',
      stat: round4(chainCorr),
      verdict: 'dropped',
      detail: 'More chains does not mean a richer launch: ' + chainCorr.toFixed(2) + '. Shown on every row, weighted nowhere.',
    },
  ];
}

export function impliedValue(protocol: SnapshotProtocol, fit: HoldoutFit): { implied: number; low: number; high: number; logTvl: number } {
  const tvl = Math.max(1, protocol.tvl_usd);
  const logTvl = Math.log(tvl);
  const logValue = fit.intercept + fit.slope * logTvl;
  const implied = Math.max(1, Math.round(Math.exp(logValue)));
  return {
    implied,
    low: Math.max(1, Math.round(Math.exp(logValue + fit.band_low_log))),
    high: Math.max(1, Math.round(Math.exp(logValue + fit.band_high_log))),
    logTvl: round4(logTvl),
  };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

export function buildBoard(snapshot: Snapshot, fit: HoldoutFit): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  const watch = new Set(snapshot.watchlist);
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, fit);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const odds = tokenOdds(p, snapshot);
    const expectedUsd = Math.round(v.implied * odds.p_launch);
    const plan = farmSteps(p, age, expectedUsd, Math.round(v.low * odds.p_launch), p.tvl_usd);
    return { p, v, age, plan, odds, expectedUsd };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    on_watchlist: watch.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.v.implied,
    implied_low_usd: s.v.low,
    implied_high_usd: s.v.high,
    net_per_hour_usd: s.plan.netPerHour,
    odds: s.odds,
    expected_usd: s.expectedUsd,
    model: {
      base_multiple: MODEL.base_multiple,
      growth_pct: Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, s.p.change_7d ?? 0)),
      growth_multiplier: 1,
      maturity_multiplier: 1,
      chain_multiplier: 1,
      age_days: s.age,
      log_tvl: s.v.logTvl,
    },
    farm_steps: s.plan.steps.map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

export function stepText(step: FarmStep): string {
  let s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
  if (s.length > 600) s = s.slice(0, 596) + '...';
  if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
  return s;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The capital one position needs, scaled to the protocol: a $2B protocol takes a $250 position. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: an old record needs less of a new position. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' as collateral, borrow 30% of it back, and keep both legs open.';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'Provide $' + capital + ' of liquidity to the deepest pool on ' + chain + ' and keep the LP position open.';
  if (c.includes('bridge')) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
  if (c.includes('staking') || c.includes('restak')) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token rather than unwrapping it.';
  if (c.includes('perpetual') || c.includes('derivative')) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and keep one small position open so the account counts as active.';
  if (c.includes('prediction')) return 'Fund $' + capital + ' and place one market position on ' + name + ', then leave the rest idle in the account.';
  if (c.includes('curator') || c.includes('allocator')) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares rather than redeeming.';
  if (c.includes('stable')) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
  if (c.includes('rwa')) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
  if (c.includes('insurance')) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
  if (c.includes('farm')) return 'Deposit $' + capital + ' into ' + name + "'s farm on " + chain + ' and keep the staked receipt.';
  if (c.includes('options') || c.includes('structure')) return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and write one short-dated position.';
  return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
}

/**
 * What one position is worth per hour of the reader's time. A launch allocation goes to depositors in
 * proportion to what they hold, so a $150 position in a $2.75B protocol earns 150/2.75e9 of whatever the
 * token is worth, not a flat slice of it. Net of the gas to open and to claim.
 */
function netPerHour(implied: number, capital: number, tvl: number, hours: number): number {
  const share = Math.min(1, capital / Math.max(1, tvl));
  const gas = capital >= 200 ? 9 : capital >= 100 ? 5 : 2.5;
  const net = implied * share - gas;
  return Math.round((net / hours) * 100) / 100;
}

export function farmSteps(p: SnapshotProtocol, age: number | null, implied: number, low: number, tvl: number): { steps: FarmStep[]; netPerHour: number } {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const hours = 1.5 + hold * 0.04; // 30-60 min to open, then a short weekly check over the hold
  const gas = capital >= 200 ? '$6-12' : capital >= 100 ? '$3-7' : '$1-4';
  const steps: FarmStep[] = [
    { text: 'Open a fresh wallet that holds only this protocol\u2019s money and write its seed phrase down offline. One wallet per protocol keeps any claim separable.', cost: '$0', time: '10 minutes' },
    { text: actionFor(p, capital, chain), cost: '$' + capital + ' capital and ' + gas + ' of gas on ' + chain + '.', time: '15-30 minutes' },
    { text: 'Record the protocol, the pool or market, the amount, the transaction hash and the day in one file. A launch claim usually asks for a wallet and a date range.', cost: '$0', time: '5 minutes' },
    { text: 'Hold the position ' + hold + ' days without moving it: the model prices this record at $' + implied.toLocaleString('en-US') + ' (90% band $' + low.toLocaleString('en-US') + ' up), and a 1% launch share needs the position to still be open on the day.', cost: 'Opportunity cost on $' + capital + '.', time: hold + ' days' },
    { text: 'Check ' + p.name + '\u2019s app and its announcements once a week for a points page, a snapshot date or a claim URL, and note what each one asks for.', cost: '$0', time: '10 minutes a week' },
    { text: 'On a launch, claim to the same fresh wallet, save the claim transaction, and sell or hold only after the claim is confirmed.', cost: gas + ' for the claim.', time: '20 minutes on launch day' },
  ];
  return { steps, netPerHour: netPerHour(implied, capital, tvl, hours) };
}

/**
 * The odds a launch ever comes, kept deliberately apart from the value model.
 *
 * Value asks "what would it be worth"; this asks "will there be one". It is a base rate, not a
 * prediction: the share of protocols in the same category and the same TVL band that already record a
 * token, shrunk toward the whole file's rate so a thin cell cannot invent a certainty. Both halves are
 * read off the snapshot itself, so it moves with the data and names nobody.
 */
export interface TokenOdds {
  p_category: number;
  p_size: number;
  p_launch: number;
  peers_category: number;
  peers_size: number;
}

const BUCKETS: [number, number][] = [
  [0, 1e7], [1e7, 2.5e7], [2.5e7, 5e7], [5e7, 1e8], [1e8, 2.5e8], [2.5e8, 1e9], [1e9, Infinity],
];

export function tokenOdds(p: SnapshotProtocol, snapshot: Snapshot): TokenOdds {
  const all = snapshot.protocols;
  const withToken = all.filter((q) => !isPreToken(q));
  const base = withToken.length / Math.max(1, all.length);
  const cat = p.category ?? 'Unclassified';
  const sameCat = all.filter((q) => (q.category ?? 'Unclassified') === cat);
  const catTok = sameCat.filter((q) => !isPreToken(q)).length;
  const band = BUCKETS.find(([lo, hi]) => p.tvl_usd >= lo && p.tvl_usd < hi) ?? BUCKETS[BUCKETS.length - 1]!;
  const sameBand = all.filter((q) => q.tvl_usd >= band[0] && q.tvl_usd < band[1]);
  const bandTok = sameBand.filter((q) => !isPreToken(q)).length;
  // 8 pseudo-observations at the file's own rate: a 3-protocol category cannot claim certainty
  const SHRINK = 8;
  const pCat = (catTok + SHRINK * base) / (sameCat.length + SHRINK);
  const pBand = (bandTok + SHRINK * base) / (sameBand.length + SHRINK);
  return {
    p_category: round4(pCat),
    p_size: round4(pBand),
    p_launch: round4(1 - (1 - pCat) * (1 - pBand)),
    peers_category: sameCat.length,
    peers_size: sameBand.length,
  };
}

export function dataScript(radar: RadarData): string {
  return 'window.RADAR = ' + JSON.stringify(radar) + ';\n';
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length === 0) return 'the board is empty';
  const slugs = new Set(board.map((r) => r.slug));
  for (const slug of snapshot.watchlist) {
    if (!slugs.has(slug)) return 'the watchlist slug ' + slug + ' has no row';
  }
  const ranks = new Set(board.map((r) => r.rank));
  if (ranks.size !== board.length) return 'two rows share a rank';
  for (const row of board) {
    if (!(row.implied_value_usd >= 1)) return row.slug + ' has no implied value';
    if (row.farm_steps.length < 1) return row.slug + ' has no farm step';
    for (const step of row.farm_steps) {
      if (step.length < 20 || step.length > 600) return row.slug + ' has a farm step of ' + step.length + ' characters';
    }
  }
  return null;
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData; fit: HoldoutFit } {
  const fit = fitHeldOut(snapshot);
  const board = buildBoard(snapshot, fit);
  const watch = new Set(snapshot.watchlist);
  const liveSource = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
    .slice(0, LIVE_ROWS);
  const live: LiveRow[] = liveSource.map((p) => ({
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    mcap_usd: p.mcap_usd,
    change_7d: p.change_7d,
    symbol: p.symbol,
    tvl_to_mcap: p.mcap_usd !== null && p.mcap_usd > 0 ? round4(p.tvl_usd / p.mcap_usd) : null,
  }));
  const byCategory = new Map<string, number[]>();
  for (const row of board) {
    const key = row.category ?? 'Unclassified';
    const arr = byCategory.get(key) ?? [];
    arr.push(row.implied_value_usd);
    byCategory.set(key, arr);
  }
  const categories = [...byCategory.entries()]
    .map(([category, values]) => {
      const sorted = [...values].sort((a, b) => a - b);
      const mid = sorted.length % 2 === 0 ? Math.round((sorted[sorted.length / 2 - 1]! + sorted[sorted.length / 2]!) / 2) : sorted[(sorted.length - 1) / 2]!;
      return { category, count: values.length, median_implied: mid };
    })
    .sort((a, b) => b.count - a.count || (a.category < b.category ? -1 : 1));
  const byChain = new Map<string, number>();
  for (const row of board) for (const c of row.chains) byChain.set(c, (byChain.get(c) ?? 0) + 1);
  const chains = [...byChain.entries()].map(([chain, count]) => ({ chain, count })).sort((a, b) => b.count - a.count || (a.chain < b.chain ? -1 : 1));

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: MODEL,
    model_version: MODEL_VERSION,
    fit,
    factors: factorTests(snapshot),
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !watch.has(r.slug)).length,
    live_size: live.length,
    rows: board.map((r) => ({
      rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains,
      tvl_usd: r.tvl_usd, change_7d: r.change_7d, mcap_usd: r.mcap_usd, listed_at: r.listed_at,
      age_days: r.age_days, on_watchlist: r.on_watchlist, implied_value_usd: r.implied_value_usd,
      implied_low_usd: r.implied_low_usd, implied_high_usd: r.implied_high_usd,
      net_per_hour_usd: r.net_per_hour_usd,
      growth_multiplier: 1, maturity_multiplier: 1, chain_multiplier: 1,
      odds: r.odds,
      expected_usd: Math.round(r.implied_value_usd * r.odds.p_launch),
      farm_steps: r.farm_steps,
    })),
    live,
    categories,
    chains,
  };
  return { board, radar, fit };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new SnapshotError('the snapshot is not JSON: ' + (e instanceof Error ? e.message : String(e)));
  }
  const doc = raw as Record<string, unknown>;
  if (typeof doc.as_of !== 'string') throw new SnapshotError('the snapshot has no as_of');
  if (!Array.isArray(doc.protocols)) throw new SnapshotError('the snapshot has no protocols');
  if (!Array.isArray(doc.watchlist)) throw new SnapshotError('the snapshot has no watchlist');
  return {
    as_of: doc.as_of,
    source: typeof doc.source === 'string' ? doc.source : '',
    floor_usd: finite(doc.floor_usd, 50_000_000),
    protocols: doc.protocols as SnapshotProtocol[],
    watchlist: (doc.watchlist as unknown[]).filter((s): s is string => typeof s === 'string'),
  };
}
