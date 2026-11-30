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
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- masthead facts ---------- */
function renderFacts() {
  const f = $('facts');
  const facts = [
    ['Rows scored', num.format(R.board_size)],
    ['Watchlist covered', num.format(R.watchlist_size) + ' / ' + num.format(R.watchlist_size)],
    ['Below the floor', num.format(R.early_size)],
    ['Already trading', num.format(R.live_size)],
    ['Snapshot', R.as_of],
  ];
  f.innerHTML = facts.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('');
  $('asof').textContent = R.as_of;
  $('boardcount').textContent = num.format(R.board_size);
  $('boardsub').textContent =
    num.format(R.watchlist_size) + ' protocols that record no token, plus ' + num.format(R.early_size) +
    ' more below the $' + Math.round(R.floor_usd / 1e6) + 'M floor, each ranked by the four-term model. The watchlist is the floor, never the ceiling.';
}

/* ---------- model terms ---------- */
function renderTerms() {
  const m = R.model;
  const terms = [
    ['Base', 'TVL × ' + m.base_multiple, 'The only size signal the snapshot holds. A protocol with a large TVL has a large product to put a token on.'],
    ['Growth', '1 + clamp(7d, ' + m.growth_floor + '%, ' + m.growth_cap + '%) × ' + m.growth_weight, 'Seven-day TVL change says whether capital is arriving now or leaving.'],
    ['Maturity', m.maturity_floor + ' + min(age, ' + m.maturity_days + ')/' + m.maturity_days + ' × ' + m.maturity_range, 'How long the protocol has run with no token: the longer the record, the more launch premium is left to pay.'],
    ['Chains', '1 + min(chains − 1, ' + m.chain_cap + ') × ' + m.chain_bonus, 'A protocol deployed across more chains reaches more capital at launch.'],
  ];
  $('m-base').textContent = m.base_multiple;
  $('terms').innerHTML = terms.map(([h, code, why]) =>
    '<div class="term"><h5>' + esc(h) + '</h5><p><code>' + esc(code) + '</code></p><p>' + esc(why) + '</p></div>').join('');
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
  const dir = sortDir;
  const key = sortKey;
  rows.sort((a, b) => {
    const pick = (r) =>
      key === 'name' ? r.name.toLowerCase()
      : key === 'category' ? (r.category ?? 'Unclassified').toLowerCase()
      : key === 'chains' ? r.chains.length
      : key === 'growth' ? (r.change_7d === null ? -1e9 : r.change_7d)
      : key === 'age' ? (r.age_days === null ? -1 : r.age_days)
      : key === 'tvl' ? r.tvl_usd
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
    return '<tr>' +
      '<td class="num">' + r.rank + '</td>' +
      '<td class="name">' + esc(r.name) + '<span class="slug">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category ?? 'Unclassified') + '</td>' +
      '<td><span class="tag' + (r.on_watchlist ? ' watch' : '') + '">' + esc(r.chains.join(', ') || '—') + '</span></td>' +
      '<td class="num">' + usd(r.tvl_usd) + '</td>' +
      '<td class="num ' + cls + '">' + pct(r.change_7d) + '</td>' +
      '<td class="num">' + days(r.age_days) + '</td>' +
      '<td class="num"><b>' + usd(r.implied_value_usd) + '</b><span class="bar" style="width:' + Math.max(2, Math.round(r.implied_value_usd / max * 100)) + '%"></span></td>' +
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
  $('d-rank').textContent = 'Rank ' + row.rank + ' of ' + R.board_size + (row.on_watchlist ? ' · on the watchlist' : ' · below the floor');
  $('d-name').textContent = row.name;
  $('d-meta').textContent = (row.category ?? 'Unclassified') + ' · ' + (row.chains.join(', ') || 'chain not recorded') + ' · tracked since ' + (row.listed_at ?? 'not recorded');
  const m = R.model;
  const base = row.tvl_usd * m.base_multiple;
  const growthPct = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d ?? 0));
  const rowsCalc = [
    ['TVL', usd(row.tvl_usd)],
    ['× base multiple', String(m.base_multiple)],
    ['= base', usd(base)],
    ['7-day growth (clamped)', pct(growthPct)],
    ['× growth multiplier', row.growth_multiplier.toFixed(3)],
    ['age without a token', days(row.age_days)],
    ['× maturity multiplier', row.maturity_multiplier.toFixed(3)],
    ['chains', String(row.chains.length)],
    ['× chain multiplier', row.chain_multiplier.toFixed(3)],
  ];
  $('d-calc').innerHTML = rowsCalc.map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + esc(v) + '</td></tr>').join('') +
    '<tr class="sum"><td>Implied value</td><td>' + usd(row.implied_value_usd) + '</td></tr>';
  $('d-total').textContent = 'Round(base × growth × maturity × chains) on the snapshot of ' + R.as_of + '.';
  const steps = row.farm_steps ?? [];
  $('d-plan').innerHTML = steps.map((s) => '<li>' + esc(s) + '</li>').join('') || '<li>The plan is written by the program into board.json.</li>';
  $('d-note').textContent = 'A plan is generated from this protocol\u2019s own category, TVL, age and first chain. It is not investment advice, and the snapshot does not predict whether a token is issued.';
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
      sortKey = k; $('fsort').value = k;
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

renderFacts();
renderTerms();
fillSelects();
wire();
renderLive();
renderBoard();
