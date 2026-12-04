const STORAGE_KEY = 'bluewave_valuation_watchlist_v1';
const SETTINGS_KEY = 'bluewave_valuation_settings_v1';

const AQN_PRESET = {
  id: 'preset_aqn',
  symbol: 'TSE:AQN',
  currency: 'CAD',
  reportingCurrency: 'USD',
  fxRate: 1.42405,
  year: 2026,
  price: 8.19,
  buyDiscountPct: 15,
  fundamentals: {
    currentEps: 0.52,
    forwardEps: 0.58,
    currentRevenuePerShare: 3.62,
    ebitda: 1260000000,
    netDebt: 9340000000,
    sharesOutstanding: 769990872,
    fcfPerShare: 0.35,
    cashFlowPerShare: 1.12,
    dividendPerShare: 0.364,
    bookPerShare: 7.94
  },
  forecasts: {
    eps: [
      { year: 2026, val: 0.52, forwardPe: 14.79 },
      { year: 2027, val: 0.58 },
      { year: 2028, val: 0.64 },
      { year: 2029, val: 0.65 }
    ],
    revenue: [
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
      dcf5Yr: 7.79,
      wallSt12Mo: 9.62,
      multiples12Mo: 9.62
    }
  },
  history: {
    years: [2019, 2020, 2021, 2022, 2023, 2024, 2025],
    ev: [null, null, 21.77, 18.98, 18.39, 16.65, 16.25],
    revenue: [null, null, 2.78, 3.52, 3.20, 3.14, 3.36],
    netDebt: [null, null, 7.72, 10.13, 9.87, 9.60, 8.92],
    evSales: [null, null, 7.83, 5.39, 5.75, 5.30, 4.84],
    evEbitda: [null, null, 23.61, 16.12, 16.95, 14.90, 12.96],
    pe: [null, null, 21.50, null, 17.21, null, 17.24],
    ps: [null, null, 4.13, 1.70, 1.80, 1.49, 1.94],
    pcf: [null, null, 58.21, 7.42, 6.81, 7.07, 7.86],
    pb: [null, null, 10.31, 9.66, 8.99, 8.23, 7.72]
  },
  floorMultiples: {
    evSales: 3.80,
    evEbitda: 11.20,
    pe: 13.50,
    ps: 1.50,
    pcf: 6.20,
    pb: 1.00
  },
  weights: {
    evSales: 5,
    evEbitda: 40,
    pe: 20,
    ps: 5,
    pcf: 30,
    pb: 0
  }
};

let watchlist = [];
let activeStockId = null;
let settings = { fmpApiKey: '' };
let toastTimer = null;

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function generateId() {
  return 'stk_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function loadState() {
  try {
    const rawSettings = localStorage.getItem(SETTINGS_KEY);
    if (rawSettings) settings = { ...settings, ...JSON.parse(rawSettings) };
  } catch {}

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        watchlist = parsed;
        activeStockId = watchlist[0].id;
        return;
      }
    }
  } catch {}

  watchlist = [clone(AQN_PRESET)];
  activeStockId = watchlist[0].id;
  saveWatchlist();
}

function saveWatchlist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function getActiveStock() {
  return watchlist.find((s) => s.id === activeStockId) || watchlist[0];
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
}

function calcMedian(arr) {
  const nums = arr.filter((v) => typeof v === 'number' && !isNaN(v) && isFinite(v));
  if (nums.length === 0) return 0;
  nums.sort((a, b) => a - b);
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 !== 0 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function fmtMoney(val, decimals = 2) {
  if (val === null || val === undefined || isNaN(val) || !isFinite(val)) return '$0.00';
  return '$' + Number(val).toFixed(decimals);
}

function fmtPct(val, showPlus = true) {
  if (val === null || val === undefined || isNaN(val) || !isFinite(val)) return '0.00%';
  const sign = showPlus && val > 0 ? '+' : '';
  return `${sign}${Number(val).toFixed(2)}%`;
}

function fmtNum(val, decimals = 2) {
  if (val === null || val === undefined || isNaN(val) || !isFinite(val)) return '--';
  return Number(val).toFixed(decimals);
}

function fmtLargeNum(val) {
  if (!val || isNaN(val)) return '0';
  const abs = Math.abs(val);
  if (abs >= 1e9) return (val / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return (val / 1e6).toFixed(2) + 'M';
  return Number(val).toLocaleString();
}

// --- Core Valuation Math Engine ---
function calculateValuation(stock) {
  const price = Number(stock.price) || 0;
  const fx = stock.currency === 'CAD' && stock.reportingCurrency === 'USD'
    ? (Number(stock.fxRate) || 1)
    : 1;

  const f = stock.fundamentals;
  const eps = Number(f.currentEps) || 0;
  const fwdEps = Number(f.forwardEps) || (stock.forecasts.eps[1]?.val || eps);
  const revPerShare = Number(f.currentRevenuePerShare) || 0;
  const ebitda = Number(f.ebitda) || 0;
  const netDebt = Number(f.netDebt) || 0;
  const shares = Number(f.sharesOutstanding) || 0;
  const fcfPerShare = Number(f.fcfPerShare) || 0;
  const cfPerShare = Number(f.cashFlowPerShare) || 0;
  const divPerShare = Number(f.dividendPerShare) || 0;
  const bookPerShare = Number(f.bookPerShare) || 0;

  const marketCap = price * shares;
  const impliedEv = marketCap + netDebt;

  // Current Ratios (matching sheet scaling)
  const currentPe = eps > 0 ? price / eps : 0;
  const forwardPe = fwdEps > 0 ? price / fwdEps : 0;
  const currentPs = revPerShare > 0 ? (price / revPerShare) / fx : 0;
  const currentEvSales = (revPerShare * shares) > 0 ? (impliedEv / (revPerShare * shares)) / fx : 0;
  const currentEvEbitda = ebitda > 0 ? (impliedEv / ebitda) / fx : 0;
  const currentPcf = cfPerShare > 0 ? price / cfPerShare : 0;
  const currentPb = bookPerShare > 0 ? price / bookPerShare : 0;

  const eps2027Growth = eps > 0 && fwdEps > 0 ? ((fwdEps - eps) / eps) * 100 : 0;
  const pegRatio = eps2027Growth > 0 ? currentPe / eps2027Growth : 0;
  const fcfYield = price > 0 ? (fcfPerShare / price) * 100 : 0;
  const divYield = price > 0 ? (divPerShare / price) * 100 : 0;

  // Medians from 2019-2025 history
  const medians = {
    evSales: calcMedian(stock.history.evSales),
    evEbitda: calcMedian(stock.history.evEbitda),
    pe: calcMedian(stock.history.pe),
    ps: calcMedian(stock.history.ps),
    pcf: calcMedian(stock.history.pcf),
    pb: calcMedian(stock.history.pb)
  };

  const currents = {
    evSales: currentEvSales,
    evEbitda: currentEvEbitda,
    pe: currentPe,
    ps: currentPs,
    pcf: currentPcf,
    pb: currentPb
  };

  const multipleKeys = ['evSales', 'evEbitda', 'pe', 'ps', 'pcf', 'pb'];
  const metrics = {};

  multipleKeys.forEach((key) => {
    const med = medians[key];
    const cur = currents[key];
    const floorMult = Number(stock.floorMultiples[key]) || 0;
    const weight = Number(stock.weights[key]) || 0;

    let upsidePct = 0;
    let priceTarget = price;
    let floorTarget = price;

    if (key === 'pb') {
      upsidePct = bookPerShare > 0 ? ((med * bookPerShare - price) / price) * 100 : 0;
      priceTarget = med * bookPerShare;
      floorTarget = floorMult * bookPerShare;
    } else if (key === 'evEbitda' && ebitda > 0 && shares > 0) {
      const targetEv = med * ebitda * fx;
      priceTarget = Math.max(0, (targetEv - netDebt) / shares);
      upsidePct = price > 0 ? ((priceTarget - price) / price) * 100 : 0;

      const floorEv = floorMult * ebitda * fx;
      floorTarget = Math.max(0, (floorEv - netDebt) / shares);
    } else if (key === 'evSales' && revPerShare > 0 && shares > 0) {
      const totalRev = revPerShare * shares;
      const targetEv = med * totalRev * fx;
      priceTarget = Math.max(0, (targetEv - netDebt) / shares);
      upsidePct = price > 0 ? ((priceTarget - price) / price) * 100 : 0;

      const floorEv = floorMult * totalRev * fx;
      floorTarget = Math.max(0, (floorEv - netDebt) / shares);
    } else {
      upsidePct = cur > 0 ? ((med - cur) / cur) * 100 : 0;
      priceTarget = cur > 0 ? price * (med / cur) : price;
      floorTarget = cur > 0 ? price * (floorMult / cur) : price;
    }

    metrics[key] = {
      median: med,
      current: cur,
      upsidePct,
      priceTarget,
      floorTarget,
      floorMult,
      weight
    };
  });

  // Weighted Targets
  const totalWeight = multipleKeys.reduce((sum, k) => sum + (Number(stock.weights[k]) || 0), 0);
  const weightDivisor = totalWeight > 0 ? totalWeight : 100;

  let weightedIntrinsic = 0;
  let weightedFloor = 0;

  multipleKeys.forEach((k) => {
    const w = (Number(stock.weights[k]) || 0) / weightDivisor;
    weightedIntrinsic += metrics[k].priceTarget * w;
    weightedFloor += metrics[k].floorTarget * w;
  });

  const discount = (Number(stock.buyDiscountPct) || 15) / 100;
  const buyLimit = weightedIntrinsic * (1 - discount);
  const sellTarget = weightedIntrinsic;

  const potentialUpside = price > 0 ? ((weightedIntrinsic - price) / price) * 100 : 0;
  const potentialDownside = price > 0 ? ((weightedFloor - price) / price) * 100 : 0;

  // Forward Guidance EPS & P/E
  const baseEpsRow = stock.forecasts.eps[0] || { year: 2026, val: eps, forwardPe: 14.79 };
  const guidanceFwdPe = Number(baseEpsRow.forwardPe) || forwardPe;
  const guidanceImpliedPrice = (Number(baseEpsRow.val) || eps) * guidanceFwdPe;
  const guidanceUpsidePct = price > 0 ? ((guidanceImpliedPrice - price) / price) * 100 : 0;

  return {
    price,
    fx,
    marketCap,
    impliedEv,
    currentPe,
    forwardPe,
    pegRatio,
    currentPs,
    currentEvSales,
    currentEvEbitda,
    currentPcf,
    currentPb,
    fcfYield,
    divYield,
    metrics,
    totalWeight,
    weightedIntrinsic,
    weightedFloor,
    buyLimit,
    sellTarget,
    potentialUpside,
    potentialDownside,
    guidanceImpliedPrice,
    guidanceUpsidePct
  };
}

// --- Rendering ---
function renderAll() {
  const stock = getActiveStock();
  if (!stock) return;

  const val = calculateValuation(stock);

  // Header & Ticker Bar
  const tickerInput = document.getElementById('ticker-input');
  if (tickerInput && document.activeElement !== tickerInput) {
    tickerInput.value = stock.symbol;
  }

  const displaySymbol = document.getElementById('display-symbol');
  const displayPrice = document.getElementById('display-price');
  const upsidePill = document.getElementById('upside-pill');

  if (displaySymbol) displaySymbol.textContent = stock.symbol;
  if (displayPrice) displayPrice.textContent = `${fmtMoney(val.price)} ${stock.currency || 'CAD'}`;

  if (upsidePill) {
    const isPos = val.potentialUpside >= 0;
    upsidePill.textContent = `${fmtPct(val.potentialUpside)} ${isPos ? 'Upside' : 'Downside'}`;
    upsidePill.className = `badge-pill ${isPos ? 'positive' : 'negative'}`;
  }

  // Acquisition & Execution Card
  setText('val-intrinsic', fmtMoney(val.weightedIntrinsic));
  setText('val-floor', fmtMoney(val.weightedFloor));
  setText('val-buy-limit', fmtMoney(val.buyLimit));
  setText('val-sell-target', fmtMoney(val.sellTarget));
  setText('val-guidance-price', `${fmtMoney(val.guidanceImpliedPrice)} (${fmtPct(val.guidanceUpsidePct)})`);

  const downsideEl = document.getElementById('val-downside');
  if (downsideEl) {
    downsideEl.textContent = `${fmtPct(val.potentialDownside)} Downside to Floor`;
  }

  // Visual Range Gauge
  updatePriceGauge(val.weightedFloor, val.buyLimit, val.price, val.weightedIntrinsic);

  // Render Active Tab Details
  renderWeightsGrid(stock, val);
  renderHistoryTable(stock, val);
  renderForecastsTab(stock, val);
  renderFundamentalsTab(stock, val);
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function updatePriceGauge(floor, buy, current, intrinsic) {
  const vals = [floor, buy, current, intrinsic].filter((v) => v > 0);
  if (vals.length === 0) return;

  const minVal = Math.min(...vals) * 0.92;
  const maxVal = Math.max(...vals) * 1.08;
  const span = maxVal - minVal || 1;

  const pct = (v) => Math.max(4, Math.min(96, ((v - minVal) / span) * 100));

  const floorPos = pct(floor);
  const buyPos = pct(buy);
  const curPos = pct(current);
  const intPos = pct(intrinsic);

  setLeft('marker-floor', floorPos);
  setLeft('marker-buy', buyPos);
  setLeft('marker-current', curPos);
  setLeft('marker-intrinsic', intPos);

  setText('gauge-floor-label', fmtMoney(floor));
  setText('gauge-buy-label', fmtMoney(buy));
  setText('gauge-current-label', fmtMoney(current));
  setText('gauge-intrinsic-label', fmtMoney(intrinsic));

  const fill = document.getElementById('gauge-fill');
  if (fill) {
    const start = Math.min(floorPos, curPos);
    const end = Math.max(intrinsic > current ? intPos : curPos, buyPos);
    fill.style.left = start + '%';
    fill.style.width = Math.max(4, end - start) + '%';
  }
}

function setLeft(id, percent) {
  const el = document.getElementById(id);
  if (el) el.style.left = percent + '%';
}

function renderWeightsGrid(stock, val) {
  const container = document.getElementById('weights-grid');
  if (!container) return;

  const items = [
    { key: 'evEbitda', label: 'EV/EBITDA' },
    { key: 'pe', label: 'P/E' },
    { key: 'pcf', label: 'P/CashFlow' },
    { key: 'evSales', label: 'EV/Sales' },
    { key: 'ps', label: 'P/S' },
    { key: 'pb', label: 'Book/Share' }
  ];

  container.innerHTML = '';

  items.forEach(({ key, label }) => {
    const m = val.metrics[key];
    const card = document.createElement('div');
    card.className = 'weight-card';
    card.innerHTML = `
      <div class="weight-card-top">
        <span class="weight-name">${label}</span>
        <span class="weight-pct-badge">${m.weight}%</span>
      </div>
      <div class="weight-targets">
        <span>Target: <strong>${fmtMoney(m.priceTarget)}</strong></span>
        <span>Floor: <strong>${fmtMoney(m.floorTarget)}</strong></span>
      </div>
      <div class="weight-meta">
        <span>Med: ${fmtNum(m.median)} | Cur: ${fmtNum(m.current)}</span>
        <span class="${m.upsidePct >= 0 ? 'pos-text' : 'neg-text'}">${fmtPct(m.upsidePct)}</span>
      </div>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value="${m.weight}"
        data-weight-key="${key}"
        class="weight-slider"
        aria-label="${label} weight percentage"
      />
      <div class="floor-mult-row">
        <label>Floor Multiple</label>
        <input
          type="number"
          step="0.1"
          value="${m.floorMult}"
          data-floor-key="${key}"
          class="mini-num-input"
        />
      </div>
    `;
    container.appendChild(card);
  });

  const badge = document.getElementById('total-weight-badge');
  if (badge) {
    badge.textContent = `Total Weight: ${val.totalWeight}%`;
    badge.className = val.totalWeight === 100 ? 'weight-badge valid' : 'weight-badge warn';
  }
}

function renderHistoryTable(stock, val) {
  const tbody = document.getElementById('history-tbody');
  if (!tbody) return;

  const h = stock.history;
  const cols = [
    { key: 'evSales', label: 'EV/Sales' },
    { key: 'evEbitda', label: 'EV/EBITDA' },
    { key: 'pe', label: 'P/E' },
    { key: 'ps', label: 'P/S' },
    { key: 'pcf', label: 'P/CF' },
    { key: 'pb', label: 'Book/Sh' }
  ];

  let html = '';
  h.years.forEach((yr, idx) => {
    html += `<tr><td class="sticky-col">${yr}</td>`;
    cols.forEach((c) => {
      const cellVal = h[c.key][idx];
      html += `<td>
        <input
          type="number"
          step="0.01"
          placeholder="-"
          value="${cellVal !== null && cellVal !== undefined ? cellVal : ''}"
          data-hist-key="${c.key}"
          data-hist-idx="${idx}"
          class="table-input"
        />
      </td>`;
    });
    html += '</tr>';
  });

  // Median Row
  html += `<tr class="summary-row"><td class="sticky-col">Median</td>`;
  cols.forEach((c) => {
    html += `<td>${fmtNum(val.metrics[c.key].median)}</td>`;
  });
  html += '</tr>';

  // Current 2026 Row
  html += `<tr class="summary-row"><td class="sticky-col">Current</td>`;
  cols.forEach((c) => {
    html += `<td>${fmtNum(val.metrics[c.key].current)}</td>`;
  });
  html += '</tr>';

  // Price Target Row
  html += `<tr class="target-row"><td class="sticky-col">Target</td>`;
  cols.forEach((c) => {
    html += `<td>${fmtMoney(val.metrics[c.key].priceTarget)}</td>`;
  });
  html += '</tr>';

  // Floor Target Row
  html += `<tr class="floor-row"><td class="sticky-col">Floor</td>`;
  cols.forEach((c) => {
    html += `<td>${fmtMoney(val.metrics[c.key].floorTarget)}</td>`;
  });
  html += '</tr>';

  tbody.innerHTML = html;
}

function renderForecastsTab(stock, val) {
  const epsBody = document.getElementById('eps-forecast-tbody');
  const revBody = document.getElementById('rev-forecast-tbody');
  const scenBody = document.getElementById('pe-scenarios-tbody');

  const epsRows = stock.forecasts.eps;
  const fwdPeBase = Number(epsRows[0]?.forwardPe) || val.forwardPe || 14.79;

  if (epsBody) {
    epsBody.innerHTML = epsRows.map((row, idx) => {
      const prev = idx > 0 ? epsRows[idx - 1].val : null;
      const growth = prev && prev > 0 ? ((row.val - prev) / prev) * 100 : null;
      const impliedPrice = row.val * fwdPeBase;
      const totalGrowth = val.price > 0 ? ((impliedPrice - val.price) / val.price) * 100 : 0;

      return `
        <tr>
          <td>${row.year}</td>
          <td><input type="number" step="0.01" value="${row.val}" data-eps-idx="${idx}" class="table-input" /></td>
          <td>${growth !== null ? fmtNum(growth) + '%' : '--'}</td>
          <td>${idx === 0 ? `<input type="number" step="0.01" value="${fwdPeBase}" id="fwd-pe-base-input" class="table-input" />` : fmtNum(fwdPeBase)}</td>
          <td><strong>${fmtMoney(impliedPrice)}</strong></td>
          <td class="${totalGrowth >= 0 ? 'pos-text' : 'neg-text'}">${fmtPct(totalGrowth)}</td>
        </tr>
      `;
    }).join('');
  }

  const revRows = stock.forecasts.revenue;
  if (revBody) {
    revBody.innerHTML = revRows.map((row, idx) => {
      const prev = idx > 0 ? revRows[idx - 1].val : null;
      const growth = prev && prev > 0 ? ((row.val - prev) / prev) * 100 : null;
      return `
        <tr>
          <td>${row.year}</td>
          <td><input type="number" step="0.01" value="${row.val}" data-rev-idx="${idx}" class="table-input" /></td>
          <td>${growth !== null ? fmtNum(growth) + '%' : '--'}</td>
        </tr>
      `;
    }).join('');
  }

  const eps2027 = epsRows[1]?.val || 0;
  const eps2029 = epsRows[3]?.val || 0;
  const sc = stock.forecasts.peScenarios;

  if (scenBody) {
    const levels = [
      { key: 'conservative', label: 'Conservative' },
      { key: 'moderate', label: 'Moderate' },
      { key: 'bullish', label: 'Bullish' }
    ];
    scenBody.innerHTML = levels.map(({ key, label }) => {
      const pe = Number(sc[key]) || 0;
      return `
        <tr>
          <td>${label}</td>
          <td><input type="number" step="0.01" value="${pe}" data-scen-key="${key}" class="table-input" /></td>
          <td><strong>${fmtMoney(pe * eps2027)}</strong></td>
          <td><strong>${fmtMoney(pe * eps2029)}</strong></td>
        </tr>
      `;
    }).join('');
  }

  const bm = stock.forecasts.benchmarks;
  setInputVal('bm-dcf', bm.dcf5Yr);
  setInputVal('bm-wallst', bm.wallSt12Mo);
  setInputVal('bm-mult', bm.multiples12Mo);
}

function renderFundamentalsTab(stock, val) {
  const f = stock.fundamentals;
  setInputVal('fund-price', stock.price);
  setInputVal('fund-fx', stock.fxRate);
  setInputVal('fund-discount', stock.buyDiscountPct);
  setInputVal('fund-eps', f.currentEps);
  setInputVal('fund-rev', f.currentRevenuePerShare);
  setInputVal('fund-ebitda', f.ebitda);
  setInputVal('fund-netdebt', f.netDebt);
  setInputVal('fund-shares', f.sharesOutstanding);
  setInputVal('fund-fcf', f.fcfPerShare);
  setInputVal('fund-cf', f.cashFlowPerShare);
  setInputVal('fund-div', f.dividendPerShare);
  setInputVal('fund-book', f.bookPerShare);

  const curSelect = document.getElementById('fund-currency');
  if (curSelect) curSelect.value = stock.currency || 'CAD';

  const repSelect = document.getElementById('fund-rep-currency');
  if (repSelect) repSelect.value = stock.reportingCurrency || 'USD';

  setText('calc-pe', fmtNum(val.currentPe));
  setText('calc-fwd-pe', fmtNum(val.forwardPe));
  setText('calc-peg', fmtNum(val.pegRatio, 4));
  setText('calc-ps', fmtNum(val.currentPs));
  setText('calc-ev-ebitda', fmtNum(val.currentEvEbitda));
  setText('calc-pcf', fmtNum(val.currentPcf));
  setText('calc-mcap', '$' + fmtLargeNum(val.marketCap));
  setText('calc-ev', '$' + fmtLargeNum(val.impliedEv));
  setText('calc-fcf-yield', fmtPct(val.fcfYield, false));
  setText('calc-div-yield', fmtPct(val.divYield, false));
}

function setInputVal(id, value) {
  const el = document.getElementById(id);
  if (el && document.activeElement !== el) {
    el.value = value;
  }
}

// --- Live Data & FX Fetching ---
function normalizeTicker(rawInput) {
  let clean = rawInput.trim().toUpperCase();
  let isCad = false;

  if (clean.startsWith('TSE:') || clean.startsWith('TSX:')) {
    clean = clean.replace(/^(TSE|TSX):/, '') + '.TO';
    isCad = true;
  } else if (clean.startsWith('CVE:') || clean.startsWith('TSXV:')) {
    clean = clean.replace(/^(CVE|TSXV):/, '') + '.V';
    isCad = true;
  } else if (clean.endsWith('.TO') || clean.endsWith('.V')) {
    isCad = true;
  }

  return { apiSymbol: clean, displaySymbol: rawInput.trim().toUpperCase(), isCad };
}

async function fetchLiveUsdCad() {
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=CAD');
    if (res.ok) {
      const data = await res.json();
      if (data && data.rates && data.rates.CAD) {
        return Number(data.rates.CAD);
      }
    }
  } catch {}
  return null;
}

async function fetchStockData(rawSymbol) {
  if (!rawSymbol) {
    showToast('Enter a ticker symbol first (e.g., TSE:AQN or AAPL).');
    return;
  }

  if (!navigator.onLine) {
    showToast('Offline mode: using saved local values.');
    return;
  }

  const { apiSymbol, displaySymbol, isCad } = normalizeTicker(rawSymbol);
  showToast(`Fetching live data for ${displaySymbol}...`);

  const liveFx = await fetchLiveUsdCad();
  const apiKey = (settings.fmpApiKey || '').trim();

  if (apiKey) {
    await fetchFromFmp(apiSymbol, displaySymbol, isCad, liveFx, apiKey);
  } else {
    await fetchFromYahooFallback(apiSymbol, displaySymbol, isCad, liveFx);
  }
}

async function fetchFromFmp(apiSymbol, displaySymbol, isCad, liveFx, apiKey) {
  try {
    const base = 'https://financialmodelingprep.com/api/v3';
    const [quoteRes, metricsRes, incomeRes, bsRes, estRes, targetRes] = await Promise.all([
      fetch(`${base}/quote/${encodeURIComponent(apiSymbol)}?apikey=${apiKey}`),
      fetch(`${base}/key-metrics/${encodeURIComponent(apiSymbol)}?period=annual&limit=7&apikey=${apiKey}`),
      fetch(`${base}/income-statement/${encodeURIComponent(apiSymbol)}?period=annual&limit=7&apikey=${apiKey}`),
      fetch(`${base}/balance-sheet-statement/${encodeURIComponent(apiSymbol)}?period=annual&limit=7&apikey=${apiKey}`),
      fetch(`${base}/analyst-estimates/${encodeURIComponent(apiSymbol)}?limit=4&apikey=${apiKey}`),
      fetch(`${base}/price-target-consensus/${encodeURIComponent(apiSymbol)}?apikey=${apiKey}`)
    ]);

    const quoteArr = quoteRes.ok ? await quoteRes.json() : [];
    if (!Array.isArray(quoteArr) || quoteArr.length === 0) {
      showToast('Ticker not found on FMP or API limit reached. Trying fallback...');
      await fetchFromYahooFallback(apiSymbol, displaySymbol, isCad, liveFx);
      return;
    }

    const q = quoteArr[0];
    const metricsArr = metricsRes.ok ? await metricsRes.json() : [];
    const incomeArr = incomeRes.ok ? await incomeRes.json() : [];
    const bsArr = bsRes.ok ? await bsRes.json() : [];
    const estArr = estRes.ok ? await estRes.json() : [];
    const targetArr = targetRes.ok ? await targetRes.json() : [];

    let stock = watchlist.find((s) => s.symbol.toUpperCase() === displaySymbol);
    if (!stock) {
      stock = clone(AQN_PRESET);
      stock.id = generateId();
      stock.symbol = displaySymbol;
      watchlist.unshift(stock);
    }

    activeStockId = stock.id;
    stock.price = Number(q.price) || stock.price;
    stock.currency = isCad ? 'CAD' : 'USD';
    if (liveFx) stock.fxRate = liveFx;

    const latestInc = Array.isArray(incomeArr) && incomeArr[0] ? incomeArr[0] : {};
    const latestBs = Array.isArray(bsArr) && bsArr[0] ? bsArr[0] : {};
    const latestMet = Array.isArray(metricsArr) && metricsArr[0] ? metricsArr[0] : {};

    stock.reportingCurrency = latestInc.reportedCurrency || (isCad ? 'USD' : 'USD');

    const shares = Number(q.sharesOutstanding) || Number(latestInc.weightedAverageShsOut) || stock.fundamentals.sharesOutstanding;
    const revTotal = Number(latestInc.revenue) || 0;
    const ebitda = Number(latestInc.ebitda) || 0;
    const netDebt = Number(latestBs.netDebt) || ((Number(latestBs.totalDebt) || 0) - (Number(latestBs.cashAndShortTermInvestments) || 0));

    stock.fundamentals.currentEps = Number(q.eps) || Number(latestInc.eps) || stock.fundamentals.currentEps;
    stock.fundamentals.sharesOutstanding = shares;
    if (shares > 0 && revTotal > 0) {
      stock.fundamentals.currentRevenuePerShare = Number((revTotal / shares).toFixed(2));
    }
    if (ebitda > 0) stock.fundamentals.ebitda = ebitda;
    if (!isNaN(netDebt)) stock.fundamentals.netDebt = netDebt;
    if (latestMet.freeCashFlowPerShare) stock.fundamentals.fcfPerShare = Number(latestMet.freeCashFlowPerShare.toFixed(2));
    if (latestMet.operatingCashFlowPerShare) stock.fundamentals.cashFlowPerShare = Number(latestMet.operatingCashFlowPerShare.toFixed(2));
    if (latestMet.bookValuePerShare) stock.fundamentals.bookPerShare = Number(latestMet.bookValuePerShare.toFixed(2));

    // Populate 2019-2025 Historical Multiples
    const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025];
    stock.history.years = years;
    ['ev', 'revenue', 'netDebt', 'evSales', 'evEbitda', 'pe', 'ps', 'pcf', 'pb'].forEach((k) => {
      stock.history[k] = years.map(() => null);
    });

    if (Array.isArray(metricsArr)) {
      metricsArr.forEach((m) => {
        const yr = parseInt((m.date || '').slice(0, 4), 10);
        const idx = years.indexOf(yr);
        if (idx !== -1) {
          stock.history.ev[idx] = m.enterpriseValue ? Number((m.enterpriseValue / 1e9).toFixed(2)) : null;
          stock.history.evSales[idx] = m.evToSales ? Number(m.evToSales.toFixed(2)) : null;
          stock.history.evEbitda[idx] = m.enterpriseValueOverEBITDA ? Number(m.enterpriseValueOverEBITDA.toFixed(2)) : null;
          stock.history.pe[idx] = m.peRatio && m.peRatio > 0 ? Number(m.peRatio.toFixed(2)) : null;
          stock.history.ps[idx] = m.priceToSalesRatio ? Number(m.priceToSalesRatio.toFixed(2)) : null;
          stock.history.pcf[idx] = m.pocfratio && m.pocfratio > 0 ? Number(m.pocfratio.toFixed(2)) : null;
          stock.history.pb[idx] = m.pbRatio ? Number(m.pbRatio.toFixed(2)) : null;
        }
      });
    }

    if (Array.isArray(incomeArr)) {
      incomeArr.forEach((inc) => {
        const yr = parseInt((inc.date || '').slice(0, 4), 10);
        const idx = years.indexOf(yr);
        if (idx !== -1 && inc.revenue) {
          stock.history.revenue[idx] = Number((inc.revenue / 1e9).toFixed(2));
        }
      });
    }

    if (Array.isArray(bsArr)) {
      bsArr.forEach((bs) => {
        const yr = parseInt((bs.date || '').slice(0, 4), 10);
        const idx = years.indexOf(yr);
        if (idx !== -1 && bs.netDebt !== undefined) {
          stock.history.netDebt[idx] = Number((bs.netDebt / 1e9).toFixed(2));
        }
      });
    }

    // Analyst Forward Estimates
    if (Array.isArray(estArr) && estArr.length > 0) {
      const sortedEst = [...estArr].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      sortedEst.slice(0, 4).forEach((e, i) => {
        const yr = parseInt((e.date || '').slice(0, 4), 10) || (2026 + i);
        if (stock.forecasts.eps[i]) {
          stock.forecasts.eps[i].year = yr;
          if (e.estimatedEpsAvg) stock.forecasts.eps[i].val = Number(e.estimatedEpsAvg.toFixed(2));
        }
        if (stock.forecasts.revenue[i] && shares > 0 && e.estimatedRevenueAvg) {
          stock.forecasts.revenue[i].year = yr;
          stock.forecasts.revenue[i].val = Number((e.estimatedRevenueAvg / shares).toFixed(2));
        }
      });
    }

    if (Array.isArray(targetArr) && targetArr[0] && targetArr[0].targetConsensus) {
      stock.forecasts.benchmarks.wallSt12Mo = Number(targetArr[0].targetConsensus.toFixed(2));
    }

    saveWatchlist();
    renderAll();
    showToast(`Loaded live FMP data & historical multiples for ${displaySymbol}`);
  } catch (err) {
    console.error('FMP fetch error:', err);
    await fetchFromYahooFallback(apiSymbol, displaySymbol, isCad, liveFx);
  }
}

async function fetchFromYahooFallback(apiSymbol, displaySymbol, isCad, liveFx) {
  try {
    const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(apiSymbol)}?interval=1d&range=5d`;
    const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`;
    const res = await fetch(proxyUrl);
    if (!res.ok) throw new Error('Proxy failed');

    const wrapper = await res.json();
    const data = JSON.parse(wrapper.contents);
    const meta = data?.chart?.result?.[0]?.meta;

    if (!meta || !meta.regularMarketPrice) {
      showToast(`Could not auto-fetch ${displaySymbol}. Add FMP API key in Settings or enter values manually.`);
      return;
    }

    let stock = watchlist.find((s) => s.symbol.toUpperCase() === displaySymbol);
    if (!stock) {
      stock = clone(AQN_PRESET);
      stock.id = generateId();
      stock.symbol = displaySymbol;
      watchlist.unshift(stock);
    }

    activeStockId = stock.id;
    stock.price = Number(meta.regularMarketPrice.toFixed(2));
    stock.currency = meta.currency || (isCad ? 'CAD' : 'USD');
    if (liveFx) stock.fxRate = liveFx;

    saveWatchlist();
    renderAll();
    showToast(`Updated live price ($${stock.price} ${stock.currency}) & USD/CAD FX. Add FMP key in Settings for 5-yr multiples.`);
  } catch {
    const stock = getActiveStock();
    if (stock && liveFx) {
      stock.fxRate = liveFx;
      saveWatchlist();
      renderAll();
      showToast(`Updated USD/CAD FX (${liveFx.toFixed(4)}). Enter stock fundamentals manually or add FMP key.`);
    } else {
      showToast('Live fetch unavailable right now. All fields are editable offline.');
    }
  }
}

// --- Watchlist & JSON Export/Import ---
function openWatchlistModal() {
  const modal = document.getElementById('watchlist-modal');
  const list = document.getElementById('watchlist-items');
  if (!modal || !list) return;

  list.innerHTML = '';
  watchlist.forEach((stk) => {
    const v = calculateValuation(stk);
    const row = document.createElement('div');
    row.className = `watchlist-row ${stk.id === activeStockId ? 'active' : ''}`;
    row.innerHTML = `
      <div class="watchlist-info">
        <div class="watchlist-sym">${stk.symbol} <span class="watchlist-cur">${fmtMoney(stk.price)} ${stk.currency}</span></div>
        <div class="watchlist-sub">Intrinsic: ${fmtMoney(v.weightedIntrinsic)} • Floor: ${fmtMoney(v.weightedFloor)} (${fmtPct(v.potentialUpside)})</div>
      </div>
      <button type="button" class="del-stk-btn" data-del-id="${stk.id}" title="Remove">✕</button>
    `;

    row.querySelector('.watchlist-info').addEventListener('click', () => {
      activeStockId = stk.id;
      modal.classList.add('hidden');
      renderAll();
    });

    row.querySelector('.del-stk-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (watchlist.length <= 1) {
        showToast('Keep at least one stock in your watchlist.');
        return;
      }
      watchlist = watchlist.filter((item) => item.id !== stk.id);
      if (activeStockId === stk.id) activeStockId = watchlist[0].id;
      saveWatchlist();
      openWatchlistModal();
      renderAll();
    });

    list.appendChild(row);
  });

  modal.classList.remove('hidden');
}

function exportJsonBackup() {
  const payload = {
    app: 'BlueWaveValuation',
    version: 1,
    exportedAt: new Date().toISOString(),
    watchlist
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bluewave-valuation-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Exported valuation watchlist backup.');
}

async function importJsonBackup(file) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : parsed.watchlist;
    if (!Array.isArray(items) || items.length === 0) {
      showToast('Invalid valuation backup file.');
      return;
    }
    watchlist = items;
    activeStockId = watchlist[0].id;
    saveWatchlist();
    renderAll();
    showToast(`Imported ${items.length} saved valuations.`);
  } catch {
    showToast('Could not read JSON backup file.');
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

  // Ticker Fetch
  const fetchBtn = document.getElementById('fetch-ticker-btn');
  const tickerInput = document.getElementById('ticker-input');
  if (fetchBtn && tickerInput) {
    fetchBtn.addEventListener('click', () => fetchStockData(tickerInput.value));
    tickerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        fetchStockData(tickerInput.value);
      }
    });
  }

  // Weight Sliders & Floor Multiples (Delegated)
  const weightsGrid = document.getElementById('weights-grid');
  if (weightsGrid) {
    weightsGrid.addEventListener('input', (e) => {
      const stock = getActiveStock();
      if (!stock) return;

      const wKey = e.target.dataset.weightKey;
      if (wKey) {
        stock.weights[wKey] = Number(e.target.value) || 0;
        saveWatchlist();
        renderAll();
      }

      const fKey = e.target.dataset.floorKey;
      if (fKey) {
        stock.floorMultiples[fKey] = Number(e.target.value) || 0;
        saveWatchlist();
        renderAll();
      }
    });
  }

  // Historical Matrix Edits
  const histBody = document.getElementById('history-tbody');
  if (histBody) {
    histBody.addEventListener('change', (e) => {
      const stock = getActiveStock();
      const hKey = e.target.dataset.histKey;
      const hIdx = e.target.dataset.histIdx;
      if (stock && hKey && hIdx !== undefined) {
        const raw = e.target.value.trim();
        stock.history[hKey][Number(hIdx)] = raw === '' ? null : Number(raw);
        saveWatchlist();
        renderAll();
      }
    });
  }

  // Forecasts Edits
  const forecastsPanel = document.getElementById('tab-forecasts');
  if (forecastsPanel) {
    forecastsPanel.addEventListener('change', (e) => {
      const stock = getActiveStock();
      if (!stock) return;

      if (e.target.id === 'fwd-pe-base-input') {
        stock.forecasts.eps[0].forwardPe = Number(e.target.value) || 0;
      } else if (e.target.dataset.epsIdx !== undefined) {
        stock.forecasts.eps[Number(e.target.dataset.epsIdx)].val = Number(e.target.value) || 0;
      } else if (e.target.dataset.revIdx !== undefined) {
        stock.forecasts.revenue[Number(e.target.dataset.revIdx)].val = Number(e.target.value) || 0;
      } else if (e.target.dataset.scenKey) {
        stock.forecasts.peScenarios[e.target.dataset.scenKey] = Number(e.target.value) || 0;
      } else if (e.target.id === 'bm-dcf') {
        stock.forecasts.benchmarks.dcf5Yr = Number(e.target.value) || 0;
      } else if (e.target.id === 'bm-wallst') {
        stock.forecasts.benchmarks.wallSt12Mo = Number(e.target.value) || 0;
      } else if (e.target.id === 'bm-mult') {
        stock.forecasts.benchmarks.multiples12Mo = Number(e.target.value) || 0;
      }

      saveWatchlist();
      renderAll();
    });
  }

  // Fundamentals Edits
  const fundMap = {
    'fund-price': (s, v) => { s.price = v; },
    'fund-fx': (s, v) => { s.fxRate = v; },
    'fund-discount': (s, v) => { s.buyDiscountPct = v; },
    'fund-eps': (s, v) => { s.fundamentals.currentEps = v; },
    'fund-rev': (s, v) => { s.fundamentals.currentRevenuePerShare = v; },
    'fund-ebitda': (s, v) => { s.fundamentals.ebitda = v; },
    'fund-netdebt': (s, v) => { s.fundamentals.netDebt = v; },
    'fund-shares': (s, v) => { s.fundamentals.sharesOutstanding = v; },
    'fund-fcf': (s, v) => { s.fundamentals.fcfPerShare = v; },
    'fund-cf': (s, v) => { s.fundamentals.cashFlowPerShare = v; },
    'fund-div': (s, v) => { s.fundamentals.dividendPerShare = v; },
    'fund-book': (s, v) => { s.fundamentals.bookPerShare = v; }
  };

  Object.keys(fundMap).forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', () => {
        const stock = getActiveStock();
        if (!stock) return;
        fundMap[id](stock, Number(el.value) || 0);
        saveWatchlist();
        renderAll();
      });
    }
  });

  const curSelect = document.getElementById('fund-currency');
  if (curSelect) {
    curSelect.addEventListener('change', () => {
      const stock = getActiveStock();
      if (stock) {
        stock.currency = curSelect.value;
        saveWatchlist();
        renderAll();
      }
    });
  }

  const repSelect = document.getElementById('fund-rep-currency');
  if (repSelect) {
    repSelect.addEventListener('change', () => {
      const stock = getActiveStock();
      if (stock) {
        stock.reportingCurrency = repSelect.value;
        saveWatchlist();
        renderAll();
      }
    });
  }

  const refreshFxBtn = document.getElementById('refresh-fx-btn');
  if (refreshFxBtn) {
    refreshFxBtn.addEventListener('click', async () => {
      const fx = await fetchLiveUsdCad();
      const stock = getActiveStock();
      if (fx && stock) {
        stock.fxRate = fx;
        saveWatchlist();
        renderAll();
        showToast(`Live USD/CAD updated: ${fx.toFixed(5)}`);
      } else {
        showToast('Could not fetch live FX rate.');
      }
    });
  }

  // Watchlist & Settings Modals
  const watchlistBtn = document.getElementById('watchlist-btn');
  if (watchlistBtn) watchlistBtn.addEventListener('click', openWatchlistModal);

  const closeWatchlistBtn = document.getElementById('close-watchlist-btn');
  if (closeWatchlistBtn) {
    closeWatchlistBtn.addEventListener('click', () => {
      document.getElementById('watchlist-modal').classList.add('hidden');
    });
  }

  const resetPresetBtn = document.getElementById('reset-aqn-btn');
  if (resetPresetBtn) {
    resetPresetBtn.addEventListener('click', () => {
      const fresh = clone(AQN_PRESET);
      fresh.id = generateId();
      watchlist.unshift(fresh);
      activeStockId = fresh.id;
      saveWatchlist();
      document.getElementById('watchlist-modal').classList.add('hidden');
      renderAll();
      showToast('Loaded fresh TSE:AQN model preset.');
    });
  }

  const settingsBtn = document.getElementById('settings-btn');
  const settingsModal = document.getElementById('settings-modal');
  const fmpInput = document.getElementById('fmp-api-key-input');

  if (settingsBtn && settingsModal && fmpInput) {
    settingsBtn.addEventListener('click', () => {
      fmpInput.value = settings.fmpApiKey || '';
      settingsModal.classList.remove('hidden');
    });
  }

  const saveSettingsBtn = document.getElementById('save-settings-btn');
  if (saveSettingsBtn && settingsModal && fmpInput) {
    saveSettingsBtn.addEventListener('click', () => {
      settings.fmpApiKey = fmpInput.value.trim();
      saveSettings();
      settingsModal.classList.add('hidden');
      showToast('Settings saved.');
    });
  }

  const cancelSettingsBtn = document.getElementById('cancel-settings-btn');
  if (cancelSettingsBtn && settingsModal) {
    cancelSettingsBtn.addEventListener('click', () => settingsModal.classList.add('hidden'));
  }

  // Export / Import
  const exportBtn = document.getElementById('export-json-btn');
  if (exportBtn) exportBtn.addEventListener('click', exportJsonBackup);

  const importBtn = document.getElementById('import-json-btn');
  const importFile = document.getElementById('import-json-file');
  if (importBtn && importFile) {
    importBtn.addEventListener('click', () => {
      importFile.value = '';
      importFile.click();
    });
    importFile.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        importJsonBackup(e.target.files[0]);
      }
    });
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

loadState();
setupListeners();
renderAll();
