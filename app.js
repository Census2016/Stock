const STORAGE_WATCHLIST = 'bw_val_watchlist_v5';
const STORAGE_ACTIVE = 'bw_val_active_v5';
const STORAGE_API_KEY = 'bw_val_fmp_key_v5';

const DEFAULT_AQN = {
  symbol: 'TSE:AQN',
  currency: 'CAD',
  reportingCurrency: 'USD',
  price: 8.19,
  fxRate: 1.42405,
  eps: 0.52,
  revenuePerShare: 3.62,
  ebitda: 1260000000,
  netDebt: 9340000000,
  shares: 769990872,
  fcfPerShare: 0.35,
  cashFlowPerShare: 1.12,
  dividendPerShare: 0.364,
  bookPerShare: 7.94,
  buyDiscountPct: 15,
  alphaspreadDcf: 7.79,
  wallStTarget: 9.62,
  multiplesTarget: 9.62,
  forecasts: {
    years: [2026, 2027, 2028, 2029],
    eps: [0.52, 0.58, 0.64, 0.65],
    rev: [3.62, 3.77, 3.94, 4.00],
    forwardPeBase: 14.79
  },
  multiples: {
    years: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
    evEbitda: [null, null, 23.61, 16.12, 16.95, 14.90, 12.96, 12.79],
    pe:       [null, null, 21.50, null,  17.21, null,  17.24, 15.75],
    ps:       [null, null, 4.13,  1.70,  1.80,  1.49,  1.94,  1.71],
    pcf:      [null, null, 58.21, 7.42,  6.81,  7.07,  7.86,  7.32],
    evSales:  [null, null, 7.83,  5.39,  5.75,  5.30,  4.84,  4.46],
    bookSh:   [null, null, 10.31, 9.66,  8.99,  8.23,  7.72,  7.94]
  },
  floorMultiples: {
    evEbitda: 11.2,
    pe: 13.5,
    ps: 1.5,
    pcf: 6.20,
    evSales: 3.8,
    bookSh: 1.00
  },
  weights: {
    evEbitda: 40,
    pe: 20,
    pcf: 30,
    evSales: 5,
    ps: 5,
    bookSh: 0
  }
};

const METRIC_META = [
  { key: 'evEbitda', label: 'EV/EBITDA', short: 'EV/EBITDA' },
  { key: 'pe',       label: 'P/E',       short: 'P/E' },
  { key: 'pcf',      label: 'P/CashFlow',short: 'P/CF' },
  { key: 'evSales',  label: 'EV/Sales',  short: 'EV/Sales' },
  { key: 'ps',       label: 'P/S',       short: 'P/S' },
  { key: 'bookSh',   label: 'Book/Share',short: 'Book/Sh' }
];

let state = JSON.parse(JSON.stringify(DEFAULT_AQN));
let watchlist = [];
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

function fmtMoney(v) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '$0.00';
  return '$' + Number(v).toFixed(2);
}

function fmtPct(v, showPlus = true) {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return '0.00%';
  const sign = v > 0 && showPlus ? '+' : '';
  return `${sign}${Number(v).toFixed(2)}%`;
}

function fmtCompact(v) {
  if (!v || isNaN(v)) return '$0';
  const abs = Math.abs(v);
  if (abs >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
  return '$' + Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function calcMedian(arr) {
  const valid = arr.filter((x) => x !== null && x !== undefined && !isNaN(x) && Number(x) > 0).map(Number);
  if (valid.length === 0) return 0;
  valid.sort((a, b) => a - b);
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 !== 0 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

function loadStorage() {
  try {
    const wl = localStorage.getItem(STORAGE_WATCHLIST);
    watchlist = wl ? JSON.parse(wl) : [clone(DEFAULT_AQN)];
    if (!Array.isArray(watchlist) || watchlist.length === 0) {
      watchlist = [clone(DEFAULT_AQN)];
    }
    const active = localStorage.getItem(STORAGE_ACTIVE);
    if (active) {
      const parsed = JSON.parse(active);
      state = { ...clone(DEFAULT_AQN), ...parsed };
    } else {
      state = clone(watchlist[0]);
    }
  } catch {
    watchlist = [clone(DEFAULT_AQN)];
    state = clone(DEFAULT_AQN);
  }
}

function persistActive() {
  try {
    localStorage.setItem(STORAGE_ACTIVE, JSON.stringify(state));
  } catch {}
}

function saveToWatchlist() {
  const idx = watchlist.findIndex((item) => item.symbol.toUpperCase() === state.symbol.toUpperCase());
  if (idx >= 0) {
    watchlist[idx] = clone(state);
  } else {
    watchlist.unshift(clone(state));
  }
  localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
  persistActive();
  showToast(`Saved ${state.symbol} to Watchlist`);
}

function computeValuation() {
  const price = Number(state.price) || 0;
  const eps = Number(state.eps) || 0;
  const rev = Number(state.revenuePerShare) || 0;
  const cf = Number(state.cashFlowPerShare) || 0;
  const fcf = Number(state.fcfPerShare) || 0;
  const div = Number(state.dividendPerShare) || 0;
  const book = Number(state.bookPerShare) || 0;
  const shares = Number(state.shares) || 0;
  const netDebt = Number(state.netDebt) || 0;
  const ebitda = Number(state.ebitda) || 0;
  const fx = state.currency !== state.reportingCurrency ? (Number(state.fxRate) || 1) : 1;

  const marketCap = price * shares;
  const impliedEv = marketCap + netDebt;

  const currentPe = eps > 0 ? price / eps : (Number(state.multiples.pe[7]) || 0);
  const eps2027 = Number(state.forecasts.eps[1]) || eps;
  const forwardPe = eps2027 > 0 ? price / eps2027 : currentPe;
  const growth2027 = eps > 0 && eps2027 > 0 ? ((eps2027 - eps) / eps) * 100 : 0;
  const pegRatio = growth2027 > 0 ? currentPe / growth2027 : 0;

  const currentPs = Number(state.multiples.ps[7]) || (rev > 0 ? price / rev : 0);
  const currentPcf = cf > 0 ? price / cf : (Number(state.multiples.pcf[7]) || 0);
  const currentEvEbitda = Number(state.multiples.evEbitda[7]) || (ebitda > 0 ? impliedEv / (ebitda * fx) : 0);
  const currentEvSales = Number(state.multiples.evSales[7]) || 0;
  const currentBookSh = Number(state.multiples.bookSh[7]) || book;

  const fcfYield = price > 0 ? (fcf / price) * 100 : 0;
  const divYield = price > 0 ? (div / price) * 100 : 0;

  const metricResults = {};
  let totalWeight = 0;
  let weightedIntrinsic = 0;
  let weightedFloor = 0;

  METRIC_META.forEach(({ key }) => {
    const histSlice = (state.multiples[key] || []).slice(0, 7);
    const median = calcMedian(histSlice);
    let currentVal = 0;
    if (key === 'evEbitda') currentVal = currentEvEbitda;
    else if (key === 'pe') currentVal = currentPe;
    else if (key === 'ps') currentVal = currentPs;
    else if (key === 'pcf') currentVal = currentPcf;
    else if (key === 'evSales') currentVal = currentEvSales;
    else if (key === 'bookSh') currentVal = currentBookSh;

    const upsidePct = currentVal > 0 && median > 0 ? ((median - currentVal) / currentVal) * 100 : 0;
    const targetPrice = currentVal > 0 && median > 0 ? price * (median / currentVal) : price;

    const floorMult = Number(state.floorMultiples[key]) || 0;
    let floorPrice = price;
    if (key === 'bookSh') {
      floorPrice = currentBookSh * floorMult;
    } else if (currentVal > 0 && floorMult > 0) {
      floorPrice = price * (floorMult / currentVal);
    }

    const w = Number(state.weights[key]) || 0;
    totalWeight += w;
    weightedIntrinsic += targetPrice * (w / 100);
    weightedFloor += floorPrice * (w / 100);

    metricResults[key] = {
      median,
      current: currentVal,
      upsidePct,
      targetPrice,
      floorPrice,
      floorMult,
      weight: w
    };
  });

  if (totalWeight > 0 && totalWeight !== 100) {
    weightedIntrinsic = weightedIntrinsic * (100 / totalWeight);
    weightedFloor = weightedFloor * (100 / totalWeight);
  }

  const discPct = Math.max(0, Math.min(90, Number(state.buyDiscountPct) || 15));
  const buyLimit = weightedIntrinsic * (1 - discPct / 100);
  const potentialUpside = price > 0 ? ((weightedIntrinsic - price) / price) * 100 : 0;
  const potentialDownside = price > 0 ? ((weightedFloor - price) / price) * 100 : 0;

  const fwdBasePe = Number(state.forecasts.forwardPeBase) || forwardPe || currentPe;
  const fwdGuidancePrice = eps * fwdBasePe;
  const fwdGuidanceUpside = price > 0 ? ((fwdGuidancePrice - price) / price) * 100 : 0;

  return {
    price,
    marketCap,
    impliedEv,
    currentPe,
    forwardPe,
    pegRatio,
    currentPs,
    currentPcf,
    currentEvEbitda,
    currentEvSales,
    currentBookSh,
    fcfYield,
    divYield,
    metricResults,
    totalWeight,
    weightedIntrinsic,
    weightedFloor,
    buyLimit,
    potentialUpside,
    potentialDownside,
    fwdGuidancePrice,
    fwdGuidanceUpside
  };
}

function updateGaugePositions(v) {
  const values = [v.weightedFloor, v.buyLimit, v.price, v.weightedIntrinsic].filter((x) => x > 0);
  if (values.length === 0) return;

  const minVal = Math.min(...values) * 0.94;
  const maxVal = Math.max(...values) * 1.05;
  const span = Math.max(maxVal - minVal, 0.01);

  const toPct = (val) => {
    const raw = ((val - minVal) / span) * 100;
    return Math.max(8, Math.min(92, raw));
  };

  const pFloor = toPct(v.weightedFloor);
  const pBuy = toPct(v.buyLimit);
  const pCurr = toPct(v.price);
  const pInt = toPct(v.weightedIntrinsic);

  const setLeft = (id, pct) => {
    const el = document.getElementById(id);
    if (el) el.style.left = `${pct}%`;
  };

  setLeft('marker-floor', pFloor);
  setLeft('marker-buy', pBuy);
  setLeft('marker-current', pCurr);
  setLeft('marker-intrinsic', pInt);

  setLeft('lbl-current-wrap', Math.max(14, Math.min(82, pCurr)));
  setLeft('lbl-intrinsic-wrap', Math.max(22, Math.min(88, pInt)));
  setLeft('lbl-floor-wrap', Math.max(12, Math.min(78, pFloor)));
  setLeft('lbl-buy-wrap', Math.max(18, Math.min(86, pBuy)));
}

function renderWeightGrid(v) {
  const grid = document.getElementById('weight-cards-grid');
  if (!grid) return;

  if (grid.children.length === 0) {
    METRIC_META.forEach(({ key, label }) => {
      const card = document.createElement('div');
      card.className = 'weight-card';
      card.innerHTML = `
        <div class="wc-title">${label}</div>
        <div class="wc-sub" id="wc-sub-${key}">(0%) Target $0.00</div>
        <input type="range" class="wc-slider" id="wc-slider-${key}" min="0" max="100" step="5" value="${state.weights[key] || 0}" />
      `;
      const slider = card.querySelector('input');
      slider.addEventListener('input', (e) => {
        state.weights[key] = Number(e.target.value);
        persistActive();
        renderAll();
      });
      grid.appendChild(card);
    });
  }

  METRIC_META.forEach(({ key }) => {
    const res = v.metricResults[key];
    const sub = document.getElementById(`wc-sub-${key}`);
    const slider = document.getElementById(`wc-slider-${key}`);
    if (sub && res) {
      sub.textContent = `(${res.weight}%) Target ${fmtMoney(res.targetPrice)}`;
    }
    if (slider) {
      slider.value = state.weights[key] || 0;
    }
  });

  const totalText = document.getElementById('total-weight-val');
  const totalBox = document.getElementById('total-weight-banner');
  if (totalText) totalText.textContent = `${v.totalWeight}%`;
  if (totalBox) {
    totalBox.classList.toggle('warn', v.totalWeight !== 100);
  }
}

function renderMultiplesMatrix(v) {
  const table = document.getElementById('multiples-matrix-table');
  if (!table) return;

  const headerCols = METRIC_META.map((m) => `<th>${m.short}</th>`).join('');
  let bodyRows = '';

  state.multiples.years.forEach((yr, idx) => {
    const cells = METRIC_META.map(({ key }) => {
      const val = state.multiples[key][idx];
      return `<td><input type="number" step="0.01" class="cell-input mult-inp" data-key="${key}" data-idx="${idx}" value="${val !== null && val !== undefined ? val : ''}" placeholder="—" /></td>`;
    }).join('');
    bodyRows += `<tr><td>${yr}</td>${cells}</tr>`;
  });

  const medCells = METRIC_META.map(({ key }) => `<td>${v.metricResults[key].median.toFixed(2)}</td>`).join('');
  bodyRows += `<tr class="summary-row"><td>Median</td>${medCells}</tr>`;

  const upCells = METRIC_META.map(({ key }) => {
    const u = v.metricResults[key].upsidePct;
    return `<td class="${u >= 0 ? 'pos-text' : 'neg-text'}">${fmtPct(u)}</td>`;
  }).join('');
  bodyRows += `<tr class="summary-row"><td>Upside %</td>${upCells}</tr>`;

  const tgtCells = METRIC_META.map(({ key }) => `<td class="pos-text">${fmtMoney(v.metricResults[key].targetPrice)}</td>`).join('');
  bodyRows += `<tr class="summary-row"><td>Target</td>${tgtCells}</tr>`;

  const floorMultCells = METRIC_META.map(({ key }) => {
    return `<td><input type="number" step="0.01" class="cell-input floor-inp" data-key="${key}" value="${state.floorMultiples[key] ?? ''}" /></td>`;
  }).join('');
  bodyRows += `<tr><td>Floor Mult</td>${floorMultCells}</tr>`;

  const floorTgtCells = METRIC_META.map(({ key }) => `<td class="neg-text">${fmtMoney(v.metricResults[key].floorPrice)}</td>`).join('');
  bodyRows += `<tr class="summary-row"><td>Floor $</td>${floorTgtCells}</tr>`;

  table.innerHTML = `<thead><tr><th>Year</th>${headerCols}</tr></thead><tbody>${bodyRows}</tbody>`;

  table.querySelectorAll('.mult-inp').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const k = e.target.dataset.key;
      const i = Number(e.target.dataset.idx);
      const raw = e.target.value.trim();
      state.multiples[k][i] = raw === '' ? null : Number(raw);
      persistActive();
      renderAll();
    });
  });

  table.querySelectorAll('.floor-inp').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const k = e.target.dataset.key;
      state.floorMultiples[k] = Number(e.target.value) || 0;
      persistActive();
      renderAll();
    });
  });
}

function renderSummaryTab(v) {
  const kvList = document.getElementById('summary-kv-list');
  if (kvList) {
    const items = [
      { label: 'Weighted Intrinsic', val: fmtMoney(v.weightedIntrinsic) },
      { label: 'Weighted Floor', val: fmtMoney(v.weightedFloor) },
      { label: `Buy Limit (-${state.buyDiscountPct || 15}%)`, val: fmtMoney(v.buyLimit) },
      { label: 'Fwd EPS & P/E Target', val: `${fmtMoney(v.fwdGuidancePrice)} (${fmtPct(v.fwdGuidanceUpside)})` },
      { label: 'FCF Yield', val: fmtPct(v.fcfYield, false) },
      { label: 'Dividend Yield', val: fmtPct(v.divYield, false) }
    ];
    kvList.innerHTML = items.map((it) => `
      <div class="kv-item">
        <div class="kv-label">${it.label}</div>
        <div class="kv-val">${it.val}</div>
      </div>
    `).join('');
  }

  const scenTable = document.getElementById('pe-scenarios-table');
  if (scenTable) {
    const validPe = (state.multiples.pe || []).slice(0, 7).filter((x) => x !== null && x > 0).sort((a, b) => a - b);
    const consPe = validPe.length ? Math.min(...validPe) * 0.753 : 12.96;
    const modPe = v.metricResults.pe ? v.metricResults.pe.median * 0.935 : 16.12;
    const bullPe = validPe.length ? Math.max(...validPe) * 1.098 : 23.61;
    const eps27 = Number(state.forecasts.eps[1]) || v.price / 14.12;
    const eps29 = Number(state.forecasts.eps[3]) || eps27;

    const scenarios = [
      { name: 'Conservative', pe: consPe },
      { name: 'Moderate', pe: modPe },
      { name: 'Bullish', pe: bullPe }
    ];

    scenTable.innerHTML = `
      <thead><tr><th>Scenario</th><th>P/E</th><th>2027 Est</th><th>2029 Est</th></tr></thead>
      <tbody>
        ${scenarios.map((s) => `
          <tr>
            <td>${s.name}</td>
            <td>${s.pe.toFixed(2)}</td>
            <td>${fmtMoney(eps27 * s.pe)}</td>
            <td>${fmtMoney(eps29 * s.pe)}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
  }
}

function renderForecastsTab(v) {
  const epsTable = document.getElementById('eps-forecast-table');
  if (epsTable) {
    const baseFwdPe = Number(state.forecasts.forwardPeBase) || v.forwardPe || v.currentPe || 14.79;
    const rows = state.forecasts.years.map((yr, idx) => {
      const epsVal = Number(state.forecasts.eps[idx]) || 0;
      const prevEps = idx > 0 ? (Number(state.forecasts.eps[idx - 1]) || 0) : 0;
      const growth = idx > 0 && prevEps > 0 ? ((epsVal - prevEps) / prevEps) * 100 : null;
      const impPrice = epsVal * baseFwdPe;
      const totGrowth = v.price > 0 ? ((impPrice - v.price) / v.price) * 100 : 0;
      return `
        <tr>
          <td>${yr}</td>
          <td><input type="number" step="0.01" class="cell-input eps-fc-inp" data-idx="${idx}" value="${epsVal}" /></td>
          <td>${growth !== null ? growth.toFixed(2) + '%' : '—'}</td>
          <td>${fmtMoney(impPrice)}</td>
          <td class="${totGrowth >= 0 ? 'pos-text' : 'neg-text'}">${fmtPct(totGrowth)}</td>
        </tr>
      `;
    }).join('');

    epsTable.innerHTML = `
      <thead><tr><th>Year</th><th>EPS</th><th>YoY %</th><th>Implied $</th><th>Total %</th></tr></thead>
      <tbody>${rows}</tbody>
    `;

    epsTable.querySelectorAll('.eps-fc-inp').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const i = Number(e.target.dataset.idx);
        state.forecasts.eps[i] = Number(e.target.value) || 0;
        if (i === 0) state.eps = state.forecasts.eps[0];
        persistActive();
        renderAll();
      });
    });
  }

  const revTable = document.getElementById('rev-forecast-table');
  if (revTable) {
    const rows = state.forecasts.years.map((yr, idx) => {
      const revVal = Number(state.forecasts.rev[idx]) || 0;
      const prevRev = idx > 0 ? (Number(state.forecasts.rev[idx - 1]) || 0) : 0;
      const growth = idx > 0 && prevRev > 0 ? ((revVal - prevRev) / prevRev) * 100 : null;
      return `
        <tr>
          <td>${yr}</td>
          <td><input type="number" step="0.01" class="cell-input rev-fc-inp" data-idx="${idx}" value="${revVal}" /></td>
          <td>${growth !== null ? growth.toFixed(2) + '%' : '—'}</td>
        </tr>
      `;
    }).join('');

    revTable.innerHTML = `
      <thead><tr><th>Year</th><th>Rev / Sh</th><th>Growth %</th></tr></thead>
      <tbody>${rows}</tbody>
    `;

    revTable.querySelectorAll('.rev-fc-inp').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const i = Number(e.target.dataset.idx);
        state.forecasts.rev[i] = Number(e.target.value) || 0;
        if (i === 0) state.revenuePerShare = state.forecasts.rev[0];
        persistActive();
        renderAll();
      });
    });
  }
}

function syncFundamentalsTab(v) {
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) {
      el.value = val ?? '';
    }
  };

  setVal('fund-trade-curr', state.currency);
  setVal('fund-rep-curr', state.reportingCurrency || 'USD');
  setVal('fund-fx', state.fxRate);
  setVal('fund-eps', state.eps);
  setVal('fund-rev', state.revenuePerShare);
  setVal('fund-ebitda', state.ebitda);
  setVal('fund-netdebt', state.netDebt);
  setVal('fund-shares', state.shares);
  setVal('fund-cf', state.cashFlowPerShare);
  setVal('fund-fcf', state.fcfPerShare);
  setVal('fund-div', state.dividendPerShare);
  setVal('fund-book', state.bookPerShare);

  setVal('bench-dcf', state.alphaspreadDcf);
  setVal('bench-wallst', state.wallStTarget);
  setVal('bench-mult', state.multiplesTarget);
  setVal('buy-discount-input', state.buyDiscountPct);

  const derivedEl = document.getElementById('derived-fundamentals-list');
  if (derivedEl) {
    derivedEl.innerHTML = `
      <div class="kv-item">
        <div class="kv-label">Market Cap</div>
        <div class="kv-val">${fmtCompact(v.marketCap)}</div>
      </div>
      <div class="kv-item">
        <div class="kv-label">Implied EV</div>
        <div class="kv-val">${fmtCompact(v.impliedEv)}</div>
      </div>
    `;
  }
}

function renderAll() {
  const v = computeValuation();

  const symEl = document.getElementById('display-ticker');
  const subEl = document.getElementById('hero-ratios');
  const priceInp = document.getElementById('current-price-input');
  const currEl = document.getElementById('display-currency');
  const pillEl = document.getElementById('hero-upside-pill');

  if (symEl) symEl.textContent = state.symbol.replace(':', ': ');
  if (subEl) {
    subEl.textContent = `P/E ${v.currentPe.toFixed(2)} • Fwd ${v.forwardPe.toFixed(2)} • PEG ${v.pegRatio.toFixed(2)}`;
  }
  if (priceInp && document.activeElement !== priceInp) {
    priceInp.value = Number(state.price).toFixed(2);
  }
  if (currEl) currEl.textContent = state.currency;

  if (pillEl) {
    pillEl.textContent = `${fmtPct(v.potentialUpside)} Upside`;
    pillEl.classList.toggle('positive', v.potentialUpside >= 0);
    pillEl.classList.toggle('negative', v.potentialUpside < 0);
  }

  const fxDisp = document.getElementById('fx-rate-display');
  const fxBadge = document.getElementById('acq-fx-badge');
  if (fxDisp) fxDisp.textContent = Number(state.fxRate).toFixed(4);
  if (fxBadge) fxBadge.textContent = `USD/CAD ${Number(state.fxRate).toFixed(4)}`;

  const setText = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setText('lbl-current-val', fmtMoney(v.price));
  setText('lbl-intrinsic-val', fmtMoney(v.weightedIntrinsic));
  setText('lbl-floor-val', fmtMoney(v.weightedFloor));
  setText('lbl-buy-val', fmtMoney(v.buyLimit));

  const downLine = document.getElementById('acq-downside-line');
  if (downLine) {
    downLine.textContent = `${fmtPct(v.potentialDownside)} Downside`;
    downLine.style.color = v.potentialDownside >= 0 ? '#34d399' : '#f87171';
  }

  updateGaugePositions(v);
  renderWeightGrid(v);
  renderMultiplesMatrix(v);
  renderSummaryTab(v);
  renderForecastsTab(v);
  syncFundamentalsTab(v);
}

// --- Live Ticker & FX Lookup ---
function normalizeTicker(rawInput) {
  let clean = rawInput.trim().toUpperCase();
  let isCanadian = false;
  let apiSymbol = clean;

  if (clean.startsWith('TSE:') || clean.startsWith('TSX:')) {
    const base = clean.split(':')[1];
    apiSymbol = `${base}.TO`;
    isCanadian = true;
  } else if (clean.startsWith('CVE:') || clean.startsWith('TSXV:')) {
    const base = clean.split(':')[1];
    apiSymbol = `${base}.V`;
    isCanadian = true;
  } else if (clean.endsWith('.TO') || clean.endsWith('.V')) {
    isCanadian = true;
    const base = clean.split('.')[0];
    clean = `TSE:${base}`;
  }

  return { displaySymbol: clean, apiSymbol, isCanadian };
}

async function fetchLiveFxRate() {
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=CAD');
    const data = await res.json();
    if (data && data.rates && data.rates.CAD) {
      return Number(data.rates.CAD);
    }
  } catch {}
  return state.fxRate || 1.42405;
}

async function fetchStockFromWeb(rawTicker) {
  const { displaySymbol, apiSymbol, isCanadian } = normalizeTicker(rawTicker);
  const fmpKey = (localStorage.getItem(STORAGE_API_KEY) || '').trim();

  showToast(`Fetching ${displaySymbol}...`);
  const fx = await fetchLiveFxRate();

  if (fmpKey) {
    try {
      const base = 'https://financialmodelingprep.com/api/v3';
      const [quoteRes, metricsRes, incomeRes, bsRes, estRes, ptRes] = await Promise.all([
        fetch(`${base}/quote/${encodeURIComponent(apiSymbol)}?apikey=${fmpKey}`).then((r) => r.json()),
        fetch(`${base}/key-metrics/${encodeURIComponent(apiSymbol)}?limit=6&apikey=${fmpKey}`).then((r) => r.json()),
        fetch(`${base}/income-statement/${encodeURIComponent(apiSymbol)}?limit=6&apikey=${fmpKey}`).then((r) => r.json()),
        fetch(`${base}/balance-sheet-statement/${encodeURIComponent(apiSymbol)}?limit=6&apikey=${fmpKey}`).then((r) => r.json()),
        fetch(`${base}/analyst-estimates/${encodeURIComponent(apiSymbol)}?limit=4&apikey=${fmpKey}`).then((r) => r.json()),
        fetch(`${base}/price-target-consensus/${encodeURIComponent(apiSymbol)}?apikey=${fmpKey}`).then((r) => r.json())
      ]);

      if (Array.isArray(quoteRes) && quoteRes.length > 0 && quoteRes[0].price) {
        const q = quoteRes[0];
        const newState = clone(DEFAULT_AQN);
        newState.symbol = displaySymbol;
        newState.currency = isCanadian ? 'CAD' : 'USD';
        newState.fxRate = fx;
        newState.price = Number(q.price);
        newState.eps = Number(q.eps) || 0;
        newState.shares = Number(q.sharesOutstanding) || 0;

        if (Array.isArray(incomeRes) && incomeRes.length > 0) {
          const latestInc = incomeRes[0];
          newState.reportingCurrency = latestInc.reportedCurrency || 'USD';
          newState.ebitda = Number(latestInc.ebitda) || 0;
          if (newState.shares > 0 && latestInc.revenue) {
            newState.revenuePerShare = Number(latestInc.revenue) / newState.shares;
          }
        }

        if (Array.isArray(bsRes) && bsRes.length > 0) {
          const latestBs = bsRes[0];
          newState.netDebt = Number(latestBs.netDebt) || ((Number(latestBs.totalDebt) || 0) - (Number(latestBs.cashAndShortTermInvestments) || 0));
        }

        if (Array.isArray(metricsRes) && metricsRes.length > 0) {
          const m0 = metricsRes[0];
          newState.fcfPerShare = Number(m0.freeCashFlowPerShare) || 0;
          newState.cashFlowPerShare = Number(m0.operatingCashFlowPerShare) || 0;
          newState.bookPerShare = Number(m0.bookValuePerShare) || 0;
          newState.dividendPerShare = (Number(m0.dividendYield) || 0) * newState.price;

          const reversed = [...metricsRes].reverse();
          const startSlot = Math.max(0, 8 - reversed.length);
          reversed.forEach((m, i) => {
            const slot = startSlot + i;
            if (slot < 8) {
              newState.multiples.evEbitda[slot] = m.enterpriseValueOverEBITDA ? Number(Number(m.enterpriseValueOverEBITDA).toFixed(2)) : null;
              newState.multiples.pe[slot] = m.peRatio ? Number(Number(m.peRatio).toFixed(2)) : null;
              newState.multiples.ps[slot] = m.priceToSalesRatio ? Number(Number(m.priceToSalesRatio).toFixed(2)) : null;
              newState.multiples.pcf[slot] = m.pocfratio ? Number(Number(m.pocfratio).toFixed(2)) : null;
              newState.multiples.evSales[slot] = m.evToSales ? Number(Number(m.evToSales).toFixed(2)) : null;
              newState.multiples.bookSh[slot] = m.bookValuePerShare ? Number(Number(m.bookValuePerShare).toFixed(2)) : null;
            }
          });
        }

        if (Array.isArray(estRes) && estRes.length > 0) {
          estRes.slice(0, 4).forEach((est, idx) => {
            if (est.estimatedEpsAvg) newState.forecasts.eps[idx] = Number(Number(est.estimatedEpsAvg).toFixed(2));
            if (est.estimatedRevenueAvg && newState.shares > 0) {
              newState.forecasts.rev[idx] = Number((Number(est.estimatedRevenueAvg) / newState.shares).toFixed(2));
            }
          });
        }

        if (Array.isArray(ptRes) && ptRes.length > 0 && ptRes[0].targetConsensus) {
          newState.wallStTarget = Number(ptRes[0].targetConsensus);
          newState.multiplesTarget = Number(ptRes[0].targetConsensus);
        }

        state = newState;
        persistActive();
        renderAll();
        showToast(`Loaded ${displaySymbol} historical & live data`);
        return;
      }
    } catch (err) {
      console.warn('FMP fetch failed, falling back:', err);
    }
  }

  // Fallback: Yahoo Finance via CORS proxy + Live USD/CAD FX
  try {
    const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(apiSymbol)}?interval=1d&range=5d`;
    const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(yahooUrl)}`;
    const res = await fetch(proxyUrl);
    const wrapped = await res.json();
    const parsed = JSON.parse(wrapped.contents);
    const meta = parsed?.chart?.result?.[0]?.meta;

    if (meta && meta.regularMarketPrice) {
      state.symbol = displaySymbol;
      state.currency = meta.currency || (isCanadian ? 'CAD' : 'USD');
      state.fxRate = fx;
      state.price = Number(meta.regularMarketPrice);
      persistActive();
      renderAll();
      showToast(`Updated ${displaySymbol} ($${state.price.toFixed(2)}). Add FMP key in Settings for 5yr history.`);
      return;
    }
  } catch (err) {
    console.warn('Fallback fetch error:', err);
  }

  state.symbol = displaySymbol;
  state.currency = isCanadian ? 'CAD' : 'USD';
  state.fxRate = fx;
  persistActive();
  renderAll();
  showToast(`Switched to ${displaySymbol} (FX ${fx.toFixed(4)}). Enter numbers or add FMP key in Settings.`);
}

// --- Event Listeners ---
function setupListeners() {
  // Navigation Tabs
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-item').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.remove('active');
        p.classList.add('hidden');
      });
      btn.classList.add('active');
      const target = document.getElementById(`tab-${btn.dataset.tab}`);
      if (target) {
        target.classList.remove('hidden');
        target.classList.add('active');
      }
    });
  });

  // Search Drawer Toggle
  const drawer = document.getElementById('ticker-drawer');
  const tickerInput = document.getElementById('ticker-input');
  document.getElementById('open-search-btn')?.addEventListener('click', () => {
    if (!drawer) return;
    drawer.classList.toggle('hidden');
    if (!drawer.classList.contains('hidden') && tickerInput) {
      tickerInput.value = state.symbol;
      tickerInput.focus();
      tickerInput.select();
    }
  });

  document.getElementById('fetch-stock-btn')?.addEventListener('click', () => {
    const val = tickerInput?.value.trim();
    if (val) {
      fetchStockFromWeb(val);
    }
  });

  tickerInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('fetch-stock-btn')?.click();
    }
  });

  document.getElementById('save-stock-btn')?.addEventListener('click', saveToWatchlist);

  document.getElementById('refresh-fx-btn')?.addEventListener('click', async () => {
    const fx = await fetchLiveFxRate();
    state.fxRate = fx;
    persistActive();
    renderAll();
    showToast(`Live USD/CAD: ${fx.toFixed(4)}`);
  });

  // Inline Current Price Edit
  const priceInput = document.getElementById('current-price-input');
  priceInput?.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    if (!isNaN(val) && val >= 0) {
      state.price = val;
      persistActive();
      renderAll();
    }
  });

  // Watchlist Modal
  const watchlistModal = document.getElementById('watchlist-modal');
  const renderWatchlistItems = () => {
    const listEl = document.getElementById('watchlist-items');
    if (!listEl) return;
    listEl.innerHTML = '';
    watchlist.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'watchlist-item';
      row.innerHTML = `
        <div class="wl-main" style="cursor:pointer;flex:1;">
          <div style="font-weight:700;font-size:0.95rem;">${item.symbol}</div>
          <div style="font-size:0.78rem;color:#94a3b8;">${fmtMoney(item.price)} ${item.currency}</div>
        </div>
        <button type="button" class="util-btn" style="color:#fca5a5;border-color:rgba(239,68,68,0.35);" data-del="${idx}">Delete</button>
      `;
      row.querySelector('.wl-main').addEventListener('click', () => {
        state = clone(item);
        persistActive();
        renderAll();
        watchlistModal?.classList.add('hidden');
        showToast(`Loaded ${item.symbol}`);
      });
      row.querySelector('[data-del]').addEventListener('click', (e) => {
        e.stopPropagation();
        watchlist.splice(idx, 1);
        localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
        renderWatchlistItems();
      });
      listEl.appendChild(row);
    });
  };

  document.getElementById('open-watchlist-btn')?.addEventListener('click', () => {
    renderWatchlistItems();
    watchlistModal?.classList.remove('hidden');
  });

  document.getElementById('close-watchlist-btn')?.addEventListener('click', () => {
    watchlistModal?.classList.add('hidden');
  });

  document.getElementById('reset-aqn-btn')?.addEventListener('click', () => {
    state = clone(DEFAULT_AQN);
    persistActive();
    renderAll();
    watchlistModal?.classList.add('hidden');
    showToast('Reset to TSE:AQN Preset');
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const payload = { app: 'BlueWaveValuation', version: 5, exportedAt: new Date().toISOString(), watchlist };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bluewave-valuation-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Exported Watchlist JSON');
  });

  const importInput = document.getElementById('import-json-input');
  document.getElementById('import-json-btn')?.addEventListener('click', () => {
    if (importInput) {
      importInput.value = '';
      importInput.click();
    }
  });

  importInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const list = Array.isArray(parsed) ? parsed : parsed.watchlist;
      if (Array.isArray(list) && list.length > 0) {
        watchlist = list;
        localStorage.setItem(STORAGE_WATCHLIST, JSON.stringify(watchlist));
        state = clone(watchlist[0]);
        persistActive();
        renderAll();
        watchlistModal?.classList.add('hidden');
        showToast(`Imported ${watchlist.length} stocks`);
      }
    } catch {
      showToast('Invalid JSON backup file');
    }
  });

  // Settings Modal
  const settingsModal = document.getElementById('settings-modal');
  const fmpInput = document.getElementById('fmp-key-input');

  document.getElementById('open-settings-btn')?.addEventListener('click', () => {
    if (fmpInput) fmpInput.value = localStorage.getItem(STORAGE_API_KEY) || '';
    settingsModal?.classList.remove('hidden');
  });

  document.getElementById('close-settings-btn')?.addEventListener('click', () => {
    settingsModal?.classList.add('hidden');
  });

  document.getElementById('save-settings-btn')?.addEventListener('click', () => {
    if (fmpInput) {
      localStorage.setItem(STORAGE_API_KEY, fmpInput.value.trim());
      settingsModal?.classList.add('hidden');
      showToast('Saved FMP API Key');
    }
  });

  // Fundamentals & Benchmark Inputs
  const bindNum = (id, field) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state[field] = Number(e.target.value) || 0;
      persistActive();
      renderAll();
    });
  };

  document.getElementById('fund-trade-curr')?.addEventListener('change', (e) => {
    state.currency = e.target.value;
    persistActive();
    renderAll();
  });

  document.getElementById('fund-rep-curr')?.addEventListener('change', (e) => {
    state.reportingCurrency = e.target.value;
    persistActive();
    renderAll();
  });

  bindNum('fund-fx', 'fxRate');
  bindNum('fund-eps', 'eps');
  bindNum('fund-rev', 'revenuePerShare');
  bindNum('fund-ebitda', 'ebitda');
  bindNum('fund-netdebt', 'netDebt');
  bindNum('fund-shares', 'shares');
  bindNum('fund-cf', 'cashFlowPerShare');
  bindNum('fund-fcf', 'fcfPerShare');
  bindNum('fund-div', 'dividendPerShare');
  bindNum('fund-book', 'bookPerShare');

  bindNum('bench-dcf', 'alphaspreadDcf');
  bindNum('bench-wallst', 'wallStTarget');
  bindNum('bench-mult', 'multiplesTarget');
  bindNum('buy-discount-input', 'buyDiscountPct');
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

loadStorage();
setupListeners();
renderAll();
