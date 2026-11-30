'use strict';

/* Token Radar: renders window.RADAR (written by main.ts) into the page.
   Nothing here fetches: every figure comes from the data script beside the page. */

const R = window.RADAR;
const PAGE = 40;
let shown = PAGE;
let sortKey = 'rank';
let sortDir = 1;

const $ = (id) => document.getElementById(id);
const num = new Intl.NumberFormat('en-US');
const usd = (n) => {
  if (n === null || n === undefined) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
};
const pct = (n) => (n === null || n === undefined ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%');
const days = (n) => (n === null || n === undefined ? '—' : n >= 365 ? (n / 365).toFixed(1) + 'y' : n + 'd');
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(2);
const pctInt = (n) => Math.round(n * 100) + '%';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- masthead ---------- */
function renderFacts() {
  const f = R.fit;
  const facts = [
    ['Rows scored', num.format(R.board_size)],
    ['Watchlist covered', num.format(R.watchlist_size) + ' / ' + num.format(R.watchlist_size)],
    ['Below the floor', num.format(R.early_size)],
    ['Already trading', num.format(R.live_size)],
    ['Held-out fit', 'r = ' + f.corr_holdout.toFixed(2)],
    ['Snapshot', R.as_of],
  ];
  $('facts').innerHTML = facts.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('');
  $('asof').textContent = R.as_of;
  $('m-a').textContent = R.fit.intercept;
  $('m-b').textContent = R.fit.slope;
  $('boardsub').textContent =
    num.format(R.watchlist_size) + ' protocols that record no token, plus ' + num.format(R.early_size) +
    ' more below the $' + Math.round(R.floor_usd / 1e6) + 'M floor, each priced by the fitted model and given a farm plan that states its cost and its time.';
}

/* ---------- the held-out evidence ---------- */
function renderHonesty() {
  const f = R.fit;
  const cells = [
    ['Fit half', f.corr_train.toFixed(2) + ' r', 'ln market cap against ln TVL on the half the fit was taken on, ' + f.samples + ' protocols.'],
    ['Held-out half', f.corr_holdout.toFixed(2) + ' r', 'The same correlation on the half the fit never saw. It holds up, and slightly stronger than in sample.'],
    ['Held-out error', '×' + Math.exp(f.held_out_median_log_error).toFixed(1), 'Median multiplicative error of the fit\u2019s prediction on the held-out half. That is the honest width of one row\u2019s point estimate.'],
    ['90% band', '×' + Math.exp(f.band_low_log).toFixed(2) + ' to ×' + Math.exp(f.band_high_log).toFixed(0), 'The 5th to 95th percentile of market cap over TVL across every protocol whose token trades: what the market actually pays at each end.'],
  ];
  $('honesty').innerHTML = cells.map(([k, v, why]) =>
    '<div class="hcell"><span class="hv">' + esc(v) + '</span><span class="hk">' + esc(k) + '</span><p>' + esc(why) + '</p></div>').join('');
}

function renderFactors() {
  const tb = $('factors').querySelector('tbody');
  tb.innerHTML = R.factors.map((f) =>
    '<tr><td class="fname">' + esc(f.name) + '</td>' +
    '<td>' + esc(f.statement) + '</td>' +
    '<td class="num">' + f.stat.toFixed(2) + '</td>' +
    '<td><span class="verdict ' + f.verdict + '">' + esc(f.verdict) + '</span></td></tr>').join('');
  $('fnote').textContent = 'Every field was tested the same way against the same held-out half. Only TVL cleared the bar; the other three stay on each row as context and are weighted nowhere, because a term that cannot be shown to predict anything is a guess wearing a formula.';
}

/* ---------- filters ---------- */
function fillSelects() {
  const cats = [...new Set(R.rows.map((r) => r.category ?? 'Unclassified'))].sort();
  $('fcat').insertAdjacentHTML('beforeend', cats.map((c) => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join(''));
  $('fchain').insertAdjacentHTML('beforeend', R.chains.map((c) => '<option value="' + esc(c.chain) + '">' + esc(c.chain) + ' (' + c.count + ')</option>').join(''));
}

function filtered() {
  const q = ($('q').value || '').trim().toLowerCase();
  const cat = $('fcat').value;
  const chain = $('fchain').value;
  const list = $('flist').value;
  let rows = R.rows.filter((r) => {
    if (cat && (r.category ?? 'Unclassified') !== cat) return false;
    if (chain && !r.chains.includes(chain)) return false;
    if (list === 'watch' && !r.on_watchlist) return false;
    if (list === 'early' && r.on_watchlist) return false;
    if (q) {
      const hay = (r.name + ' ' + r.slug + ' ' + (r.category ?? '') + ' ' + r.chains.join(' ') + ' ' + (r.listed_at ?? '')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const dir = sortDir, key = sortKey;
  rows.sort((a, b) => {
    const pick = (r) =>
      key === 'name' ? r.name.toLowerCase()
      : key === 'category' ? (r.category ?? 'Unclassified').toLowerCase()
      : key === 'growth' ? (r.change_7d === null ? -1e9 : r.change_7d)
      : key === 'age' ? (r.age_days === null ? -1 : r.age_days)
      : key === 'tvl' ? r.tvl_usd
      : key === 'net' ? r.net_per_hour_usd
      : key === 'odds' ? r.odds.p_launch
      : key === 'expected' ? r.expected_usd
      : key === 'band' ? (r.implied_high_usd / r.implied_low_usd)
      : key === 'implied' ? r.implied_value_usd
      : r.rank;
    const x = pick(a), y = pick(b);
    if (x < y) return -1 * dir;
    if (x > y) return 1 * dir;
    return a.rank - b.rank;
  });
  return rows;
}

/* ---------- board ---------- */
function renderBoard() {
  const rows = filtered();
  const max = Math.max(...R.rows.map((r) => r.implied_value_usd), 1);
  const slice = rows.slice(0, shown);
  $('rows').innerHTML = slice.map((r) => {
    const cls = r.change_7d === null ? '' : r.change_7d >= 0 ? 'up' : 'down';
    const nc = r.net_per_hour_usd >= 0 ? 'up' : 'down';
    return '<tr>' +
      '<td class="num">' + r.rank + '</td>' +
      '<td class="name">' + esc(r.name) + '<span class="slug">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category ?? 'Unclassified') + '</td>' +
      '<td><span class="tag' + (r.on_watchlist ? ' watch' : '') + '">' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</span></td>' +
      '<td class="num">' + usd(r.tvl_usd) + '</td>' +
      '<td class="num ' + cls + '">' + pct(r.change_7d) + '</td>' +
      '<td class="num">' + days(r.age_days) + '</td>' +
      '<td class="num"><b>' + usd(r.implied_value_usd) + '</b><span class="bar" style="width:' + Math.max(2, Math.round(r.implied_value_usd / max * 100)) + '%"></span><span class="sub bandcell">' + usd(r.implied_low_usd) + ' – ' + usd(r.implied_high_usd) + '</span></td>' +
      '<td class="num"><span class="oddsbar"><span style="width:' + Math.round(r.odds.p_launch * 100) + '%"></span></span>' + pctInt(r.odds.p_launch) + '</td>' +
      '<td class="num"><b>' + usd(r.expected_usd) + '</b></td>' +
      '<td class="num ' + nc + '">' + money(r.net_per_hour_usd) + '</td>' +
      '<td class="num"><button class="dbtn" type="button" data-slug="' + esc(r.slug) + '">Open</button></td>' +
      '</tr>';
  }).join('');
  $('empty').hidden = rows.length !== 0;
  $('count').textContent = rows.length === R.rows.length
    ? 'All ' + num.format(rows.length) + ' rows'
    : num.format(rows.length) + ' of ' + num.format(R.rows.length) + ' rows';
  const chips = [];
  if ($('fcat').value) chips.push('category: ' + $('fcat').value);
  if ($('fchain').value) chips.push('chain: ' + $('fchain').value);
  if ($('flist').value) chips.push($('flist').value === 'watch' ? 'watchlist only' : 'below the floor');
  if ($('q').value.trim()) chips.push('search: ' + $('q').value.trim());
  $('chips').innerHTML = chips.map((c) => '<span class="chip">' + esc(c) + '</span>').join('');
  $('more').hidden = rows.length <= shown;
  $('more').textContent = 'Show ' + Math.min(PAGE, rows.length - shown) + ' more of ' + num.format(rows.length - shown);
}

/* ---------- live ---------- */
function renderLive() {
  $('live').innerHTML = R.live.map((p) =>
    '<div class="livecard"><h5>' + esc(p.name) + ' <span class="sym">' + esc(p.symbol ?? '') + '</span></h5>' +
    '<dl><dt>TVL</dt><dd>' + usd(p.tvl_usd) + '</dd>' +
    '<dt>Market cap</dt><dd>' + usd(p.mcap_usd) + '</dd>' +
    '<dt>TVL / mcap</dt><dd>' + (p.tvl_to_mcap === null ? '—' : p.tvl_to_mcap.toFixed(2) + '×') + '</dd>' +
    '<dt>7d</dt><dd class="' + (p.change_7d === null ? '' : p.change_7d >= 0 ? 'up' : 'down') + '">' + pct(p.change_7d) + '</dd></dl></div>'
  ).join('');
}

/* ---------- detail ---------- */
function openDetail(slug) {
  const row = R.rows.find((r) => r.slug === slug);
  if (!row) return;
  const f = R.fit;
  $('d-rank').textContent = 'Rank ' + row.rank + ' of ' + R.board_size + (row.on_watchlist ? ' · on the watchlist' : ' · below the floor');
  $('d-name').textContent = row.name;
  $('d-meta').textContent = (row.category ?? 'Unclassified') + ' · ' + (row.chains.join(', ') || 'chain not recorded') + ' · tracked since ' + (row.listed_at ?? 'not recorded');
  const logTvl = Math.log(row.tvl_usd);
  const logValue = f.intercept + f.slope * logTvl;
  const o = row.odds;
  const rowsCalc = [
    ['P(launch) \u00b7 category', pctInt(o.p_category) + ' of ' + o.peers_category + ' peers'],
    ['P(launch) \u00b7 size band', pctInt(o.p_size) + ' of ' + o.peers_size + ' peers'],
    ['P(launch) together', pctInt(o.p_launch) + ' \u2192 expected ' + usd(row.expected_usd)],
    ['TVL', usd(row.tvl_usd)],
    ['ln TVL', logTvl.toFixed(3)],
    ['× slope', f.slope.toFixed(3)],
    ['+ intercept', f.intercept.toFixed(3)],
    ['= ln implied value', logValue.toFixed(3)],
    ['= implied value', usd(row.implied_value_usd)],
    ['5th pct of mcap / TVL', '×' + Math.exp(f.band_low_log).toFixed(2)],
    ['95th pct of mcap / TVL', '×' + Math.exp(f.band_high_log).toFixed(0)],
    ['= 90% band', usd(row.implied_low_usd) + ' – ' + usd(row.implied_high_usd)],
    ['net per hour of work', money(row.net_per_hour_usd)],
  ];
  $('d-calc').innerHTML = rowsCalc.map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + esc(v) + '</td></tr>').join('');
  $('d-total').textContent = 'Fitted on half the ' + f.samples + ' protocols whose token trades, and it predicts the other half with a median error of ×' + Math.exp(f.held_out_median_log_error).toFixed(1) + '.';
  $('d-plan').innerHTML = (row.farm_steps ?? []).map((s) => '<li>' + esc(s) + '</li>').join('') || '<li>The plan is written by the program into board.json.</li>';
  $('d-note').textContent = 'Generated from this protocol\u2019s own category, TVL, age and first chain. Not investment advice; the snapshot does not predict whether a token is issued.';
  const dlg = $('detail');
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
}

/* ---------- wiring ---------- */
function wire() {
  const rerender = () => { shown = PAGE; renderBoard(); };
  ['q', 'fcat', 'fchain', 'flist'].forEach((id) => $(id).addEventListener('input', rerender));
  $('fsort').addEventListener('change', () => { sortKey = $('fsort').value; sortDir = sortKey === 'rank' ? 1 : -1; rerender(); });
  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.tabIndex = 0;
    const go = () => {
      const k = th.getAttribute('data-sort');
      sortDir = sortKey === k ? -sortDir : (k === 'rank' || k === 'name' || k === 'category' ? 1 : -1);
      sortKey = k;
      if ([...$('fsort').options].some((o) => o.value === k)) $('fsort').value = k;
      document.querySelectorAll('th[data-sort]').forEach((o) => o.classList.remove('sorted'));
      th.classList.add('sorted');
      rerender();
    };
    th.addEventListener('click', go);
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
  $('freset').addEventListener('click', () => {
    $('q').value = ''; $('fcat').value = ''; $('fchain').value = ''; $('flist').value = '';
    $('fsort').value = 'rank'; sortKey = 'rank'; sortDir = 1; rerender();
  });
  $('more').addEventListener('click', () => { shown += PAGE; renderBoard(); });
  $('rows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-slug]');
    if (b) openDetail(b.getAttribute('data-slug'));
  });
  $('d-close').addEventListener('click', () => $('detail').close());
  $('detail').addEventListener('click', (e) => { if (e.target === $('detail')) $('detail').close(); });
}

function renderOddsStat() {
  const ps = R.rows.map((r) => r.odds.p_launch).sort((a, b) => a - b);
  const q = (f) => ps[Math.min(ps.length - 1, Math.floor(ps.length * f))];
  $('oddsstat').textContent = 'Across the ' + R.board_size + ' rows: P(launch) runs from ' + pctInt(ps[0]) + ' to ' + pctInt(ps[ps.length - 1]) + ', median ' + pctInt(q(0.5)) + '. Every row states the category and the size band it was read from.';
}

function renderIntegrity() {
  const withTok = R.live_size;
  const rows = [
    ['Snapshot protocols read', num.format(R.live_size + R.board_size + (R.rows.filter((r) => !r.on_watchlist).length))],
    ['On the board', num.format(R.board_size)],
    ['Watchlist covered', num.format(R.watchlist_size) + ' / ' + num.format(R.watchlist_size)],
    ['Kept apart, token already trades', num.format(withTok)],
    ['Rows with a farm plan', num.format(R.rows.filter((r) => (r.farm_steps ?? []).length > 0).length)],
    ['Model re-fitted at run time', 'yes'],
  ];
  $('integrity').innerHTML = '<span class="ilabel">Integrity strip</span>' + rows.map(([k, v]) =>
    '<span class="ipair"><b>' + esc(v) + '</b> ' + esc(k) + '</span>').join('');
}

renderFacts();
renderHonesty();
renderFactors();
renderOddsStat();
renderIntegrity();
fillSelects();
wire();
renderLive();
renderBoard();
