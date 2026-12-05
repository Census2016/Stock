const STORAGE_WATCHLIST = 'bw_val_watchlist_v3';
const STORAGE_ACTIVE = 'bw_val_active_v3';
const STORAGE_FMP_KEY = 'bw_val_fmp_key_v3';

const DEFAULT_AQN = {
  symbol: 'TSE:AQN',
  currency: 'CAD',
  price: 8.19,
  usdCad: 1.42405,
  currentEps: 0.52,
  currentRevPerShare: 3.62,
  ebitda: 1260000000,
  netDebt: 9340000000,
  shares: 769990872,
  fcfPerShare: 0.35,
  cfPerShare: 1.12,
  divPerShare: 0.364,
  buyDiscountPct: 15,
  epsForecast: [
    { year: 2026, val: 0.52 },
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
  history: {
    years: [2019, 2020, 2021, 2022, 2023, 2024, 2025],
    evEbitda: [null, null, 23.61, 16.12, 16.95, 14.90, 12.96],
    pe: [null, null, 21.50, null, 17.21, null, 17.24],
    ps: [null, null, 4.13, 1.70, 1.80, 1.49, 1.94],
    pcf: [null, null, 58.21, 7.42, 6.81, 7.07, 7.86],
    evSales: [null, null, 7.83, 5.39, 5.75, 5.30, 4.84],
    bookShare: [null, null, 10.31, 9.66, 8.99, 8.23, 7.72]
  },
  currentMultiples: {
    evEbitda: 12.79,
    pe: 15.75,
    ps: 1.71,
    pcf: 7.32,
    evSales: 4.46,
    bookShare: 7.94
  },
  floorMultiples: {
    evEbitda: 11.20,
    pe: 13.50,
    ps: 1.50,
    pcf: 6.20,
    evSales: 3.80,
    bookShare: 1.00
  },
  weights: {
    evEbitda: 40,
    pe: 20,
    pcf: 30,
    evSales: 5,
    ps: 5,
    bookShare: 0
  }
};

const METRIC_META = [
  { key: 'evEbitda', label: 'EV/EBITDA', featured: true },
  { key: 'pe', label: 'P/E', featured: true },
  { key: 'pcf', label: 'P/CashFlow', featured: true },
  { key: 'evSales', label: 'EV/Sales', featured: true },
  { key: 'ps', label: 'P/S', featured: false },
  { key: 'bookShare', label: 'Book/Share', featured: false }
];

let watchlist = [];
let stock = JSON.parse(JSON.stringify(DEFAULT_AQN));
let activeTab = 'multiples';
let toastTimer = null;

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

function calcMedian(arr) {
  const valid = arr.filter((v) => typeof v === 'number' && !isNaN(v) && v > 0).sort((a, b) => a - b);
  if (valid.length === 0) return 0;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 !== 0 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

function fmtPrice(v) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '$0.00';
  return '$' + Number(v).toFixed(2);
}

function fmtPct(v) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '0.00%';
  const sign = v > 0 ? '+' : '';
  return sign + Number(v).toFixed(2) + '%';
}

function computeModel() {
  const price = Number(stock.price) || 0;
  const eps26 = Number(stock.epsForecast?.[0]?.val) || Number(stock.currentEps) || 0;
  const eps27 = Number(stock.epsForecast?.[1]?.val) || 0;

  const pe = eps26 > 0 ? price / eps26 : stock.currentMultiples.pe;
  const fwdPe = eps27 > 0 ? price / eps27 : 0;
  const epsGrowth27 = eps26 > 0 && eps27 > 0 ? ((eps27 - eps26) / eps26) * 100 : 0;
  const peg = epsGrowth27 > 0 ? pe / epsGrowth27 : 0;

  const marketCap = price * (Number(stock.shares) || 0);
  const impliedEv = marketCap + (Number(stock.netDebt) || 0);
  const fcfYield = price > 0 ? ((Number(stock.fcfPerShare) || 0) / price) * 100 : 0;
  const divYield = price > 0 ? ((Number(stock.divPerShare) || 0) / price) * 100 : 0;

  const metricResults = {};
  let weightedIntrinsic = 0;
  let weightedFloor = 0;
  let totalWeight = 0;

  METRIC_META.forEach(({ key }) => {
    const med = calcMedian(stock.history[key] || []);
    const cur = Number(stock.currentMultiples[key]) || 0;
    const flrMult = Number(stock.floorMultiples[key]) || 0;
    const w = Number(stock.weights[key]) || 0;

    let upsidePct = 0;
    let priceTarget = price;
    let floorTarget = price;

    if (key === 'bookShare') {
      upsidePct = cur > 0 ? ((med - cur) / cur) * 100 : 0;
      priceTarget = price * (1 + upsidePct / 100);
      floorTarget = cur * flrMult;
    } else {
      upsidePct = cur > 0 ? ((med - cur) / cur) * 100 : 0;
      priceTarget = price * (1 + upsidePct / 100);
      floorTarget = cur > 0 ? price * (flrMult / cur) : price;
    }

    metricResults[key] = {
      median: med,
      current: cur,
      upsidePct,
      priceTarget,
      floorTarget,
      floorMult: flrMult,
      weight: w
    };

    weightedIntrinsic += priceTarget * (w / 100);
    weightedFloor += floorTarget * (w / 100);
    totalWeight += w;
  });

  const discount = (Number(stock.buyDiscountPct) || 15) / 100;
  const buyLimit = weightedIntrinsic * (1 - discount);
  const upsidePct = price > 0 ? ((weightedIntrinsic - price) / price) * 100 : 0;
  const downsidePct = price > 0 ? ((weightedFloor - price) / price) * 100 : 0;

  const impliedFwdPe26 = eps26 > 0 ? (stock.benchmarks?.dcf5yr || 7.69) / eps26 : 14.79;
  const fwdGuidanceTarget = eps26 * impliedFwdPe26;
  const fwdGuidancePct = price > 0 ? ((fwdGuidanceTarget - price) / price) * 100 : 0;

  return {
    price,
    pe,
    fwdPe,
    peg,
    marketCap,
    impliedEv,
    fcfYield,
    divYield,
    metricResults,
    weightedIntrinsic,
    weightedFloor,
    totalWeight,
    buyLimit,
    upsidePct,
    downsidePct,
    fwdGuidanceTarget,
    fwdGuidancePct
  };
}

function buildTicks() {
  const container = document.getElementById('gauge-ticks');
  if (!container || container.children.length > 0) return;
  for (let i = 0; i <= 28; i++) {
    const tick = document.createElement('span');
    if (i % 7 === 0) tick.className = 'major';
    container.appendChild(tick);
  }
}

function renderAll() {
  buildTicks();
  const res = computeModel();

  const symDisplay = document.getElementById('symbol-display');
  if (symDisplay) symDisplay.textContent = stock.symbol.replace(':', ': ');

  const currDisplay = document.getElementById('currency-display');
  if (currDisplay) currDisplay.textContent = stock.currency || 'USD';

  const priceInput = document.getElementById('price-input');
  if (priceInput && document.activeElement !== priceInput) {
    priceInput.value = res.price.toFixed(2);
  }

  const ratiosLine = document.getElementById('ratios-line');
  if (ratiosLine) {
    ratiosLine.textContent = `P/E ${res.pe.toFixed(2)} • Fwd P/E ${res.fwdPe.toFixed(2)} • PEG ${res.peg.toFixed(2)}`;
  }

  const badge = document.getElementById('upside-badge');
  if (badge) {
    badge.textContent = `${fmtPct(res.upsidePct)} Upside`;
    badge.classList.toggle('negative', res.upsidePct < 0);
  }

  const gCur = document.getElementById('gauge-current-val');
  const gInt = document.getElementById('gauge-intrinsic-val');
  const gFlr = document.getElementById('gauge-floor-val');
  const gBuy = document.getElementById('gauge-buy-val');
  const gDown = document.getElementById('gauge-downside-text');

  if (gCur) gCur.textContent = fmtPrice(res.price);
  if (gInt) gInt.textContent = fmtPrice(res.weightedIntrinsic);
  if (gFlr) gFlr.textContent = fmtPrice(res.weightedFloor);
  if (gBuy) gBuy.textContent = fmtPrice(res.buyLimit);
  if (gDown) gDown.textContent = `${fmtPct(res.downsidePct)} Downside`;

  const values = [res.weightedFloor, res.buyLimit, res.price, res.weightedIntrinsic].filter((v) => v > 0);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = Math.max(rawMax - rawMin, 0.5);
  const minAxis = rawMin - span * 0.14;
  const maxAxis = rawMax + span * 0.14;

  function toPct(val) {
    const pct = ((val - minAxis) / (maxAxis - minAxis)) * 100;
    return Math.max(6, Math.min(94, pct));
  }

  const flrPct = toPct(res.weightedFloor);
  const buyPct = toPct(res.buyLimit);
  const curPct = toPct(res.price);
  const intPct = toPct(res.weightedIntrinsic);

  const markerFlr = document.getElementById('marker-floor');
  const markerBuy = document.getElementById('marker-buy');
  const markerCur = document.getElementById('marker-current');
  const markerInt = document.getElementById('marker-intrinsic');

  if (markerFlr) markerFlr.style.left = `${flrPct}%`;
  if (markerBuy) markerBuy.style.left = `${buyPct}%`;
  if (markerCur) markerCur.style.left = `${curPct}%`;
  if (markerInt) markerInt.style.left = `${intPct}%`;

  const topCur = document.getElementById('top-label-current');
  const topInt = document.getElementById('top-label-intrinsic');
  const botFlr = document.getElementById('bot-label-floor');
  const botBuy = document.getElementById('bot-label-buy');

  if (topCur) topCur.style.left = `${Math.min(curPct, intPct - 18)}%`;
  if (topInt) topInt.style.left = `${Math.max(intPct, curPct + 18)}%`;
  if (botFlr) botFlr.style.left = `${Math.min(flrPct, buyPct - 18)}%`;
  if (botBuy) botBuy.style.left = `${Math.max(buyPct, flrPct + 18)}%`;

  renderWeightCards(res);
  renderMatrixTable(res);
  renderSummaryTab(res);
  renderForecastsTab(res);
  renderFundamentalsTab(res);
}

function renderWeightCards(res) {
  const grid = document.getElementById('weight-cards-grid');
  if (!grid) return;
  grid.innerHTML = '';

  METRIC_META.forEach(({ key, label }) => {
    const info = res.metricResults[key];
    const card = document.createElement('div');
    card.className = 'weight-card';
    card.innerHTML = `
      <div class="weight-card-title">${label}</div>
      <div class="weight-card-sub">
        <span>(${info.weight}%)</span>
        <span>Target ${fmtPrice(info.priceTarget)}</span>
      </div>
      <input type="range" class="weight-slider" min="0" max="100" step="5" value="${info.weight}" data-key="${key}" aria-label="${label} weight" />
    `;

    const slider = card.querySelector('.weight-slider');
    slider.addEventListener('input', (e) => {
      stock.weights[key] = Number(e.target.value);
      renderAll();
    });

    grid.appendChild(card);
  });

  const totalLabel = document.getElementById('total-weight-label');
  const totalCard = document.getElementById('total-weight-card');
  if (totalLabel) totalLabel.textContent = `Total Weight: ${res.totalWeight}%`;
  if (totalCard) {
    totalCard.classList.toggle('warn', res.totalWeight !== 100);
  }
}

function renderMatrixTable(res) {
  const head = document.getElementById('matrix-head');
  const body = document.getElementById('matrix-body');
  if (!head || !body) return;

  head.innerHTML = `
    <tr>
      <th>Year / Stat</th>
      ${METRIC_META.map((m) => `<th>${m.label}</th>`).join('')}
    </tr>
  `;

  body.innerHTML = '';

  stock.history.years.forEach((yr, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${yr}</td>`;
    METRIC_META.forEach(({ key }) => {
      const val = stock.history[key][idx];
      const td = document.createElement('td');
      td.innerHTML = `<input type="number" step="0.01" class="cell-input" value="${val !== null && val !== undefined ? val : ''}" placeholder="-" />`;
      td.querySelector('input').addEventListener('change', (e) => {
        const num = parseFloat(e.target.value);
        stock.history[key][idx] = isNaN(num) ? null : num;
        renderAll();
      });
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });

  const medTr = document.createElement('tr');
  medTr.className = 'stat-row';
  medTr.innerHTML = `<td>Median</td>` + METRIC_META.map(({ key }) => `<td>${res.metricResults[key].median.toFixed(2)}</td>`).join('');
  body.appendChild(medTr);

  const curTr = document.createElement('tr');
  curTr.innerHTML = `<td>Current 2026</td>`;
  METRIC_META.forEach(({ key }) => {
    const td = document.createElement('td');
    td.innerHTML = `<input type="number" step="0.01" class="cell-input" value="${stock.currentMultiples[key]}" />`;
    td.querySelector('input').addEventListener('change', (e) => {
      stock.currentMultiples[key] = parseFloat(e.target.value) || 0;
      renderAll();
    });
    curTr.appendChild(td);
  });
  body.appendChild(curTr);

  const upTr = document.createElement('tr');
  upTr.className = 'stat-row';
  upTr.innerHTML = `<td>Upside %</td>` + METRIC_META.map(({ key }) => `<td>${fmtPct(res.metricResults[key].upsidePct)}</td>`).join('');
  body.appendChild(upTr);

  const ptTr = document.createElement('tr');
  ptTr.className = 'stat-row';
  ptTr.innerHTML = `<td>Price Target</td>` + METRIC_META.map(({ key }) => `<td>${fmtPrice(res.metricResults[key].priceTarget)}</td>`).join('');
  body.appendChild(ptTr);

  const flrMultTr = document.createElement('tr');
  flrMultTr.innerHTML = `<td>Floor Mult</td>`;
  METRIC_META.forEach(({ key }) => {
    const td = document.createElement('td');
    td.innerHTML = `<input type="number" step="0.01" class="cell-input" value="${stock.floorMultiples[key]}" />`;
    td.querySelector('input').addEventListener('change', (e) => {
      stock.floorMultiples[key] = parseFloat(e.target.value) || 0;
      renderAll();
    });
    flrMultTr.appendChild(td);
  });
  body.appendChild(flrMultTr);

  const ftTr = document.createElement('tr');
  ftTr.className = 'stat-row';
  ftTr.innerHTML = `<td>Floor Target</td>` + METRIC_META.map(({ key }) => `<td>${fmtPrice(res.metricResults[key].floorTarget)}</td>`).join('');
  body.appendChild(ftTr);
}

function renderSummaryTab(res) {
  const acqGrid = document.getElementById('summary-acquisition-grid');
  if (acqGrid) {
    acqGrid.innerHTML = `
      <div class="kv-item"><div class="kv-label">Weighted Intrinsic Value</div><div class="kv-val blue">${fmtPrice(res.weightedIntrinsic)}</div></div>
      <div class="kv-item"><div class="kv-label">Weighted Floor Target</div><div class="kv-val red">${fmtPrice(res.weightedFloor)}</div></div>
      <div class="kv-item"><div class="kv-label">Buy Limit (${stock.buyDiscountPct}% Disc.)</div><div class="kv-val green">${fmtPrice(res.buyLimit)}</div></div>
      <div class="kv-item"><div class="kv-label">Sell Target (Fair)</div><div class="kv-val">${fmtPrice(res.weightedIntrinsic)}</div></div>
      <div class="kv-item"><div class="kv-label">Potential Upside</div><div class="kv-val green">${fmtPct(res.upsidePct)}</div></div>
      <div class="kv-item"><div class="kv-label">Potential Downside</div><div class="kv-val red">${fmtPct(res.downsidePct)}</div></div>
    `;
  }

  const benchGrid = document.getElementById('benchmarks-grid');
  if (benchGrid) {
    benchGrid.innerHTML = `
      <div class="field-box">
        <label>DCF Value (5 Yrs)</label>
        <input type="number" step="0.01" id="inp-dcf5" value="${stock.benchmarks.dcf5yr}" />
      </div>
      <div class="field-box">
        <label>Wall St Target (12M)</label>
        <input type="number" step="0.01" id="inp-ws12" value="${stock.benchmarks.wallSt12m}" />
      </div>
      <div class="field-box">
        <label>Multiples Value (12M)</label>
        <input type="number" step="0.01" id="inp-mult12" value="${stock.benchmarks.multiples12m}" />
      </div>
      <div class="field-box">
        <label>Buy Discount %</label>
        <input type="number" step="1" id="inp-disc" value="${stock.buyDiscountPct}" />
      </div>
    `;

    benchGrid.querySelector('#inp-dcf5').addEventListener('change', (e) => {
      stock.benchmarks.dcf5yr = parseFloat(e.target.value) || 0;
      renderAll();
    });
    benchGrid.querySelector('#inp-ws12').addEventListener('change', (e) => {
      stock.benchmarks.wallSt12m = parseFloat(e.target.value) || 0;
      renderAll();
    });
    benchGrid.querySelector('#inp-mult12').addEventListener('change', (e) => {
      stock.benchmarks.multiples12m = parseFloat(e.target.value) || 0;
      renderAll();
    });
    benchGrid.querySelector('#inp-disc').addEventListener('change', (e) => {
      stock.buyDiscountPct = parseFloat(e.target.value) || 15;
      renderAll();
    });
  }
}

function renderForecastsTab(res) {
  const epsBody = document.getElementById('eps-forecast-body');
  if (epsBody) {
    epsBody.innerHTML = '';
    const basePrice = res.price;
    const baseFwdPe = stock.epsForecast[0].val > 0 ? (stock.benchmarks.dcf5yr || 7.69) / stock.epsForecast[0].val : 14.79;

    stock.epsForecast.forEach((row, idx) => {
      const prev = idx > 0 ? stock.epsForecast[idx - 1].val : null;
      const gRate = prev && prev > 0 ? ((row.val - prev) / prev) * 100 : null;
      const impliedPrice = row.val * baseFwdPe;
      const totGrowth = basePrice > 0 ? ((impliedPrice - basePrice) / basePrice) * 100 : 0;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${row.year}</td>
        <td><input type="number" step="0.01" class="cell-input" value="${row.val}" /></td>
        <td>${gRate !== null ? gRate.toFixed(2) + '%' : '-'}</td>
        <td>${fmtPrice(impliedPrice)}</td>
        <td>${fmtPct(totGrowth)}</td>
      `;
      tr.querySelector('input').addEventListener('change', (e) => {
        stock.epsForecast[idx].val = parseFloat(e.target.value) || 0;
        renderAll();
      });
      epsBody.appendChild(tr);
    });
  }

  const revBody = document.getElementById('rev-forecast-body');
  if (revBody) {
    revBody.innerHTML = '';
    stock.revForecast.forEach((row, idx) => {
      const prev = idx > 0 ? stock.revForecast[idx - 1].val : null;
      const gRate = prev && prev > 0 ? ((row.val - prev) / prev) * 100 : null;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${row.year}</td>
        <td><input type="number" step="0.01" class="cell-input" value="${row.val}" /></td>
        <td>${gRate !== null ? gRate.toFixed(2) + '%' : '-'}</td>
      `;
      tr.querySelector('input').addEventListener('change', (e) => {
        stock.revForecast[idx].val = parseFloat(e.target.value) || 0;
        renderAll();
      });
      revBody.appendChild(tr);
    });
  }

  const scenBody = document.getElementById('pe-scenarios-body');
  if (scenBody) {
    scenBody.innerHTML = '';
    const eps27 = stock.epsForecast[1]?.val || 0;
    const eps29 = stock.epsForecast[3]?.val || 0;
    const items = [
      { key: 'conservative', label: 'Conservative' },
      { key: 'moderate', label: 'Moderate' },
      { key: 'bullish', label: 'Bullish' }
    ];

    items.forEach(({ key, label }) => {
      const mult = stock.peScenarios[key];
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${label}</td>
        <td><input type="number" step="0.01" class="cell-input" value="${mult}" /></td>
        <td>${fmtPrice(eps27 * mult)}</td>
        <td>${fmtPrice(eps29 * mult)}</td>
      `;
      tr.querySelector('input').addEventListener('change', (e) => {
        stock.peScenarios[key] = parseFloat(e.target.value) || 0;
        renderAll();
      });
      scenBody.appendChild(tr);
    });
  }
}

function renderFundamentalsTab(res) {
  const grid = document.getElementById('fundamentals-grid');
  if (!grid) return;

  const fields = [
    { key: 'currentEps', label: 'Current EPS', step: '0.01' },
    { key: 'currentRevPerShare', label: 'Revenue / Share', step: '0.01' },
    { key: 'fcfPerShare', label: 'FCF / Share (Fwd)', step: '0.01' },
    { key: 'cfPerShare', label: 'Cash Flow / Share', step: '0.01' },
    { key: 'divPerShare', label: 'Dividend / Share', step: '0.001' },
    { key: 'usdCad', label: 'USD/CAD Rate', step: '0.0001' },
    { key: 'ebitda', label: 'EBITDA', step: '1000000' },
    { key: 'netDebt', label: 'Net Debt', step: '1000000' },
    { key: 'shares', label: 'Outstanding Shares', step: '1000' }
  ];

  grid.innerHTML = '';
  fields.forEach(({ key, label, step }) => {
    const box = document.createElement('div');
    box.className = 'field-box';
    box.innerHTML = `
      <label>${label}</label>
      <input type="number" step="${step}" value="${stock[key]}" />
    `;
    box.querySelector('input').addEventListener('change', (e) => {
      stock[key] = parseFloat(e.target.value) || 0;
      renderAll();
    });
    grid.appendChild(box);
  });

  const extra = document.createElement('div');
  extra.className = 'field-box';
  extra.innerHTML = `
    <label>FCF Yield / Div Yield</label>
    <input type="text" readonly value="${res.fcfYield.toFixed(2)}% / ${res.divYield.toFixed(2)}%" />
  `;
  grid.appendChild(extra);
}

// --- Live Fetch (FX + FMP + Yahoo Fallback) ---
function normalizeTicker(raw) {
  const clean = raw.trim().toUpperCase();
  if (clean.startsWith('TSE:') || clean.startsWith('TSX:')) {
    return { display: clean, apiSymbol: clean.split(':')[1] + '.TO', currency: 'CAD' };
  }
  if (clean.endsWith('.TO') || clean.endsWith('.V')) {
    return { display: 'TSE:' + clean.split('.')[0], apiSymbol: clean, currency: 'CAD' };
  }
  return { display: clean, apiSymbol: clean, currency: 'USD' };
}

async function fetchUsdCadRate() {
  try {
    const r = await fetch('https://api.frankfurter.app/latest?from=USD&to=CAD');
    const d = await r.json();
    if (d && d.rates && d.rates.CAD) {
      stock.usdCad = Number(d.rates.CAD);
    }
  } catch {}
}

async function fetchTickerData(rawSymbol) {
  if (!rawSymbol) return;
  const { display, apiSymbol, currency } = normalizeTicker(rawSymbol);
  showToast(`Fetching ${display}...`);

  await fetchUsdCadRate();

  const fmpKey = (localStorage.getItem(STORAGE_FMP_KEY) || '').trim();
  if (fmpKey) {
    try {
      const [quoteRes, kmRes, estRes] = await Promise.all([
        fetch(`https://financialmodelingprep.com/api/v3/quote/${apiSymbol}?apikey=${fmpKey}`).then((r) => r.json()),
        fetch(`https://financialmodelingprep.com/api/v3/key-metrics/${apiSymbol}?limit=5&apikey=${fmpKey}`).then((r) => r.json()),
        fetch(`https://financialmodelingprep.com/api/v3/analyst-estimates/${apiSymbol}?limit=4&apikey=${fmpKey}`).then((r) => r.json())
      ]);

      if (Array.isArray(quoteRes) && quoteRes.length > 0) {
        const q = quoteRes[0];
        stock.symbol = display;
        stock.currency = currency;
        stock.price = Number(q.price) || stock.price;
        stock.currentEps = Number(q.eps) || stock.currentEps;
        stock.shares = Number(q.sharesOutstanding) || stock.shares;

        if (Array.isArray(kmRes) && kmRes.length > 0) {
          const ordered = [...kmRes].reverse();
          const years = ordered.map((item) => new Date(item.date).getFullYear());
          stock.history.years = years;
          stock.history.evEbitda = ordered.map((item) => Number(item.enterpriseValueOverEBITDA?.toFixed(2)) || null);
          stock.history.pe = ordered.map((item) => Number(item.peRatio?.toFixed(2)) || null);
          stock.history.ps = ordered.map((item) => Number(item.priceToSalesRatio?.toFixed(2)) || null);
          stock.history.pcf = ordered.map((item) => Number(item.pocfratio?.toFixed(2)) || null);
          stock.history.evSales = ordered.map((item) => Number(item.evToSales?.toFixed(2)) || null);
          stock.history.bookShare = ordered.map((item) => Number(item.bookValuePerShare?.toFixed(2)) || null);

          const latest = kmRes[0];
          stock.currentMultiples.evEbitda = Number(latest.enterpriseValueOverEBITDA?.toFixed(2)) || stock.currentMultiples.evEbitda;
          stock.currentMultiples.pe = Number(latest.peRatio?.toFixed(2)) || stock.currentMultiples.pe;
          stock.currentMultiples.ps = Number(latest.priceToSalesRatio?.toFixed(2)) || stock.currentMultiples.ps;
          stock.currentMultiples.pcf = Number(latest.pocfratio?.toFixed(2)) || stock.currentMultiples.pcf;
          stock.currentMultiples.evSales = Number(latest.evToSales?.toFixed(2)) || stock.currentMultiples.evSales;
          stock.currentMultiples.bookShare = Number(latest.bookValuePerShare?.toFixed(2)) || stock.currentMultiples.bookShare;
          stock.fcfPerShare = Number(latest.freeCashFlowPerShare?.toFixed(2)) || stock.fcfPerShare;
          stock.cfPerShare = Number(latest.operatingCashFlowPerShare?.toFixed(2)) || stock.cfPerShare;
        }

        if (Array.isArray(estRes) && estRes.length > 0) {
          estRes.slice(0, 4).forEach((e, i) => {
            if (stock.epsForecast[i] && e.estimatedEpsAvg) {
              stock.epsForecast[i].val = Number(e.estimatedEpsAvg.toFixed(2));
            }
          });
        }

        renderAll();
        showToast(`Loaded ${display} from FMP`);
        return;
      }
    } catch (err) {
      console.error('FMP error:', err);
    }
  }

  // Fallback: Yahoo Finance public chart endpoint via CORS proxy
  try {
    const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(`https://query1.finance.yahoo.com/v8/finance/chart/${apiSymbol}?interval=1d&range=5d`)}`;
    const res = await fetch(proxyUrl).then((r) => r.json());
    const parsed = JSON.parse(res.contents);
    const meta = parsed?.chart?.result?.[0]?.meta;
    if (meta && meta.regularMarketPrice) {
      stock.symbol = display;
      stock.currency = meta.currency || currency;
      stock.price = Number(meta.regularMarketPrice);
      renderAll();
      showToast(`Updated live price for ${display} (add FMP key in Settings for 5-yr history)`);
      return;
    }
  } catch (err) {
    console.error('Fallback fetch error:', err);
  }

  stock.symbol = display;
  stock.currency = currency;
  renderAll();
  showToast(`Switched to ${display} (USD/CAD: ${stock.usdCad.toFixed(4)})`);
}

// --- Watchlist & Persistence ---
function loadState() {
  try {
    const rawList = localStorage.getItem(STORAGE_WATCHLIST);
    watchlist = rawList ? JSON.parse(rawList) : [clone(DEFAULT_AQN)];
    const rawActive = localStorage.getItem(STORAGE_ACTIVE);
    if (rawActive) {
      stock = JSON.parse(rawActive);
    } else if (watchlist.length > 0) {
      stock = clone(watchlist[0]);
    }
  } catch {
    watchlist = [clone(DEFAULT_AQN)];
    stock = clone(DEFAULT_AQN);
  }
}

function saveCurrentToWatchlist() {
  const idx = watchlist.findIndex((s) => s.symbol.toUpperCase() === stock.symbol.toUpperCase());
  if (idx >= 0) {
    watchlist[idx] = clone(stock);
  } else {
    watchlist.push(clone(stock));
  }
  localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
  localStorage.setItem(STORAGE_ACTIVE, JSON.stringify(stock));
  showToast(`Saved ${stock.symbol} to Watchlist`);
}

function renderWatchlistModal() {
  const listEl = document.getElementById('watchlist-items');
  if (!listEl) return;
  listEl.innerHTML = '';

  watchlist.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'watch-row';
    row.innerHTML = `
      <div>
        <div class="watch-sym">${item.symbol}</div>
        <div class="watch-sub">${fmtPrice(item.price)} ${item.currency || ''}</div>
      </div>
      <button type="button" class="btn-outline" style="color:#fca5a5;border-color:rgba(239,68,68,0.35);">Remove</button>
    `;
    row.querySelector('div').addEventListener('click', () => {
      stock = clone(item);
      localStorage.setItem(STORAGE_ACTIVE, JSON.stringify(stock));
      document.getElementById('watchlist-modal').classList.add('hidden');
      renderAll();
      showToast(`Loaded ${stock.symbol}`);
    });
    row.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      watchlist.splice(idx, 1);
      localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
      renderWatchlistModal();
    });
    listEl.appendChild(row);
  });
}

// --- Event Listeners ---
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeTab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `tab-${activeTab}`);
    });
  });
});

const priceInputEl = document.getElementById('price-input');
if (priceInputEl) {
  priceInputEl.addEventListener('input', (e) => {
    stock.price = parseFloat(e.target.value) || 0;
    renderAll();
  });
}

const openSearchBtn = document.getElementById('open-search-btn');
const searchDrawer = document.getElementById('search-drawer');
const tickerInput = document.getElementById('ticker-input');
if (openSearchBtn && searchDrawer) {
  openSearchBtn.addEventListener('click', () => {
    searchDrawer.classList.toggle('hidden');
    if (!searchDrawer.classList.contains('hidden') && tickerInput) {
      tickerInput.focus();
    }
  });
}

const fetchBtn = document.getElementById('fetch-ticker-btn');
if (fetchBtn && tickerInput) {
  fetchBtn.addEventListener('click', () => {
    fetchTickerData(tickerInput.value);
    searchDrawer.classList.add('hidden');
  });
  tickerInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fetchBtn.click();
    }
  });
}

const saveWatchBtn = document.getElementById('save-watchlist-btn');
if (saveWatchBtn) saveWatchBtn.addEventListener('click', saveCurrentToWatchlist);

const openWatchBtn = document.getElementById('open-watchlist-btn');
const watchModal = document.getElementById('watchlist-modal');
if (openWatchBtn && watchModal) {
  openWatchBtn.addEventListener('click', () => {
    renderWatchlistModal();
    watchModal.classList.remove('hidden');
  });
}
const closeWatchBtn = document.getElementById('close-watchlist-btn');
if (closeWatchBtn && watchModal) {
  closeWatchBtn.addEventListener('click', () => watchModal.classList.add('hidden'));
}

const openSettingsBtn = document.getElementById('open-settings-btn');
const settingsModal = document.getElementById('settings-modal');
const fmpKeyInput = document.getElementById('fmp-key-input');
if (openSettingsBtn && settingsModal) {
  openSettingsBtn.addEventListener('click', () => {
    if (fmpKeyInput) fmpKeyInput.value = localStorage.getItem(STORAGE_FMP_KEY) || '';
    settingsModal.classList.remove('hidden');
  });
}
const closeSettingsBtn = document.getElementById('close-settings-btn');
if (closeSettingsBtn && settingsModal) {
  closeSettingsBtn.addEventListener('click', () => settingsModal.classList.add('hidden'));
}
const saveSettingsBtn = document.getElementById('save-settings-btn');
if (saveSettingsBtn && fmpKeyInput && settingsModal) {
  saveSettingsBtn.addEventListener('click', () => {
    localStorage.setItem(STORAGE_FMP_KEY, fmpKeyInput.value.trim());
    settingsModal.classList.add('hidden');
    showToast('API Key saved');
  });
}

const resetPresetBtn = document.getElementById('reset-preset-btn');
if (resetPresetBtn) {
  resetPresetBtn.addEventListener('click', () => {
    stock = clone(DEFAULT_AQN);
    renderAll();
    settingsModal.classList.add('hidden');
    showToast('Reset to TSE:AQN preset');
  });
}

const exportJsonBtn = document.getElementById('export-json-btn');
if (exportJsonBtn) {
  exportJsonBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ watchlist, active: stock }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluewave-valuation-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  });
}

const importJsonBtn = document.getElementById('import-json-btn');
const importJsonFile = document.getElementById('import-json-file');
if (importJsonBtn && importJsonFile) {
  importJsonBtn.addEventListener('click', () => importJsonFile.click());
  importJsonFile.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed.watchlist)) watchlist = parsed.watchlist;
      if (parsed.active) stock = parsed.active;
      localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
      localStorage.setItem(STORAGE_ACTIVE, JSON.stringify(stock));
      renderAll();
      settingsModal.classList.add('hidden');
      showToast('Backup restored');
    } catch {
      showToast('Invalid backup file');
    }
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

loadState();
renderAll();
