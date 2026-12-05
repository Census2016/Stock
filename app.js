const STORAGE_KEY_WATCHLIST = 'bw_val_watchlist_v2';
const STORAGE_KEY_ACTIVE = 'bw_val_active_v2';
const STORAGE_KEY_FMP = 'bw_val_fmp_key';

let watchlist = [];
let activeTicker = 'TSE:AQN';
let state = null;

// --- Default Preset: TSE:AQN (matches user's exact Google Sheet) ---
function createDefaultAQN() {
  return {
    ticker: 'TSE:AQN',
    currency: 'CAD',
    price: 8.19,
    usdCad: 1.42405,
    currentEps: 0.52,
    currentRev: 3.62,
    ebitda: 1260000000,
    netDebt: 9340000000,
    shares: 769990872,
    fcfPerShare: 0.35,
    cfPerShare: 1.12,
    divPerShare: 0.364,
    bookPerShare: 7.94,
    buyDiscountPct: 15,
    epsForecast: [
      { year: 2026, val: 0.52, fwdPe: 14.79 },
      { year: 2027, val: 0.58 },
      { year: 2028, val: 0.64 },
      { year: 2029, val: 0.65 }
    ],
    revForecast: [
      { year: 2026, val: 3.62 },
      { year: 2027, val: 3.77 },
      { year: 2028, val: 3.94 },
      { year: 2029, val: 4.00 }
    ],
    peScenarios: {
      conservative: 12.96,
      moderate: 16.12,
      bullish: 23.61
    },
    benchmarks: {
      dcf5yr: 7.79,
      wallSt12m: 9.62,
      multiples12m: 9.62
    },
    multiples: {
      evSales: {
        label: 'EV/Sales',
        history: { 2019: null, 2020: null, 2021: 7.83, 2022: 5.39, 2023: 5.75, 2024: 5.30, 2025: 4.84, 2026: 4.46 },
        floorMult: 3.80,
        weight: 5
      },
      evEbitda: {
        label: 'EV/EBITDA',
        history: { 2019: null, 2020: null, 2021: 23.61, 2022: 16.12, 2023: 16.95, 2024: 14.90, 2025: 12.96, 2026: 12.79 },
        floorMult: 11.20,
        weight: 40
      },
      pe: {
        label: 'P/E',
        history: { 2019: null, 2020: null, 2021: 21.50, 2022: null, 2023: 17.21, 2024: null, 2025: 17.24, 2026: 15.75 },
        floorMult: 13.50,
        weight: 20
      },
      ps: {
        label: 'P/S',
        history: { 2019: null, 2020: null, 2021: 4.13, 2022: 1.70, 2023: 1.80, 2024: 1.49, 2025: 1.94, 2026: 1.71 },
        floorMult: 1.50,
        weight: 5
      },
      pcf: {
        label: 'P/CashFlow',
        history: { 2019: null, 2020: null, 2021: 58.21, 2022: 7.42, 2023: 6.81, 2024: 7.07, 2025: 7.86, 2026: 7.32 },
        floorMult: 6.20,
        weight: 30
      },
      pb: {
        label: 'Book/Share',
        history: { 2019: null, 2020: null, 2021: 10.31, 2022: 9.66, 2023: 8.99, 2024: 8.23, 2025: 7.72, 2026: 7.94 },
        floorMult: 1.00,
        weight: 0
      }
    }
  };
}

// --- Math Helpers ---
function calcMedian(arr) {
  const nums = arr.filter((v) => typeof v === 'number' && !isNaN(v) && v > 0).sort((a, b) => a - b);
  if (nums.length === 0) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 !== 0 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function fmtMoney(v) {
  if (v === null || v === undefined || isNaN(v)) return '$0.00';
  return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtNum(v, dec = 2) {
  if (v === null || v === undefined || isNaN(v)) return '--';
  return Number(v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function fmtBig(v) {
  if (!v || isNaN(v)) return '$0';
  const abs = Math.abs(v);
  if (abs >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  return fmtMoney(v);
}

function fmtPct(v, showPlus = true) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '0.00%';
  const sign = v > 0 && showPlus ? '+' : '';
  return `${sign}${v.toFixed(2)}%`;
}

// --- Core Valuation Engine ---
function computeValuation(s) {
  const price = Number(s.price) || 0;
  const eps26 = Number(s.epsForecast[0]?.val) || Number(s.currentEps) || 0;
  const eps27 = Number(s.epsForecast[1]?.val) || 0;
  const eps28 = Number(s.epsForecast[2]?.val) || 0;
  const eps29 = Number(s.epsForecast[3]?.val) || 0;

  const epsG27 = eps26 > 0 ? ((eps27 - eps26) / eps26) * 100 : 0;
  const epsG28 = eps27 > 0 ? ((eps28 - eps27) / eps27) * 100 : 0;
  const epsG29 = eps28 > 0 ? ((eps29 - eps28) / eps28) * 100 : 0;

  const currentPe = eps26 > 0 ? price / eps26 : 0;
  const impliedFwdPe = eps27 > 0 ? price / eps27 : 0;
  const pegRatio = epsG27 > 0 ? currentPe / epsG27 : 0;

  const fwdPe26 = Number(s.epsForecast[0]?.fwdPe) || impliedFwdPe;
  const impPrice26 = eps26 * fwdPe26;
  const impPrice27 = eps27 * fwdPe26;
  const impPrice28 = eps28 * fwdPe26;
  const impPrice29 = eps29 * fwdPe26;

  const totG26 = price > 0 ? ((impPrice26 - price) / price) * 100 : 0;
  const totG27 = price > 0 ? ((impPrice27 - price) / price) * 100 : 0;
  const totG28 = price > 0 ? ((impPrice28 - price) / price) * 100 : 0;
  const totG29 = price > 0 ? ((impPrice29 - price) / price) * 100 : 0;

  const rev26 = Number(s.revForecast[0]?.val) || Number(s.currentRev) || 0;
  const rev27 = Number(s.revForecast[1]?.val) || 0;
  const rev28 = Number(s.revForecast[2]?.val) || 0;
  const rev29 = Number(s.revForecast[3]?.val) || 0;

  const revG27 = rev26 > 0 ? ((rev27 - rev26) / rev26) * 100 : 0;
  const revG28 = rev27 > 0 ? ((rev28 - rev27) / rev27) * 100 : 0;
  const revG29 = rev28 > 0 ? ((rev29 - rev28) / rev28) * 100 : 0;

  const marketCap = price * (Number(s.shares) || 0);
  const impliedEv = marketCap + (Number(s.netDebt) || 0);
  const fcfYield = price > 0 ? ((Number(s.fcfPerShare) || 0) / price) * 100 : 0;
  const divYield = price > 0 ? ((Number(s.divPerShare) || 0) / price) * 100 : 0;

  const multKeys = ['evEbitda', 'pe', 'pcf', 'evSales', 'ps', 'pb'];
  const multResults = {};
  let weightedTarget = 0;
  let weightedFloor = 0;
  let totalWeight = 0;

  multKeys.forEach((key) => {
    const m = s.multiples[key];
    const histYears = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
    const histVals = histYears.map((y) => m.history[y]);
    const median = calcMedian(histVals);
    const current = Number(m.history[2026]) || 0;
    const upsidePct = current > 0 ? ((median - current) / current) * 100 : 0;
    const priceTarget = price * (1 + upsidePct / 100);

    let floorTarget = 0;
    if (key === 'pb') {
      floorTarget = (Number(s.bookPerShare) || current) * (Number(m.floorMult) || 0);
    } else if (current > 0) {
      floorTarget = price * ((Number(m.floorMult) || 0) / current);
    }

    const w = Number(m.weight) || 0;
    totalWeight += w;
    weightedTarget += priceTarget * (w / 100);
    weightedFloor += floorTarget * (w / 100);

    multResults[key] = {
      key,
      label: m.label,
      median,
      current,
      upsidePct,
      priceTarget,
      floorTarget,
      floorMult: Number(m.floorMult) || 0,
      weight: w
    };
  });

  const discount = (Number(s.buyDiscountPct) || 15) / 100;
  const buyLimit = weightedTarget * (1 - discount);
  const upsidePct = price > 0 ? ((weightedTarget - price) / price) * 100 : 0;
  const downsidePct = price > 0 ? ((weightedFloor - price) / price) * 100 : 0;

  return {
    price,
    currentPe,
    impliedFwdPe,
    pegRatio,
    fwdPe26,
    epsForecastRows: [
      { year: 2026, val: eps26, growth: null, impPrice: impPrice26, totGrowth: totG26 },
      { year: 2027, val: eps27, growth: epsG27, impPrice: impPrice27, totGrowth: totG27 },
      { year: 2028, val: eps28, growth: epsG28, impPrice: impPrice28, totGrowth: totG28 },
      { year: 2029, val: eps29, growth: epsG29, impPrice: impPrice29, totGrowth: totG29 }
    ],
    revForecastRows: [
      { year: 2026, val: rev26, growth: null },
      { year: 2027, val: rev27, growth: revG27 },
      { year: 2028, val: rev28, growth: revG28 },
      { year: 2029, val: rev29, growth: revG29 }
    ],
    peScenarios: {
      conservative: {
        pe: s.peScenarios.conservative,
        p27: eps27 * s.peScenarios.conservative,
        p29: eps29 * s.peScenarios.conservative
      },
      moderate: {
        pe: s.peScenarios.moderate,
        p27: eps27 * s.peScenarios.moderate,
        p29: eps29 * s.peScenarios.moderate
      },
      bullish: {
        pe: s.peScenarios.bullish,
        p27: eps27 * s.peScenarios.bullish,
        p29: eps29 * s.peScenarios.bullish
      }
    },
    marketCap,
    impliedEv,
    fcfYield,
    divYield,
    multResults,
    weightedTarget,
    weightedFloor,
    buyLimit,
    upsidePct,
    downsidePct,
    totalWeight
  };
}

// --- Toast ---
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

// --- Persistence ---
function loadWatchlist() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_WATCHLIST);
    watchlist = raw ? JSON.parse(raw) : [];
  } catch {
    watchlist = [];
  }
  if (watchlist.length === 0) {
    watchlist = [createDefaultAQN()];
    saveWatchlist();
  }
  const savedActive = localStorage.getItem(STORAGE_KEY_ACTIVE);
  const found = watchlist.find((item) => item.ticker === savedActive) || watchlist[0];
  activeTicker = found.ticker;
  state = JSON.parse(JSON.stringify(found));
}

function saveWatchlist() {
  localStorage.setItem(STORAGE_KEY_WATCHLIST, JSON.stringify(watchlist));
  localStorage.setItem(STORAGE_KEY_ACTIVE, activeTicker);
}

function saveCurrentToWatchlist(silent = false) {
  const idx = watchlist.findIndex((item) => item.ticker.toUpperCase() === state.ticker.toUpperCase());
  const copy = JSON.parse(JSON.stringify(state));
  if (idx >= 0) {
    watchlist[idx] = copy;
  } else {
    watchlist.push(copy);
  }
  activeTicker = copy.ticker;
  saveWatchlist();
  if (!silent) showToast(`Saved ${copy.ticker} to Watchlist`);
}

// --- Render All ---
function renderAll() {
  const v = computeValuation(state);

  // Hero Header
  const displayTicker = state.ticker.includes(':')
    ? state.ticker.replace(':', ': ')
    : state.ticker;
  document.getElementById('hero-ticker').textContent = displayTicker;
  document.getElementById('hero-price-display').textContent = `${fmtMoney(v.price)} ${state.currency}`;

  const badge = document.getElementById('hero-upside-badge');
  badge.textContent = `${fmtPct(v.upsidePct)} Upside`;
  badge.className = 'upside-pill' + (v.upsidePct < 0 ? ' negative' : '');

  // Acquisition & Execution Card
  document.getElementById('acq-current').textContent = fmtMoney(v.price);
  document.getElementById('acq-intrinsic').textContent = fmtMoney(v.weightedTarget);
  document.getElementById('acq-floor').textContent = fmtMoney(v.weightedFloor);
  document.getElementById('acq-buy-limit').textContent = fmtMoney(v.buyLimit);

  const downEl = document.getElementById('acq-downside-text');
  downEl.textContent = `${fmtPct(v.downsidePct, false)} Downside`;
  downEl.style.color = v.downsidePct >= 0 ? '#6ee7b7' : '#f87171';

  // Gauge Marker Positions (with minimum separation so labels/dots never collide)
  const vals = [v.weightedFloor, v.buyLimit, v.price, v.weightedTarget].filter((x) => x > 0);
  const minVal = vals.length ? Math.min(...vals) * 0.92 : 0;
  const maxVal = vals.length ? Math.max(...vals) * 1.06 : 10;
  const span = Math.max(0.01, maxVal - minVal);
  const pctPos = (val) => Math.max(8, Math.min(92, ((val - minVal) / span) * 100));

  const floorPos = pctPos(v.weightedFloor);
  const buyPos = pctPos(v.buyLimit);
  const curPos = pctPos(v.price);
  const intPos = pctPos(v.weightedTarget);

  document.getElementById('marker-floor').style.left = `${floorPos}%`;
  document.getElementById('marker-buy').style.left = `${buyPos}%`;
  document.getElementById('marker-current').style.left = `${curPos}%`;
  document.getElementById('marker-intrinsic').style.left = `${intPos}%`;

  const labelFloor = document.getElementById('label-floor-wrap');
  const labelBuy = document.getElementById('label-buy-wrap');
  const labelCur = document.getElementById('label-current-wrap');
  const labelInt = document.getElementById('label-intrinsic-wrap');

  if (labelFloor) labelFloor.style.left = `${Math.max(12, Math.min(35, floorPos))}%`;
  if (labelBuy) labelBuy.style.left = `${Math.max(38, Math.min(62, buyPos))}%`;
  if (labelCur) labelCur.style.left = `${Math.max(48, Math.min(68, curPos))}%`;
  if (labelInt) labelInt.style.left = `${Math.max(72, Math.min(88, intPos))}%`;

  // Render Weight Slider Cards
  renderWeightGrid(v);

  // Total Weight Pill
  const totalCard = document.getElementById('total-weight-card');
  const totalText = document.getElementById('total-weight-text');
  totalText.textContent = `Total Weight: ${Math.round(v.totalWeight)}%`;
  if (Math.abs(v.totalWeight - 100) < 0.1) {
    totalCard.classList.remove('invalid');
  } else {
    totalCard.classList.add('invalid');
  }

  // Historical Matrix Table
  renderMatrixTable(v);

  // Summary Tab
  renderSummaryTab(v);

  // Forecasts Tab
  renderForecastsTab(v);

  // Fundamentals Tab
  renderFundamentalsTab(v);
}

function renderWeightGrid(v) {
  const grid = document.getElementById('weights-grid');
  const order = ['evEbitda', 'pe', 'pcf', 'evSales', 'ps', 'pb'];
  grid.innerHTML = '';

  order.forEach((key) => {
    const m = v.multResults[key];
    const card = document.createElement('div');
    card.className = 'weight-card';
    card.innerHTML = `
      <div class="weight-card-title">${m.label}</div>
      <div class="weight-card-sub">(${m.weight}%) Target ${fmtMoney(m.priceTarget)}</div>
      <input type="range" class="weight-slider" min="0" max="100" step="5" value="${m.weight}" data-key="${key}" aria-label="${m.label} Weight" />
    `;
    const slider = card.querySelector('.weight-slider');
    slider.addEventListener('input', (e) => {
      state.multiples[key].weight = Number(e.target.value);
      saveCurrentToWatchlist(true);
      renderAll();
    });
    grid.appendChild(card);
  });
}

function renderMatrixTable(v) {
  const tbody = document.getElementById('matrix-tbody');
  const order = ['evEbitda', 'pe', 'pcf', 'evSales', 'ps', 'pb'];
  const years = [2021, 2022, 2023, 2024, 2025, 2026];
  tbody.innerHTML = '';

  order.forEach((key) => {
    const m = state.multiples[key];
    const res = v.multResults[key];
    const tr = document.createElement('tr');

    let yearCells = '';
    years.forEach((yr) => {
      const val = m.history[yr] !== null && m.history[yr] !== undefined ? m.history[yr] : '';
      yearCells += `
        <td>
          <input type="number" step="0.01" class="cell-input" value="${val}" data-key="${key}" data-year="${yr}" placeholder="-" />
        </td>
      `;
    });

    tr.innerHTML = `
      <td>${m.label}</td>
      ${yearCells}
      <td style="color:#93c5fd;font-weight:700;">${fmtNum(res.median)}</td>
      <td>
        <input type="number" step="0.05" class="cell-input" value="${m.floorMult}" data-key="${key}" data-floor="1" />
      </td>
      <td style="color:#6ee7b7;font-weight:700;">${fmtMoney(res.priceTarget)}</td>
      <td style="color:#fca5a5;">${fmtMoney(res.floorTarget)}</td>
    `;

    tr.querySelectorAll('.cell-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const k = e.target.dataset.key;
        const raw = e.target.value.trim();
        const num = raw === '' ? null : Number(raw);
        if (e.target.dataset.floor) {
          state.multiples[k].floorMult = num || 0;
        } else {
          const yr = Number(e.target.dataset.year);
          state.multiples[k].history[yr] = num;
          if (yr === 2026 && k === 'pb' && num !== null) {
            state.bookPerShare = num;
          }
        }
        saveCurrentToWatchlist(true);
        renderAll();
      });
    });

    tbody.appendChild(tr);
  });
}

function renderSummaryTab(v) {
  document.getElementById('sum-intrinsic').textContent = fmtMoney(v.weightedTarget);
  document.getElementById('sum-floor').textContent = fmtMoney(v.weightedFloor);
  document.getElementById('sum-buy').textContent = fmtMoney(v.buyLimit);
  document.getElementById('sum-sell').textContent = fmtMoney(v.weightedTarget);
  document.getElementById('sum-fwd-eps-target').textContent = `${fmtMoney(v.epsForecastRows[0].impPrice)} (${fmtPct(v.epsForecastRows[0].totGrowth)})`;
  document.getElementById('sum-pe').textContent = fmtNum(v.currentPe);
  document.getElementById('sum-fwd-pe').textContent = fmtNum(v.impliedFwdPe);
  document.getElementById('sum-peg').textContent = fmtNum(v.pegRatio, 4);

  const dcfIn = document.getElementById('bm-dcf');
  const wsIn = document.getElementById('bm-wallst');
  const multIn = document.getElementById('bm-mult');
  if (document.activeElement !== dcfIn) dcfIn.value = state.benchmarks.dcf5yr;
  if (document.activeElement !== wsIn) wsIn.value = state.benchmarks.wallSt12m;
  if (document.activeElement !== multIn) multIn.value = state.benchmarks.multiples12m;
}

function renderForecastsTab(v) {
  const fwdInp = document.getElementById('fwd-pe-input');
  if (document.activeElement !== fwdInp) fwdInp.value = state.epsForecast[0].fwdPe;

  const epsBody = document.getElementById('eps-forecast-tbody');
  epsBody.innerHTML = '';
  v.epsForecastRows.forEach((row, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.year}</td>
      <td><input type="number" step="0.01" class="cell-input" value="${row.val}" data-idx="${idx}" /></td>
      <td>${row.growth === null ? '-' : fmtNum(row.growth) + '%'}</td>
      <td style="color:#93c5fd;font-weight:600;">${fmtMoney(row.impPrice)}</td>
      <td style="color:${row.totGrowth >= 0 ? '#6ee7b7' : '#fca5a5'};">${fmtPct(row.totGrowth)}</td>
    `;
    tr.querySelector('input').addEventListener('change', (e) => {
      const val = Number(e.target.value) || 0;
      state.epsForecast[idx].val = val;
      if (idx === 0) state.currentEps = val;
      saveCurrentToWatchlist(true);
      renderAll();
    });
    epsBody.appendChild(tr);
  });

  const revBody = document.getElementById('rev-forecast-tbody');
  revBody.innerHTML = '';
  v.revForecastRows.forEach((row, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.year}</td>
      <td><input type="number" step="0.01" class="cell-input" value="${row.val}" data-idx="${idx}" /></td>
      <td>${row.growth === null ? '-' : fmtNum(row.growth) + '%'}</td>
    `;
    tr.querySelector('input').addEventListener('change', (e) => {
      const val = Number(e.target.value) || 0;
      state.revForecast[idx].val = val;
      if (idx === 0) state.currentRev = val;
      saveCurrentToWatchlist(true);
      renderAll();
    });
    revBody.appendChild(tr);
  });

  const scenBody = document.getElementById('pe-scenarios-tbody');
  scenBody.innerHTML = '';
  [
    { key: 'conservative', label: 'Conservative' },
    { key: 'moderate', label: 'Moderate' },
    { key: 'bullish', label: 'Bullish' }
  ].forEach(({ key, label }) => {
    const sc = v.peScenarios[key];
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${label}</td>
      <td><input type="number" step="0.01" class="cell-input" value="${sc.pe}" /></td>
      <td style="color:#93c5fd;">${fmtMoney(sc.p27)}</td>
      <td style="color:#6ee7b7;font-weight:600;">${fmtMoney(sc.p29)}</td>
    `;
    tr.querySelector('input').addEventListener('change', (e) => {
      state.peScenarios[key] = Number(e.target.value) || 0;
      saveCurrentToWatchlist(true);
      renderAll();
    });
    scenBody.appendChild(tr);
  });
}

function renderFundamentalsTab(v) {
  const fields = [
    ['fund-price', state.price],
    ['fund-currency', state.currency],
    ['fund-usdcad', state.usdCad],
    ['fund-eps', state.currentEps],
    ['fund-rev', state.currentRev],
    ['fund-ebitda', state.ebitda],
    ['fund-netdebt', state.netDebt],
    ['fund-shares', state.shares],
    ['fund-fcf', state.fcfPerShare],
    ['fund-cf', state.cfPerShare],
    ['fund-div', state.divPerShare],
    ['fund-book', state.bookPerShare],
    ['fund-discount', state.buyDiscountPct]
  ];
  fields.forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) {
      el.value = val;
    }
  });

  document.getElementById('calc-mcap').textContent = fmtBig(v.marketCap);
  document.getElementById('calc-ev').textContent = fmtBig(v.impliedEv);
  document.getElementById('calc-fcf-yield').textContent = fmtPct(v.fcfYield, false);
  document.getElementById('calc-div-yield').textContent = fmtPct(v.divYield, false);
}

// --- Live Market Data & USD/CAD FX Fetch ---
function normalizeTickerForApi(raw) {
  const clean = raw.trim().toUpperCase();
  if (clean.startsWith('TSE:') || clean.startsWith('TSX:')) {
    return {
      display: clean,
      apiSymbol: clean.split(':')[1] + '.TO',
      currency: 'CAD'
    };
  }
  if (clean.endsWith('.TO') || clean.endsWith('.V')) {
    return {
      display: clean.endsWith('.TO') ? 'TSE:' + clean.replace('.TO', '') : clean,
      apiSymbol: clean,
      currency: 'CAD'
    };
  }
  return {
    display: clean,
    apiSymbol: clean,
    currency: 'USD'
  };
}

async function fetchLiveUsdCad() {
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=CAD');
    if (!res.ok) return null;
    const data = await res.json();
    return data?.rates?.CAD || null;
  } catch {
    return null;
  }
}

async function fetchStockData(rawSymbol) {
  if (!rawSymbol) return;
  const info = normalizeTickerForApi(rawSymbol);
  const fmpKey = (localStorage.getItem(STORAGE_KEY_FMP) || '').trim();

  showToast(`Fetching ${info.display}...`);

  // Always refresh live USD/CAD rate
  const liveFx = await fetchLiveUsdCad();

  // If user configured a Financial Modeling Prep (FMP) API Key, fetch full 5-year history + fundamentals
  if (fmpKey) {
    try {
      const sym = encodeURIComponent(info.apiSymbol);
      const [quoteRes, metricsRes, incomeRes, bsRes, estRes, targetRes] = await Promise.all([
        fetch(`https://financialmodelingprep.com/api/v3/quote/${sym}?apikey=${fmpKey}`),
        fetch(`https://financialmodelingprep.com/api/v3/key-metrics/${sym}?period=annual&limit=6&apikey=${fmpKey}`),
        fetch(`https://financialmodelingprep.com/api/v3/income-statement/${sym}?period=annual&limit=6&apikey=${fmpKey}`),
        fetch(`https://financialmodelingprep.com/api/v3/balance-sheet-statement/${sym}?period=annual&limit=6&apikey=${fmpKey}`),
        fetch(`https://financialmodelingprep.com/api/v3/analyst-estimates/${sym}?limit=4&apikey=${fmpKey}`),
        fetch(`https://financialmodelingprep.com/api/v4/price-target-consensus?symbol=${sym}&apikey=${fmpKey}`)
      ]);

      const quoteArr = await quoteRes.json();
      if (!Array.isArray(quoteArr) || quoteArr.length === 0) {
        throw new Error('Symbol not found on FMP');
      }

      const q = quoteArr[0];
      const metrics = await metricsRes.json();
      const incomes = await incomeRes.json();
      const balances = await bsRes.json();
      const estimates = await estRes.json();
      const targets = await targetRes.json();

      const newState = createDefaultAQN();
      newState.ticker = info.display;
      newState.currency = info.currency;
      newState.price = Number(q.price) || 0;
      if (liveFx) newState.usdCad = Number(liveFx.toFixed(5));
      newState.currentEps = Number(q.eps) || 0;
      newState.shares = Number(q.sharesOutstanding) || 0;

      if (Array.isArray(incomes) && incomes.length > 0) {
        const latestInc = incomes[0];
        newState.ebitda = Number(latestInc.ebitda) || 0;
        newState.currentRev = newState.shares > 0 ? Number((latestInc.revenue / newState.shares).toFixed(2)) : 0;
        newState.revForecast[0].val = newState.currentRev;
      }

      if (Array.isArray(balances) && balances.length > 0) {
        newState.netDebt = Number(balances[0].netDebt) || 0;
      }

      // Populate 5-year historical multiples (2021-2026)
      if (Array.isArray(metrics)) {
        // Clear default AQN historical numbers before filling
        Object.keys(newState.multiples).forEach((k) => {
          newState.multiples[k].history = { 2019: null, 2020: null, 2021: null, 2022: null, 2023: null, 2024: null, 2025: null, 2026: null };
        });

        metrics.forEach((m, idx) => {
          const yr = Number((m.date || '').slice(0, 4));
          const slotYear = idx === 0 ? 2026 : yr;
          if (slotYear >= 2019 && slotYear <= 2026) {
            newState.multiples.evSales.history[slotYear] = m.evToSales ? Number(m.evToSales.toFixed(2)) : null;
            newState.multiples.evEbitda.history[slotYear] = m.enterpriseValueOverEBITDA ? Number(m.enterpriseValueOverEBITDA.toFixed(2)) : null;
            newState.multiples.pe.history[slotYear] = m.peRatio ? Number(m.peRatio.toFixed(2)) : null;
            newState.multiples.ps.history[slotYear] = m.priceToSalesRatio ? Number(m.priceToSalesRatio.toFixed(2)) : null;
            newState.multiples.pcf.history[slotYear] = m.pocfratio ? Number(m.pocfratio.toFixed(2)) : null;
            newState.multiples.pb.history[slotYear] = m.bookValuePerShare ? Number(m.bookValuePerShare.toFixed(2)) : null;
          }
        });

        if (metrics[0]) {
          newState.fcfPerShare = metrics[0].freeCashFlowPerShare ? Number(metrics[0].freeCashFlowPerShare.toFixed(2)) : 0;
          newState.cfPerShare = metrics[0].operatingCashFlowPerShare ? Number(metrics[0].operatingCashFlowPerShare.toFixed(2)) : 0;
          newState.bookPerShare = metrics[0].bookValuePerShare ? Number(metrics[0].bookValuePerShare.toFixed(2)) : 0;
          newState.divPerShare = metrics[0].dividendYield ? Number((metrics[0].dividendYield * newState.price).toFixed(3)) : 0;
        }
      }

      // Analyst Forward EPS & Revenue Estimates
      newState.epsForecast[0].val = newState.currentEps;
      if (Array.isArray(estimates)) {
        const sortedEst = [...estimates].sort((a, b) => (a.date || '').localeCompare(b.date || '')).slice(0, 3);
        sortedEst.forEach((est, i) => {
          if (newState.epsForecast[i + 1] && est.estimatedEpsAvg) {
            newState.epsForecast[i + 1].val = Number(est.estimatedEpsAvg.toFixed(2));
          }
          if (newState.revForecast[i + 1] && est.estimatedRevenueAvg && newState.shares > 0) {
            newState.revForecast[i + 1].val = Number((est.estimatedRevenueAvg / newState.shares).toFixed(2));
          }
        });
      }

      if (Array.isArray(targets) && targets[0]?.targetConsensus) {
        newState.benchmarks.wallSt12m = Number(targets[0].targetConsensus.toFixed(2));
        newState.benchmarks.multiples12m = Number(targets[0].targetConsensus.toFixed(2));
      }

      state = newState;
      saveCurrentToWatchlist(true);
      renderAll();
      showToast(`Loaded full FMP history & live quote for ${info.display}`);
      return;
    } catch (err) {
      console.warn('FMP fetch failed, falling back to public quote:', err);
    }
  }

  // Fallback without API key: fetch Yahoo Finance public quote via CORS proxy + live USD/CAD
  try {
    const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(info.apiSymbol)}?interval=1d&range=5d`;
    const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(yahooUrl)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) throw new Error('Quote fetch failed');
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;
    if (!meta || !meta.regularMarketPrice) {
      throw new Error('Ticker not found');
    }

    const existing = watchlist.find((w) => w.ticker.toUpperCase() === info.display.toUpperCase());
    if (existing) {
      state = JSON.parse(JSON.stringify(existing));
    } else {
      state = createDefaultAQN();
      state.ticker = info.display;
    }

    state.currency = meta.currency || info.currency;
    state.price = Number(meta.regularMarketPrice.toFixed(2));
    if (liveFx) state.usdCad = Number(liveFx.toFixed(5));

    saveCurrentToWatchlist(true);
    renderAll();
    showToast(
      fmpKey
        ? `Updated live price for ${info.display} (check FMP key for full history)`
        : `Updated live price & USD/CAD for ${info.display}. Add free FMP key in Settings for 5-yr history.`
    );
  } catch (err) {
    if (liveFx) {
      state.usdCad = Number(liveFx.toFixed(5));
      renderAll();
    }
    showToast(`Could not auto-fetch "${info.display}". You can enter values manually.`);
  }
}

// --- Event Wiring ---
function setupListeners() {
  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
      btn.classList.add('active');
      const target = document.getElementById(btn.dataset.tab);
      if (target) target.classList.remove('hidden');
    });
  });

  // Search Modal
  const searchModal = document.getElementById('search-modal');
  const tickerInput = document.getElementById('ticker-search-input');
  document.getElementById('open-search-btn').addEventListener('click', () => {
    tickerInput.value = state.ticker;
    searchModal.classList.remove('hidden');
    tickerInput.focus();
    tickerInput.select();
  });
  document.getElementById('close-search-btn').addEventListener('click', () => {
    searchModal.classList.add('hidden');
  });
  document.getElementById('fetch-ticker-btn').addEventListener('click', () => {
    const sym = tickerInput.value.trim();
    if (!sym) return;
    searchModal.classList.add('hidden');
    fetchStockData(sym);
  });
  tickerInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('fetch-ticker-btn').click();
    }
  });

  // Save Ticker Button
  document.getElementById('save-ticker-btn').addEventListener('click', () => {
    saveCurrentToWatchlist(false);
  });

  // Watchlist Modal
  const watchlistModal = document.getElementById('watchlist-modal');
  const watchlistContainer = document.getElementById('watchlist-container');
  document.getElementById('open-watchlist-btn').addEventListener('click', () => {
    watchlistContainer.innerHTML = '';
    watchlist.forEach((item) => {
      const val = computeValuation(item);
      const row = document.createElement('div');
      row.className = 'watchlist-row';
      row.innerHTML = `
        <div class="watchlist-info">
          <div class="watchlist-sym">${item.ticker} (${item.currency})</div>
          <div class="watchlist-sub">Price ${fmtMoney(val.price)} • Intrinsic ${fmtMoney(val.weightedTarget)} (${fmtPct(val.upsidePct)})</div>
        </div>
        ${watchlist.length > 1 ? `<button class="btn-del-watch" title="Delete">&times;</button>` : ''}
      `;
      row.querySelector('.watchlist-info').addEventListener('click', () => {
        activeTicker = item.ticker;
        state = JSON.parse(JSON.stringify(item));
        saveWatchlist();
        watchlistModal.classList.add('hidden');
        renderAll();
      });
      const delBtn = row.querySelector('.btn-del-watch');
      if (delBtn) {
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          watchlist = watchlist.filter((w) => w.ticker !== item.ticker);
          if (activeTicker === item.ticker) {
            activeTicker = watchlist[0].ticker;
            state = JSON.parse(JSON.stringify(watchlist[0]));
          }
          saveWatchlist();
          watchlistModal.classList.add('hidden');
          renderAll();
          showToast(`Removed ${item.ticker}`);
        });
      }
      watchlistContainer.appendChild(row);
    });
    watchlistModal.classList.remove('hidden');
  });
  document.getElementById('close-watchlist-btn').addEventListener('click', () => {
    watchlistModal.classList.add('hidden');
  });

  // Settings & JSON Backup Modal
  const settingsModal = document.getElementById('settings-modal');
  const fmpInput = document.getElementById('fmp-api-key-input');
  document.getElementById('open-settings-btn').addEventListener('click', () => {
    fmpInput.value = localStorage.getItem(STORAGE_KEY_FMP) || '';
    settingsModal.classList.remove('hidden');
  });
  document.getElementById('close-settings-btn').addEventListener('click', () => {
    settingsModal.classList.add('hidden');
  });
  document.getElementById('save-settings-btn').addEventListener('click', () => {
    localStorage.setItem(STORAGE_KEY_FMP, fmpInput.value.trim());
    settingsModal.classList.add('hidden');
    showToast('Settings saved');
  });

  document.getElementById('export-json-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ app: 'BlueWaveValuation', watchlist }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluewave-valuation-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported JSON backup');
  });

  const importJsonInput = document.getElementById('import-json-input');
  document.getElementById('import-json-btn').addEventListener('click', () => {
    importJsonInput.value = '';
    importJsonInput.click();
  });
  importJsonInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = Array.isArray(parsed) ? parsed : parsed.watchlist;
      if (!Array.isArray(incoming) || incoming.length === 0) throw new Error('Invalid');
      watchlist = incoming;
      activeTicker = watchlist[0].ticker;
      state = JSON.parse(JSON.stringify(watchlist[0]));
      saveWatchlist();
      renderAll();
      settingsModal.classList.add('hidden');
      showToast(`Imported ${watchlist.length} stocks`);
    } catch {
      showToast('Invalid JSON backup file');
    }
  });

  document.getElementById('reset-aqn-btn').addEventListener('click', () => {
    state = createDefaultAQN();
    saveCurrentToWatchlist(true);
    renderAll();
    settingsModal.classList.add('hidden');
    showToast('Reset TSE:AQN preset');
  });

  // Summary Benchmark Inputs
  document.getElementById('bm-dcf').addEventListener('input', (e) => {
    state.benchmarks.dcf5yr = Number(e.target.value) || 0;
    saveCurrentToWatchlist(true);
  });
  document.getElementById('bm-wallst').addEventListener('input', (e) => {
    state.benchmarks.wallSt12m = Number(e.target.value) || 0;
    saveCurrentToWatchlist(true);
  });
  document.getElementById('bm-mult').addEventListener('input', (e) => {
    state.benchmarks.multiples12m = Number(e.target.value) || 0;
    saveCurrentToWatchlist(true);
  });

  // Forward P/E Input
  document.getElementById('fwd-pe-input').addEventListener('input', (e) => {
    state.epsForecast[0].fwdPe = Number(e.target.value) || 0;
    saveCurrentToWatchlist(true);
    renderAll();
  });

  // Fundamentals Tab Inputs
  const fundBindings = [
    ['fund-price', (v) => { state.price = Number(v) || 0; }],
    ['fund-currency', (v) => { state.currency = v; }],
    ['fund-usdcad', (v) => { state.usdCad = Number(v) || 1; }],
    ['fund-eps', (v) => { state.currentEps = Number(v) || 0; state.epsForecast[0].val = state.currentEps; }],
    ['fund-rev', (v) => { state.currentRev = Number(v) || 0; state.revForecast[0].val = state.currentRev; }],
    ['fund-ebitda', (v) => { state.ebitda = Number(v) || 0; }],
    ['fund-netdebt', (v) => { state.netDebt = Number(v) || 0; }],
    ['fund-shares', (v) => { state.shares = Number(v) || 0; }],
    ['fund-fcf', (v) => { state.fcfPerShare = Number(v) || 0; }],
    ['fund-cf', (v) => { state.cfPerShare = Number(v) || 0; }],
    ['fund-div', (v) => { state.divPerShare = Number(v) || 0; }],
    ['fund-book', (v) => { state.bookPerShare = Number(v) || 0; state.multiples.pb.history[2026] = state.bookPerShare; }],
    ['fund-discount', (v) => { state.buyDiscountPct = Number(v) || 0; }]
  ];

  fundBindings.forEach(([id, setter]) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      setter(e.target.value);
      saveCurrentToWatchlist(true);
      renderAll();
    });
  });

  document.getElementById('refresh-fx-btn').addEventListener('click', async () => {
    showToast('Refreshing USD/CAD...');
    const fx = await fetchLiveUsdCad();
    if (fx) {
      state.usdCad = Number(fx.toFixed(5));
      saveCurrentToWatchlist(true);
      renderAll();
      showToast(`USD/CAD updated: ${state.usdCad}`);
    } else {
      showToast('Offline: using saved USD/CAD rate');
    }
  });
}

// --- Service Worker ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// --- Boot ---
loadWatchlist();
setupListeners();
renderAll();
