const STORAGE_WATCHLIST = 'bw_val_watchlist_v4';
const STORAGE_ACTIVE = 'bw_val_active_v4';
const STORAGE_API_KEY = 'bw_val_fmp_key_v4';

const DEFAULT_AQN = {
  symbol: 'TSE:AQN',
  currency: 'CAD',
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

function createBlankTemplate(symbol, currency, fxRate, price = 0) {
  return {
    symbol,
    currency,
    price,
    fxRate,
    eps: 0,
    revenuePerShare: 0,
    ebitda: 0,
    netDebt: 0,
    shares: 0,
    fcfPerShare: 0,
    cashFlowPerShare: 0,
    dividendPerShare: 0,
    bookPerShare: 0,
    alphaspreadDcf: 0,
    wallStTarget: 0,
    multiplesTarget: 0,
    forecasts: {
      years: [2026, 2027, 2028, 2029],
      eps: [0, 0, 0, 0],
      rev: [0, 0, 0, 0],
      forwardPeBase: 15
    },
    multiples: {
      years: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
      evEbitda: [null, null, null, null, null, null, null, null],
      pe:       [null, null, null, null, null, null, null, null],
      ps:       [null, null, null, null, null, null, null, null],
      pcf:      [null, null, null, null, null, null, null, null],
      evSales:  [null, null, null, null, null, null, null, null],
      bookSh:   [null, null, null, null, null, null, null, null]
    },
    floorMultiples: {
      evEbitda: 10,
      pe: 12,
      ps: 1.5,
      pcf: 8,
      evSales: 2,
      bookSh: 1.0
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
}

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
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3400);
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
  const fx = state.currency === 'CAD' ? (Number(state.fxRate) || 1) : 1;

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

  const buyLimit = weightedIntrinsic * 0.85;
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

function buildRulerTicks() {
  const ruler = document.getElementById('gauge-ruler');
  if (!ruler || ruler.children.length > 0) return;
  for (let i = 0; i <= 24; i++) {
    const tick = document.createElement('span');
    tick.className = 'gauge-tick' + (i % 4 === 0 ? ' major' : '');
    ruler.appendChild(tick);
  }
}

function updateGaugePositions(v) {
  const values = [v.weightedFloor, v.buyLimit, v.price, v.weightedIntrinsic].filter((x) => x > 0);
  if (values.length === 0) return;

  const minVal = Math.min(...values) * 0.94;
  const maxVal = Math.max(...values) * 1.05;
  const span = Math.max(maxVal - minVal, 0.01);

  const toPct = (val) => {
    const raw = ((val - minVal) / span) * 100;
    return Math.max(6, Math.min(94, raw));
  };

  const pFloor = toPct(v.weightedFloor);
  const pBuy = toPct(v.buyLimit);
  const pCurr = toPct(v.price);
  const pInt = toPct(v.weightedIntrinsic);

  const mFloor = document.getElementById('marker-floor');
  const mBuy = document.getElementById('marker-buy');
  const mCurr = document.getElementById('marker-current');
  const mInt = document.getElementById('marker-intrinsic');

  if (mFloor) mFloor.style.left = `${pFloor}%`;
  if (mBuy) mBuy.style.left = `${pBuy}%`;
  if (mCurr) mCurr.style.left = `${pCurr}%`;
  if (mInt) mInt.style.left = `${pInt}%`;

  const lblCurr = document.getElementById('gauge-top-current');
  const lblInt = document.getElementById('gauge-top-intrinsic');
  const lblFloor = document.getElementById('gauge-bot-floor');
  const lblBuy = document.getElementById('gauge-bot-buy');

  if (lblCurr) lblCurr.style.left = `${Math.max(14, Math.min(82, pCurr))}%`;
  if (lblInt) lblInt.style.left = `${Math.max(22, Math.min(88, pInt))}%`;
  if (lblFloor) lblFloor.style.left = `${Math.max(12, Math.min(78, pFloor))}%`;
  if (lblBuy) lblBuy.style.left = `${Math.max(18, Math.min(86, pBuy))}%`;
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

  const totalText = document.getElementById('total-weight-text');
  const totalBox = document.getElementById('total-weight-box');
  if (totalText) totalText.textContent = `${v.totalWeight}%`;
  if (totalBox) {
    totalBox.classList.toggle('invalid', v.totalWeight !== 100);
  }
}

function renderMultiplesTable(v) {
  const tbody = document.getElementById('multiples-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  const years = state.multiples.years;

  years.forEach((yr, idx) => {
    const tr = document.createElement('tr');
    let html = `<td>${yr}</td>`;
    METRIC_META.forEach(({ key }) => {
      const val = state.multiples[key][idx];
      html += `<td><input type="number" step="0.01" class="matrix-input" data-key="${key}" data-idx="${idx}" value="${val !== null && val !== undefined ? val : ''}" placeholder="—" /></td>`;
    });
    tr.innerHTML = html;
    tbody.appendChild(tr);
  });

  const trMed = document.createElement('tr');
  trMed.className = 'row-summary';
  let medHtml = `<td>Median</td>`;
  METRIC_META.forEach(({ key }) => {
    medHtml += `<td>${v.metricResults[key].median.toFixed(2)}</td>`;
  });
  trMed.innerHTML = medHtml;
  tbody.appendChild(trMed);

  const trUp = document.createElement('tr');
  trUp.className = 'row-summary';
  let upHtml = `<td>Upside %</td>`;
  METRIC_META.forEach(({ key }) => {
    const u = v.metricResults[key].upsidePct;
    upHtml += `<td class="${u >= 0 ? 'pos-text' : 'neg-text'}">${fmtPct(u)}</td>`;
  });
  trUp.innerHTML = upHtml;
  tbody.appendChild(trUp);

  const trTarget = document.createElement('tr');
  trTarget.className = 'row-summary';
  let tHtml = `<td>Target</td>`;
  METRIC_META.forEach(({ key }) => {
    tHtml += `<td class="pos-text">${fmtMoney(v.metricResults[key].targetPrice)}</td>`;
  });
  trTarget.innerHTML = tHtml;
  tbody.appendChild(trTarget);

  const trFloorMult = document.createElement('tr');
  let fmHtml = `<td>Floor Mult</td>`;
  METRIC_META.forEach(({ key }) => {
    fmHtml += `<td><input type="number" step="0.01" class="matrix-input floor-mult-input" data-key="${key}" value="${state.floorMultiples[key] ?? ''}" /></td>`;
  });
  trFloorMult.innerHTML = fmHtml;
  tbody.appendChild(trFloorMult);

  const trFloorTarget = document.createElement('tr');
  trFloorTarget.className = 'row-summary';
  let ftHtml = `<td>Floor $</td>`;
  METRIC_META.forEach(({ key }) => {
    ftHtml += `<td class="neg-text">${fmtMoney(v.metricResults[key].floorPrice)}</td>`;
  });
  trFloorTarget.innerHTML = ftHtml;
  tbody.appendChild(trFloorTarget);

  tbody.querySelectorAll('.matrix-input:not(.floor-mult-input)').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const k = e.target.dataset.key;
      const i = Number(e.target.dataset.idx);
      const raw = e.target.value.trim();
      state.multiples[k][i] = raw === '' ? null : Number(raw);
      persistActive();
      renderAll();
    });
  });

  tbody.querySelectorAll('.floor-mult-input').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const k = e.target.dataset.key;
      state.floorMultiples[k] = Number(e.target.value) || 0;
      persistActive();
      renderAll();
    });
  });
}

function renderSummaryAndForecasts(v) {
  const elIntrinsic = document.getElementById('sum-intrinsic');
  const elFloor = document.getElementById('sum-floor');
  const elBuy = document.getElementById('sum-buy');
  const elFwd = document.getElementById('sum-fwd');
  const elFcfY = document.getElementById('sum-fcf-yield');
  const elDivY = document.getElementById('sum-div-yield');

  if (elIntrinsic) elIntrinsic.textContent = fmtMoney(v.weightedIntrinsic);
  if (elFloor) elFloor.textContent = fmtMoney(v.weightedFloor);
  if (elBuy) elBuy.textContent = fmtMoney(v.buyLimit);
  if (elFwd) elFwd.textContent = `${fmtMoney(v.fwdGuidancePrice)} (${fmtPct(v.fwdGuidanceUpside)})`;
  if (elFcfY) elFcfY.textContent = fmtPct(v.fcfYield, false);
  if (elDivY) elDivY.textContent = fmtPct(v.divYield, false);

  const epsTbody = document.getElementById('eps-forecast-tbody');
  if (epsTbody) {
    epsTbody.innerHTML = '';
    const baseFwdPe = Number(state.forecasts.forwardPeBase) || v.forwardPe || v.currentPe || 14.79;
    state.forecasts.years.forEach((yr, idx) => {
      const epsVal = Number(state.forecasts.eps[idx]) || 0;
      const prevEps = idx > 0 ? (Number(state.forecasts.eps[idx - 1]) || 0) : 0;
      const growth = idx > 0 && prevEps > 0 ? ((epsVal - prevEps) / prevEps) * 100 : null;
      const impliedPrice = epsVal * baseFwdPe;
      const totGrowth = v.price > 0 ? ((impliedPrice - v.price) / v.price) * 100 : 0;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${yr}</td>
        <td><input type="number" step="0.01" class="matrix-input eps-fc-inp" data-idx="${idx}" value="${epsVal}" /></td>
        <td>${growth !== null ? growth.toFixed(2) + '%' : '—'}</td>
        <td>${fmtMoney(impliedPrice)}</td>
        <td class="${totGrowth >= 0 ? 'pos-text' : 'neg-text'}">${fmtPct(totGrowth)}</td>
      `;
      epsTbody.appendChild(tr);
    });

    epsTbody.querySelectorAll('.eps-fc-inp').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const i = Number(e.target.dataset.idx);
        state.forecasts.eps[i] = Number(e.target.value) || 0;
        if (i === 0) state.eps = state.forecasts.eps[0];
        persistActive();
        renderAll();
      });
    });
  }

  const revTbody = document.getElementById('rev-forecast-tbody');
  if (revTbody) {
    revTbody.innerHTML = '';
    state.forecasts.years.forEach((yr, idx) => {
      const revVal = Number(state.forecasts.rev[idx]) || 0;
      const prevRev = idx > 0 ? (Number(state.forecasts.rev[idx - 1]) || 0) : 0;
      const growth = idx > 0 && prevRev > 0 ? ((revVal - prevRev) / prevRev) * 100 : null;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${yr}</td>
        <td><input type="number" step="0.01" class="matrix-input rev-fc-inp" data-idx="${idx}" value="${revVal}" /></td>
        <td>${growth !== null ? growth.toFixed(2) + '%' : '—'}</td>
      `;
      revTbody.appendChild(tr);
    });

    revTbody.querySelectorAll('.rev-fc-inp').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const i = Number(e.target.dataset.idx);
        state.forecasts.rev[i] = Number(e.target.value) || 0;
        if (i === 0) state.revenuePerShare = state.forecasts.rev[0];
        persistActive();
        renderAll();
      });
    });
  }

  const validPe = (state.multiples.pe || []).slice(0, 7).filter((x) => x !== null && x > 0).sort((a, b) => a - b);
  const consPe = validPe.length ? Math.min(...validPe) * 0.753 : 12.96;
  const modPe = v.metricResults.pe ? v.metricResults.pe.median * 0.935 : 16.12;
  const bullPe = validPe.length ? Math.max(...validPe) * 1.098 : 23.61;

  const eps27 = Number(state.forecasts.eps[1]) || (v.price > 0 ? v.price / 14.12 : 0);
  const eps29 = Number(state.forecasts.eps[3]) || eps27;

  const scenTbody = document.getElementById('pe-scenarios-tbody');
  if (scenTbody) {
    const rows = [
      { name: 'Conservative', pe: consPe },
      { name: 'Moderate', pe: modPe },
      { name: 'Bullish', pe: bullPe }
    ];
    scenTbody.innerHTML = rows.map((r) => `
      <tr>
        <td>${r.name}</td>
        <td>${r.pe.toFixed(2)}</td>
        <td>${fmtMoney(eps27 * r.pe)}</td>
        <td>${fmtMoney(eps29 * r.pe)}</td>
      </tr>
    `).join('');
  }
}

function syncFundamentalInputs(v) {
  const bindVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) {
      el.value = val ?? '';
    }
  };

  bindVal('fund-currency', state.currency);
  bindVal('fund-fx', state.fxRate);
  bindVal('fund-eps', state.eps);
  bindVal('fund-rev', state.revenuePerShare);
  bindVal('fund-ebitda', state.ebitda);
  bindVal('fund-netdebt', state.netDebt);
  bindVal('fund-shares', state.shares);
  bindVal('fund-fcf', state.fcfPerShare);
  bindVal('fund-cf', state.cashFlowPerShare);
  bindVal('fund-div', state.dividendPerShare);
  bindVal('bench-dcf', state.alphaspreadDcf);
  bindVal('bench-wallst', state.wallStTarget);
  bindVal('bench-mult', state.multiplesTarget);

  const mcapEl = document.getElementById('fund-mcap');
  const evEl = document.getElementById('fund-ev');
  if (mcapEl) mcapEl.textContent = fmtCompact(v.marketCap);
  if (evEl) evEl.textContent = fmtCompact(v.impliedEv);
}

function renderAll() {
  const v = computeValuation();

  const symDisplay = document.getElementById('hero-symbol-display');
  const subStats = document.getElementById('hero-sub-stats');
  const priceInput = document.getElementById('hero-price-input');
  const currCode = document.getElementById('hero-currency-code');
  const badge = document.getElementById('hero-upside-badge');

  if (symDisplay) symDisplay.textContent = state.symbol.replace(':', ': ');
  if (subStats) {
    subStats.textContent = `P/E ${v.currentPe.toFixed(2)} • Fwd ${v.forwardPe.toFixed(2)} • PEG ${v.pegRatio.toFixed(2)}`;
  }
  if (priceInput && document.activeElement !== priceInput) {
    priceInput.value = Number(state.price).toFixed(2);
  }
  if (currCode) currCode.textContent = state.currency;

  if (badge) {
    badge.textContent = `${fmtPct(v.potentialUpside)} Upside`;
    badge.classList.toggle('negative', v.potentialUpside < 0);
  }

  const gCurr = document.getElementById('gauge-current-val');
  const gInt = document.getElementById('gauge-intrinsic-val');
  const gFloor = document.getElementById('gauge-floor-val');
  const gBuy = document.getElementById('gauge-buy-val');
  const gDown = document.getElementById('gauge-downside-text');

  if (gCurr) gCurr.textContent = fmtMoney(v.price);
  if (gInt) gInt.textContent = fmtMoney(v.weightedIntrinsic);
  if (gFloor) gFloor.textContent = fmtMoney(v.weightedFloor);
  if (gBuy) gBuy.textContent = fmtMoney(v.buyLimit);
  if (gDown) {
    gDown.textContent = `${fmtPct(v.potentialDownside)} Downside`;
    gDown.style.color = v.potentialDownside >= 0 ? '#34d399' : '#f87171';
  }

  buildRulerTicks();
  updateGaugePositions(v);
  renderWeightGrid(v);
  renderMultiplesTable(v);
  renderSummaryAndForecasts(v);
  syncFundamentalInputs(v);
}

// --- Live Ticker & FX Data Lookup ---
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

async function fetchWithCorsFallback(targetUrl) {
  const proxies = [
    (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`
  ];

  for (const buildProxy of proxies) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(buildProxy(targetUrl), { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Try next proxy
    }
  }
  return null;
}

async function fetchYahooQuoteSummary(apiSymbol) {
  const modules = 'price,summaryDetail,defaultKeyStatistics,financialData,earningsTrend';
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(apiSymbol)}?modules=${modules}`;
  const data = await fetchWithCorsFallback(url);
  const result = data?.quoteSummary?.result?.[0];
  if (!result) return null;

  const raw = (obj) => (obj && typeof obj === 'object' && 'raw' in obj ? Number(obj.raw) : (typeof obj === 'number' ? obj : 0));

  const priceBlock = result.price || {};
  const detailBlock = result.summaryDetail || {};
  const statsBlock = result.defaultKeyStatistics || {};
  const finBlock = result.financialData || {};
  const trendBlock = result.earningsTrend?.trend || [];

  const price = raw(priceBlock.regularMarketPrice) || raw(finBlock.currentPrice);
  if (!price) return null;

  const currency = priceBlock.currency || 'USD';
  const eps = raw(statsBlock.trailingEps) || raw(priceBlock.epsTrailingTwelveMonths);
  const forwardEps = raw(statsBlock.forwardEps);
  const shares = raw(statsBlock.sharesOutstanding);
  const bookPerShare = raw(statsBlock.bookValue);
  const ebitda = raw(finBlock.ebitda);
  const totalDebt = raw(finBlock.totalDebt);
  const totalCash = raw(finBlock.totalCash);
  const netDebt = totalDebt - totalCash;
  const totalRev = raw(finBlock.totalRevenue);
  const opCashFlow = raw(finBlock.operatingCashflow);
  const fcf = raw(finBlock.freeCashflow);
  const dividendPerShare = raw(detailBlock.dividendRate);

  const revenuePerShare = shares > 0 && totalRev > 0 ? totalRev / shares : raw(finBlock.revenuePerShare);
  const cashFlowPerShare = shares > 0 && opCashFlow > 0 ? opCashFlow / shares : 0;
  const fcfPerShare = shares > 0 && fcf !== 0 ? fcf / shares : 0;

  const pe = eps > 0 ? price / eps : raw(detailBlock.trailingPE);
  const ps = revenuePerShare > 0 ? price / revenuePerShare : raw(detailBlock.priceToSalesTrailing12Months);
  const pcf = cashFlowPerShare > 0 ? price / cashFlowPerShare : 0;
  const ev = raw(statsBlock.enterpriseValue) || (price * shares + netDebt);
  const evEbitda = ebitda > 0 ? ev / ebitda : raw(statsBlock.enterpriseToEbitda);
  const evSales = totalRev > 0 ? ev / totalRev : raw(statsBlock.enterpriseToRevenue);

  const targetMean = raw(finBlock.targetMeanPrice);

  let estEps0 = eps || forwardEps;
  let estEps1 = forwardEps || eps;
  let estRev0 = revenuePerShare;
  let estRev1 = revenuePerShare;

  trendBlock.forEach((t) => {
    if (t.period === '0y') {
      if (raw(t.earningsEstimate?.avg)) estEps0 = raw(t.earningsEstimate.avg);
      if (raw(t.revenueEstimate?.avg) && shares > 0) estRev0 = raw(t.revenueEstimate.avg) / shares;
    } else if (t.period === '+1y') {
      if (raw(t.earningsEstimate?.avg)) estEps1 = raw(t.earningsEstimate.avg);
      if (raw(t.revenueEstimate?.avg) && shares > 0) estRev1 = raw(t.revenueEstimate.avg) / shares;
    }
  });

  return {
    price,
    currency,
    eps,
    revenuePerShare,
    ebitda,
    netDebt,
    shares,
    fcfPerShare,
    cashFlowPerShare,
    dividendPerShare,
    bookPerShare,
    targetMean,
    pe,
    ps,
    pcf,
    evEbitda,
    evSales,
    estEps0,
    estEps1,
    estRev0,
    estRev1
  };
}

async function fetchStockFromWeb(rawTicker) {
  const { displaySymbol, apiSymbol, isCanadian } = normalizeTicker(rawTicker);
  const fmpKey = (localStorage.getItem(STORAGE_API_KEY) || '').trim();

  // Check if ticker already exists in Watchlist first
  const existingWl = watchlist.find((w) => w.symbol.toUpperCase() === displaySymbol);
  if (existingWl) {
    state = clone(existingWl);
    persistActive();
    renderAll();
  }

  showToast(`Fetching ${displaySymbol}...`);

  const fx = await fetchLiveFxRate();

  // 1. Try FMP Stable & v3 endpoints if user configured an API key
  if (fmpKey) {
    try {
      const stableBase = 'https://financialmodelingprep.com/stable';
      const v3Base = 'https://financialmodelingprep.com/api/v3';

      let quoteRes = await fetch(`${stableBase}/quote?symbol=${encodeURIComponent(apiSymbol)}&apikey=${fmpKey}`).then((r) => r.json()).catch(() => null);
      if (!Array.isArray(quoteRes) || !quoteRes[0]?.price) {
        quoteRes = await fetch(`${v3Base}/quote/${encodeURIComponent(apiSymbol)}?apikey=${fmpKey}`).then((r) => r.json()).catch(() => null);
      }

      if (Array.isArray(quoteRes) && quoteRes.length > 0 && quoteRes[0].price) {
        const q = quoteRes[0];
        const newState = existingWl ? clone(existingWl) : createBlankTemplate(displaySymbol, isCanadian ? 'CAD' : 'USD', fx, Number(q.price));
        newState.symbol = displaySymbol;
        newState.currency = isCanadian ? 'CAD' : 'USD';
        newState.fxRate = fx;
        newState.price = Number(q.price);
        if (q.eps) newState.eps = Number(q.eps);
        if (q.sharesOutstanding) newState.shares = Number(q.sharesOutstanding);

        const [metricsRes, incomeRes, bsRes, estRes, ptRes] = await Promise.all([
          fetch(`${v3Base}/key-metrics/${encodeURIComponent(apiSymbol)}?limit=6&apikey=${fmpKey}`).then((r) => r.json()).catch(() => []),
          fetch(`${v3Base}/income-statement/${encodeURIComponent(apiSymbol)}?limit=6&apikey=${fmpKey}`).then((r) => r.json()).catch(() => []),
          fetch(`${v3Base}/balance-sheet-statement/${encodeURIComponent(apiSymbol)}?limit=6&apikey=${fmpKey}`).then((r) => r.json()).catch(() => []),
          fetch(`${v3Base}/analyst-estimates/${encodeURIComponent(apiSymbol)}?limit=4&apikey=${fmpKey}`).then((r) => r.json()).catch(() => []),
          fetch(`${v3Base}/price-target-consensus/${encodeURIComponent(apiSymbol)}?apikey=${fmpKey}`).then((r) => r.json()).catch(() => [])
        ]);

        if (Array.isArray(incomeRes) && incomeRes.length > 0) {
          const latestInc = incomeRes[0];
          newState.ebitda = Number(latestInc.ebitda) || newState.ebitda;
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
        showToast(`Loaded ${displaySymbol} via FMP ($${state.price.toFixed(2)})`);
        return;
      }
    } catch (err) {
      console.warn('FMP fetch failed, falling back to Yahoo:', err);
    }
  }

  // 2. Fallback: Yahoo Finance QuoteSummary via multi-proxy fallback (no API key needed)
  const yData = await fetchYahooQuoteSummary(apiSymbol);
  if (yData && yData.price > 0) {
    const curr = yData.currency || (isCanadian ? 'CAD' : 'USD');
    const newState = existingWl ? clone(existingWl) : createBlankTemplate(displaySymbol, curr, fx, yData.price);

    newState.symbol = displaySymbol;
    newState.currency = curr;
    newState.fxRate = fx;
    newState.price = Number(yData.price.toFixed(2));
    if (yData.eps) newState.eps = Number(yData.eps.toFixed(2));
    if (yData.revenuePerShare) newState.revenuePerShare = Number(yData.revenuePerShare.toFixed(2));
    if (yData.ebitda) newState.ebitda = Math.round(yData.ebitda);
    if (yData.netDebt) newState.netDebt = Math.round(yData.netDebt);
    if (yData.shares) newState.shares = Math.round(yData.shares);
    if (yData.fcfPerShare) newState.fcfPerShare = Number(yData.fcfPerShare.toFixed(2));
    if (yData.cashFlowPerShare) newState.cashFlowPerShare = Number(yData.cashFlowPerShare.toFixed(2));
    if (yData.dividendPerShare) newState.dividendPerShare = Number(yData.dividendPerShare.toFixed(3));
    if (yData.bookPerShare) newState.bookPerShare = Number(yData.bookPerShare.toFixed(2));
    if (yData.targetMean) {
      newState.wallStTarget = Number(yData.targetMean.toFixed(2));
      newState.multiplesTarget = Number(yData.targetMean.toFixed(2));
    }

    // Seed 2025/2026 multiples with live current multiples if empty
    const seedSlots = existingWl ? [7] : [5, 6, 7];
    seedSlots.forEach((slot) => {
      if (yData.evEbitda > 0) newState.multiples.evEbitda[slot] = Number(yData.evEbitda.toFixed(2));
      if (yData.pe > 0) newState.multiples.pe[slot] = Number(yData.pe.toFixed(2));
      if (yData.ps > 0) newState.multiples.ps[slot] = Number(yData.ps.toFixed(2));
      if (yData.pcf > 0) newState.multiples.pcf[slot] = Number(yData.pcf.toFixed(2));
      if (yData.evSales > 0) newState.multiples.evSales[slot] = Number(yData.evSales.toFixed(2));
      if (yData.bookPerShare > 0) newState.multiples.bookSh[slot] = Number(yData.bookPerShare.toFixed(2));
    });

    if (yData.evEbitda > 0) newState.floorMultiples.evEbitda = Number((yData.evEbitda * 0.85).toFixed(2));
    if (yData.pe > 0) newState.floorMultiples.pe = Number((yData.pe * 0.85).toFixed(2));
    if (yData.ps > 0) newState.floorMultiples.ps = Number((yData.ps * 0.85).toFixed(2));
    if (yData.pcf > 0) newState.floorMultiples.pcf = Number((yData.pcf * 0.85).toFixed(2));
    if (yData.evSales > 0) newState.floorMultiples.evSales = Number((yData.evSales * 0.85).toFixed(2));

    newState.forecasts.eps[0] = Number((yData.estEps0 || yData.eps || 0).toFixed(2));
    newState.forecasts.eps[1] = Number((yData.estEps1 || yData.estEps0 || yData.eps || 0).toFixed(2));
    newState.forecasts.eps[2] = Number((newState.forecasts.eps[1] * 1.06).toFixed(2));
    newState.forecasts.eps[3] = Number((newState.forecasts.eps[2] * 1.05).toFixed(2));

    newState.forecasts.rev[0] = Number((yData.estRev0 || yData.revenuePerShare || 0).toFixed(2));
    newState.forecasts.rev[1] = Number((yData.estRev1 || yData.estRev0 || yData.revenuePerShare || 0).toFixed(2));
    newState.forecasts.rev[2] = Number((newState.forecasts.rev[1] * 1.04).toFixed(2));
    newState.forecasts.rev[3] = Number((newState.forecasts.rev[2] * 1.04).toFixed(2));

    if (yData.pe > 0) newState.forecasts.forwardPeBase = Number(yData.pe.toFixed(2));

    state = newState;
    persistActive();
    renderAll();
    showToast(`Loaded ${displaySymbol} live data ($${state.price.toFixed(2)} ${state.currency})`);
    return;
  }

  // 3. Final fallback: Yahoo v8 Chart endpoint (price only) + reset old AQN values
  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(apiSymbol)}?interval=1d&range=5d`;
  const chartData = await fetchWithCorsFallback(chartUrl);
  const meta = chartData?.chart?.result?.[0]?.meta;

  if (meta && meta.regularMarketPrice) {
    const curr = meta.currency || (isCanadian ? 'CAD' : 'USD');
    const newState = existingWl ? clone(existingWl) : createBlankTemplate(displaySymbol, curr, fx, Number(meta.regularMarketPrice));
    newState.symbol = displaySymbol;
    newState.currency = curr;
    newState.fxRate = fx;
    newState.price = Number(Number(meta.regularMarketPrice).toFixed(2));

    state = newState;
    persistActive();
    renderAll();
    showToast(`Updated ${displaySymbol} price ($${state.price.toFixed(2)}). Enter fundamentals or add FMP key.`);
    return;
  }

  // Offline / blocked fallback: still switch symbol and clear stale AQN metrics so user isn't misled
  const blank = existingWl ? clone(existingWl) : createBlankTemplate(displaySymbol, isCanadian ? 'CAD' : 'USD', fx, 0);
  state = blank;
  persistActive();
  renderAll();
  showToast(`Switched to ${displaySymbol}. Could not reach live feed — enter price & multiples manually.`);
}

// --- Event Wiring ---
function setupListeners() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
      btn.classList.add('active');
      const target = document.getElementById(`tab-${btn.dataset.tab}`);
      if (target) target.classList.remove('hidden');
    });
  });

  const heroPriceInput = document.getElementById('hero-price-input');
  if (heroPriceInput) {
    heroPriceInput.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!isNaN(val) && val >= 0) {
        state.price = val;
        persistActive();
        renderAll();
      }
    });
  }

  const searchModal = document.getElementById('search-modal');
  const tickerInput = document.getElementById('ticker-search-input');

  document.getElementById('open-search-btn')?.addEventListener('click', () => {
    if (tickerInput) tickerInput.value = state.symbol;
    searchModal?.classList.remove('hidden');
    tickerInput?.focus();
    tickerInput?.select();
  });

  document.getElementById('close-search-btn')?.addEventListener('click', () => {
    searchModal?.classList.add('hidden');
  });

  document.getElementById('run-fetch-btn')?.addEventListener('click', () => {
    const val = tickerInput?.value.trim();
    if (val) {
      searchModal?.classList.add('hidden');
      fetchStockFromWeb(val);
    }
  });

  tickerInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('run-fetch-btn')?.click();
    }
  });

  const watchlistModal = document.getElementById('watchlist-modal');
  const renderWatchlistItems = () => {
    const listEl = document.getElementById('watchlist-items');
    if (!listEl) return;
    listEl.innerHTML = '';
    watchlist.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'wl-item';
      row.innerHTML = `
        <div class="wl-item-main">
          <div class="wl-sym">${item.symbol}</div>
          <div class="wl-meta">${fmtMoney(item.price)} ${item.currency}</div>
        </div>
        <button type="button" class="icon-pill-btn danger-btn" data-del="${idx}">Delete</button>
      `;
      row.querySelector('.wl-item-main').addEventListener('click', () => {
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

  document.getElementById('save-current-stock-btn')?.addEventListener('click', () => {
    saveToWatchlist();
    renderWatchlistItems();
  });

  const settingsModal = document.getElementById('settings-modal');
  const fmpInput = document.getElementById('fmp-api-key-input');

  document.getElementById('open-settings-btn')?.addEventListener('click', () => {
    if (fmpInput) fmpInput.value = localStorage.getItem(STORAGE_API_KEY) || '';
    settingsModal?.classList.remove('hidden');
  });

  document.getElementById('close-settings-btn')?.addEventListener('click', () => {
    settingsModal?.classList.add('hidden');
  });

  document.getElementById('save-api-key-btn')?.addEventListener('click', () => {
    if (fmpInput) {
      localStorage.setItem(STORAGE_API_KEY, fmpInput.value.trim());
      showToast('Saved FMP API Key');
    }
  });

  document.getElementById('reset-aqn-btn')?.addEventListener('click', () => {
    state = clone(DEFAULT_AQN);
    persistActive();
    renderAll();
    settingsModal?.classList.add('hidden');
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
        settingsModal?.classList.add('hidden');
        showToast(`Imported ${watchlist.length} stocks`);
      }
    } catch {
      showToast('Invalid JSON backup file');
    }
  });

  const bindNum = (id, field) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state[field] = Number(e.target.value) || 0;
      persistActive();
      renderAll();
    });
  };

  document.getElementById('fund-currency')?.addEventListener('change', (e) => {
    state.currency = e.target.value;
    persistActive();
    renderAll();
  });

  bindNum('fund-fx', 'fxRate');
  bindNum('fund-eps', 'eps');
  bindNum('fund-rev', 'revenuePerShare');
  bindNum('fund-ebitda', 'ebitda');
  bindNum('fund-netdebt', 'netDebt');
  bindNum('fund-shares', 'shares');
  bindNum('fund-fcf', 'fcfPerShare');
  bindNum('fund-cf', 'cashFlowPerShare');
  bindNum('fund-div', 'dividendPerShare');
  bindNum('bench-dcf', 'alphaspreadDcf');
  bindNum('bench-wallst', 'wallStTarget');
  bindNum('bench-mult', 'multiplesTarget');

  document.getElementById('refresh-fx-btn')?.addEventListener('click', async () => {
    const fx = await fetchLiveFxRate();
    state.fxRate = fx;
    persistActive();
    renderAll();
    showToast(`Live USD/CAD: ${fx.toFixed(4)}`);
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

loadStorage();
setupListeners();
renderAll();
