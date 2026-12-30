/**
 * ============================================================================
 * js/views.js — 7개 탭 화면, Chart.js 차트, 드릴다운/이상치/센터 설정 모달
 * ============================================================================
 */

// ============================================================================
// 1. 글로벌 셀렉터, 탭 전환, 월 버튼 바
// ============================================================================

function initGlobalSelectors() {
  const cSel = $('global-center');
  const names = STATE.centers.map((c) => c.name);

  if (STATE.selectedCenter !== 'ALL' && !names.includes(STATE.selectedCenter)) {
    STATE.selectedCenter = names[0] || 'ALL';
  }
  if (STATE.selectedCenter === 'ALL' && names.length === 1) {
    STATE.selectedCenter = names[0];
  }

  cSel.innerHTML =
    `<option value="ALL">🏢 전사 통합 (${names.length})</option>` +
    names.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  cSel.value = STATE.selectedCenter;

  // 일별·임대 입력 폼의 센터 셀렉트 동기화
  const formOpts = names.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
  $('df-center').innerHTML = formOpts;
  $('rf-center').innerHTML = formOpts;
  if (STATE.selectedCenter !== 'ALL') {
    $('df-center').value = STATE.selectedCenter;
    $('rf-center').value = STATE.selectedCenter;
  }

  // 연도 목록 자동 추출 (데이터 연도 + 올해 + 내년)
  const dataYears = Array.from(
    new Set(STATE.dailyRecords.map((r) => String(r.운영일자 || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))
  ).sort().reverse();

  const curY = String(new Date().getFullYear());
  const nextY = String(new Date().getFullYear() + 1);
  const allYears = Array.from(new Set([...dataYears, curY, nextY])).sort().reverse();

  const ySel = $('global-year');
  ySel.innerHTML =
    allYears.map((y) => `<option value="${y}">${y}년</option>`).join('') + '<option value="ALL">전체 연도</option>';

  if (!STATE.selectedYear || (!allYears.includes(STATE.selectedYear) && STATE.selectedYear !== 'ALL')) {
    STATE.selectedYear = dataYears[0] || curY;
  }
  ySel.value = STATE.selectedYear;

  // YoY 연도 셀렉트 초기화 (사용자 선택 유지)
  const yoyOpts = allYears.map((y) => `<option value="${y}">${y}년</option>`).join('');
  $('yoy-base-year').innerHTML = yoyOpts;
  $('yoy-comp-year').innerHTML = yoyOpts;

  if (!STATE.yoyBaseYear) STATE.yoyBaseYear = dataYears[0] || curY;
  if (!STATE.yoyCompYear) STATE.yoyCompYear = String(Number(STATE.yoyBaseYear) - 1);

  if (!allYears.includes(STATE.yoyCompYear)) {
    $('yoy-comp-year').innerHTML += `<option value="${STATE.yoyCompYear}">${STATE.yoyCompYear}년</option>`;
  }
  $('yoy-base-year').value = STATE.yoyBaseYear;
  $('yoy-comp-year').value = STATE.yoyCompYear;

  // 최초 로드 시 데이터가 있는 가장 최신 월 자동 선택
  if (!STATE.selectedMonth) {
    const monthsInYr = STATE.dailyRecords
      .filter((r) => STATE.selectedYear === 'ALL' || String(r.운영일자).startsWith(STATE.selectedYear))
      .map((r) => String(r.운영일자).slice(5, 7))
      .filter(Boolean)
      .sort();
    STATE.selectedMonth = monthsInYr.length ? monthsInYr[monthsInYr.length - 1] : 'ALL';
  }

  $('sidebar-user-label').textContent = `${STATE.user?.name || '관리자'} (${STATE.user?.id || '-'})`;
  buildDailyRoundInputs();
}

function openMobileSidebar() {
  $('sidebar').classList.remove('-translate-x-full');
  $('mobile-backdrop').classList.remove('hidden');
}

function closeMobileSidebar() {
  $('sidebar').classList.add('-translate-x-full');
  $('mobile-backdrop').classList.add('hidden');
}

function switchTab(tabName) {
  STATE.activeTab = tabName;
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
  const target = $(`tab-${tabName}`);
  if (target) target.classList.remove('hidden');

  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  closeMobileSidebar();
  renderCurrentTab();
}

function renderAllViews() {
  renderMonthPills();
  renderCurrentTab();
  if (window.lucide) lucide.createIcons();
}

function renderCurrentTab() {
  if (STATE.activeTab === 'overview') renderOverviewTab();
  else if (STATE.activeTab === 'monthly') renderMonthlyTab();
  else if (STATE.activeTab === 'yoy') renderYoYTab();
  else if (STATE.activeTab === 'weekly') renderWeeklyTab();
  else if (STATE.activeTab === 'daily') renderDailyTab();
  else if (STATE.activeTab === 'rental') renderRentalTab();
  else if (STATE.activeTab === 'simulator') renderSimulator();
  if (window.lucide) lucide.createIcons();
}

function renderMonthPills() {
  const makeHtml = (selected, handlerName) => {
    let html = '';
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, '0');
      html += `<button type="button" onclick="${handlerName}('${mm}')" class="month-pill px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:border-brand-400 ${selected === mm ? 'active' : ''}">${m}월</button>`;
    }
    html += `<button type="button" onclick="${handlerName}('ALL')" class="month-pill px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-extrabold text-slate-700 hover:border-brand-400 ${selected === 'ALL' ? 'active' : ''}">전체</button>`;
    return html;
  };
  $('month-pills-top').innerHTML = makeHtml(STATE.selectedMonth, 'selectMonthFilter');
  $('month-pills-bottom').innerHTML = makeHtml(STATE.selectedMonth, 'selectMonthFilter');
  $('weekly-month-pills').innerHTML = makeHtml(STATE.weeklyMonth, 'selectWeeklyMonth');
}

window.selectMonthFilter = function (mm) {
  STATE.selectedMonth = mm;
  renderMonthPills();
  renderMonthlyTab();
};

window.selectWeeklyMonth = function (mm) {
  STATE.weeklyMonth = mm;
  renderMonthPills();
  renderWeeklyTab();
};

// ============================================================================
// 2. TAB 1: 전사 통합 관제
// ============================================================================

function renderOverviewTab() {
  const yr = STATE.selectedYear;
  $('overview-subtitle').textContent = `${yr === 'ALL' ? '전체 연도' : yr + '년'} 기준 전 센터 계약·하불 마진 및 운영 실적 통합 비교`;

  const allD = getFilteredDaily('ALL', yr, 'ALL');
  const allR = getFilteredRentals('ALL', yr, 'ALL');
  const tot = aggregateMetrics(allD, allR);

  $('overview-kpi-grid').innerHTML = [
    { label: '전사 총 정산 매출', val: fmtWonFull(tot.totalRev), sub: `${fmtWonShort(tot.totalRev)} (물류+임대)`, cls: 'text-slate-900' },
    { label: '전사 영업 순이익', val: fmtWonFull(tot.netProfit), sub: `${fmtWonShort(tot.netProfit)} (하불마진+임대)`, cls: 'text-brand-700' },
    { label: '전사 누적 물동량', val: `${fmtNum(tot.totalBox)} BOX`, sub: `일평균 ${fmtNum(tot.days ? tot.totalBox / tot.days : 0)} BOX`, cls: 'text-slate-900' },
    { label: '전사 평균 지연율', val: fmtPct(tot.avgDelay, 2), sub: `용차 비중 ${fmtPct(tot.spotRatio, 1)}`, cls: tot.avgDelay > 3 ? 'text-rose-600' : tot.avgDelay > 1 ? 'text-amber-600' : 'text-emerald-600' },
    { label: '평균 간선막차 / 출차', val: `${tot.avgTrunk.formatted} / ${tot.avgDep.formatted}`, sub: `차량 생산성 ${tot.productivity.toFixed(1)} BOX`, cls: 'text-sky-700' }
  ]
    .map(
      (c) => `
    <div class="card p-4">
      <div class="text-[11px] font-bold text-slate-500">${c.label}</div>
      <div class="text-base sm:text-lg font-extrabold ${c.cls} mt-1 tabular-nums truncate">${c.val}</div>
      <div class="text-[11px] text-slate-400 mt-1">${c.sub}</div>
    </div>
  `
    )
    .join('');

  const rows = STATE.centers.map((c) => {
    const m = aggregateMetrics(getFilteredDaily(c.name, yr, 'ALL'), getFilteredRentals(c.name, yr, 'ALL'));
    const mi = calcBoxMargin(c);
    return { c, m, mi };
  });

  $('overview-center-tbody').innerHTML = rows.length
    ? rows
        .map(
          ({ c, m, mi }) => `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3 text-left font-extrabold text-slate-900">${escapeHtml(c.name)}</td>
        <td class="py-2.5 px-2.5"><span class="px-2 py-0.5 rounded bg-brand-50 text-brand-700 font-bold">${c.activeRounds.map((n) => n + '차').join(', ')}</span></td>
        <td class="py-2.5 px-2.5 font-extrabold text-brand-700">${fmtNum(mi.contract)}원</td>
        <td class="py-2.5 px-2.5 font-semibold text-slate-700">${mi.label}</td>
        <td class="py-2.5 px-2.5 font-extrabold text-emerald-700">${mi.marginWon.toFixed(1)}원 (${mi.marginPct.toFixed(2)}%)</td>
        <td class="py-2.5 px-3 font-bold">${fmtWonFull(m.totalRev)}</td>
        <td class="py-2.5 px-3 font-extrabold text-brand-700">${fmtWonFull(m.netProfit)}</td>
        <td class="py-2.5 px-2.5 font-bold">${fmtNum(m.totalBox)}</td>
        <td class="py-2.5 px-2">${m.productivity.toFixed(1)}</td>
        <td class="py-2.5 px-2">${fmtPct(m.spotRatio, 1)}</td>
        <td class="py-2.5 px-2.5 font-bold ${m.avgDelay > 3 ? 'text-rose-600' : m.avgDelay > 1 ? 'text-amber-600' : 'text-emerald-600'}">${fmtPct(m.avgDelay, 2)}</td>
        <td class="py-2.5 px-2.5">${m.avgTrunk.formatted} / ${m.avgDep.formatted}</td>
      </tr>
    `
        )
        .join('')
    : '<tr><td colspan="12" class="py-8 text-slate-400">등록된 센터가 없습니다.</td></tr>';

  destroyChart('overviewBars');
  STATE.charts.overviewBars = new Chart($('chart-overview-bars'), {
    type: 'bar',
    data: {
      labels: rows.map((x) => x.c.name),
      datasets: [
        { label: '총 매출(만원)', data: rows.map((x) => Math.round(x.m.totalRev / 10000)), backgroundColor: '#A78BFA', borderRadius: 6 },
        { label: '영업 순이익(만원)', data: rows.map((x) => Math.round(x.m.netProfit / 10000)), backgroundColor: '#5F0080', borderRadius: 6 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });

  const mLabels = [];
  const mVals = [];
  for (let i = 1; i <= 12; i++) {
    const mm = String(i).padStart(2, '0');
    mLabels.push(`${i}월`);
    mVals.push(getFilteredDaily('ALL', yr, mm).reduce((s, r) => s + (Number(r.총BOX) || 0), 0));
  }
  destroyChart('overviewTrend');
  STATE.charts.overviewTrend = new Chart($('chart-overview-trend'), {
    type: 'line',
    data: {
      labels: mLabels,
      datasets: [{ label: '전사 출고 BOX', data: mVals, borderColor: '#5F0080', backgroundColor: 'rgba(124,58,237,0.12)', fill: true, tension: 0.3 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
  });
}

// ============================================================================
// 3. TAB 2: 월별 KPI 리포트 + 하단 일별 운영 상세 기록 대장
// ============================================================================

function yoyBadgeHtml(cur, prev, invertGood = false) {
  if (prev === null || prev === undefined || prev === 0) return '';
  const pct = ((cur - prev) / Math.abs(prev)) * 100;
  const isGood = invertGood ? pct <= 0 : pct >= 0;
  const cls = isGood ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600';
  return `<span class="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${cls}">YoY ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%</span>`;
}

function renderMonthlyTab() {
  const cName = STATE.selectedCenter;
  const yr = STATE.selectedYear;
  const mm = STATE.selectedMonth;
  const periodText = `${cName === 'ALL' ? '전사 통합' : cName} · ${yr === 'ALL' ? '전체 연도' : yr + '년'} ${mm === 'ALL' ? '연간 전체' : Number(mm) + '월'}`;
  $('monthly-title').textContent = `${periodText} KPI 요약 리포트`;

  const dailyRows = getFilteredDaily(cName, yr, mm);
  const rentalRows = getFilteredRentals(cName, yr, mm);
  const m = aggregateMetrics(dailyRows, rentalRows);

  // 전년 동기간 비교용 YoY
  let pm = null;
  if (yr && yr !== 'ALL') {
    const prevYr = String(Number(yr) - 1);
    const pD = getFilteredDaily(cName, prevYr, mm);
    if (pD.length) pm = aggregateMetrics(pD, getFilteredRentals(cName, prevYr, mm));
  }

  const cfg = cName === 'ALL' ? null : getCenterCfg(cName);
  const marginDesc = cfg ? `${calcBoxMargin(cfg).label} + 임대수익` : '센터별 하불기준 + 임대수익';

  const cards = [
    { key: 'totalRev', title: '총 정산 매출액', val: fmtWonFull(m.totalRev), sub: `${fmtWonShort(m.totalRev)} (물류+임대)`, badge: pm ? yoyBadgeHtml(m.totalRev, pm.totalRev) : '', valCls: 'text-slate-900' },
    { key: 'netProfit', title: '영업 순이익', val: fmtWonFull(m.netProfit), sub: `${fmtWonShort(m.netProfit)} · ${marginDesc}`, badge: pm ? yoyBadgeHtml(m.netProfit, pm.netProfit) : '', valCls: 'text-brand-700' },
    { key: 'totalBox', title: '누적 물동량 (BOX)', val: `${fmtNum(m.totalBox)} BOX`, sub: `일평균 ${fmtNum(m.days ? m.totalBox / m.days : 0)} BOX (${m.days}일)`, badge: pm ? yoyBadgeHtml(m.totalBox, pm.totalBox) : '', valCls: 'text-slate-900' },
    { key: 'productivity', title: '차량당 생산성 · 점착', val: `${m.productivity.toFixed(1)} BOX`, sub: `점착/BOX ${m.boxPerHH.toFixed(2)} · 총가구 ${fmtNum(m.totalHH)}`, badge: pm ? yoyBadgeHtml(m.productivity, pm.productivity) : '', valCls: 'text-sky-700' },
    { key: 'spotRatio', title: '용차 의존도', val: fmtPct(m.spotRatio, 1), sub: `지입 ${fmtNum(m.jiip)} / 직영 ${fmtNum(m.direct)} / 용차 ${fmtNum(m.spot)}`, badge: pm ? yoyBadgeHtml(m.spotRatio, pm.spotRatio, true) : '', valCls: m.spotRatio > 20 ? 'text-amber-600' : 'text-slate-900' },
    { key: 'singleTripRatio', title: '단회 운행율', val: fmtPct(m.singleTripRatio, 1), sub: `1차 ${fmtNum(m.r1Single)} · 2차 ${fmtNum(m.r2Single)} · 3차 ${fmtNum(m.r3Single)}`, badge: '', valCls: 'text-indigo-700' },
    { key: 'avgDelay', title: '평균 지연배송율', val: fmtPct(m.avgDelay, 2), sub: m.avgDelay > 3 ? '🔴 위험 (>3%)' : m.avgDelay > 1 ? '🟠 주의 (>1%)' : '🟢 안정 (≤1%)', badge: pm ? yoyBadgeHtml(m.avgDelay, pm.avgDelay, true) : '', valCls: m.avgDelay > 3 ? 'text-rose-600' : m.avgDelay > 1 ? 'text-amber-600' : 'text-emerald-600' },
    { key: 'avgTime', title: '평균 간선막차 / 출차', val: `${m.avgTrunk.formatted} / ${m.avgDep.formatted}`, sub: '기간 내 입차·최종출차 평균 시각', badge: '', valCls: 'text-slate-900' }
  ];

  $('monthly-kpi-grid').innerHTML = cards
    .map(
      (c) => `
    <button type="button" onclick="openDrilldown('${c.key}', '${escapeAttr(c.title)}')" class="kpi-card card p-4 text-left w-full">
      <div class="flex items-center justify-between gap-1.5">
        <span class="text-[11px] font-bold text-slate-500">${c.title}</span>
        ${c.badge}
      </div>
      <div class="text-lg sm:text-xl font-extrabold ${c.valCls} mt-1.5 tabular-nums truncate">${c.val}</div>
      <div class="text-[11px] text-slate-400 mt-1 truncate">${c.sub}</div>
    </button>
  `
    )
    .join('');

  // 물동량·생산성 트렌드 차트
  const isAllM = mm === 'ALL';
  const bucket = {};
  dailyRows.forEach((r) => {
    const k = isAllM ? String(r.운영일자).slice(0, 7) : String(r.운영일자).slice(5);
    if (!bucket[k]) bucket[k] = [];
    bucket[k].push(r);
  });
  const keys = Object.keys(bucket).sort();
  const volArr = keys.map((k) => bucket[k].reduce((s, r) => s + (Number(r.총BOX) || 0), 0));
  const prodArr = keys.map((k) => Number(aggregateMetrics(bucket[k], []).productivity.toFixed(1)));

  destroyChart('monthlyVol');
  STATE.charts.monthlyVol = new Chart($('chart-monthly-vol'), {
    data: {
      labels: keys,
      datasets: [
        { type: 'bar', label: '물동량(BOX)', data: volArr, backgroundColor: 'rgba(124,58,237,0.75)', borderRadius: 5, yAxisID: 'y' },
        { type: 'line', label: '생산성(BOX/대)', data: prodArr, borderColor: '#0EA5E9', backgroundColor: '#0EA5E9', tension: 0.3, yAxisID: 'y1' }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { position: 'left' }, y1: { position: 'right', grid: { drawOnChartArea: false } } }
    }
  });

  // 차량 투입 구조 도넛
  destroyChart('monthlyFleet');
  STATE.charts.monthlyFleet = new Chart($('chart-monthly-fleet'), {
    type: 'doughnut',
    data: {
      labels: ['지입차', '직영', '용차'],
      datasets: [{ data: [m.jiip, m.direct, m.spot], backgroundColor: ['#5F0080', '#0EA5E9', '#F59E0B'] }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });

  // 활성 회차별 비중 차트
  const activeRounds = cfg ? cfg.activeRounds : [1, 2, 3];
  $('monthly-round-sub').textContent = `활성 회차: ${activeRounds.map((r) => r + '차').join(', ')}`;
  destroyChart('monthlyRounds');
  STATE.charts.monthlyRounds = new Chart($('chart-monthly-rounds'), {
    type: 'bar',
    data: {
      labels: activeRounds.map((r) => `${r}회차`),
      datasets: [
        { label: '누적 가구수', data: activeRounds.map((r) => m[`r${r}HH`]), backgroundColor: '#7C3AED', borderRadius: 6 },
        { label: '누적 배차(대)', data: activeRounds.map((r) => m[`r${r}Veh`]), backgroundColor: '#38BDF8', borderRadius: 6 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });

  renderMonthlyDailyLedger(dailyRows, activeRounds);
}

// 월별 리포트 맨 아래 일별 운영 상세 기록 대장 (1일~말일 오름차순 · 사진 컬럼 순서)
function renderMonthlyDailyLedger(dailyRows, activeRounds) {
  const mmLabel = STATE.selectedMonth === 'ALL' ? `${STATE.selectedYear === 'ALL' ? '전체' : STATE.selectedYear + '년 전체'}` : `${Number(STATE.selectedMonth)}월`;
  $('monthly-daily-title').textContent = `${mmLabel} 일별 운영 상세 기록 대장`;

  const showCenterCol = STATE.selectedCenter === 'ALL';
  const roundTh = activeRounds
    .map((r) => `<th class="py-3 px-2">${r}차 가구</th><th class="py-3 px-2">${r}차 배차</th><th class="py-3 px-2 text-brand-600">${r}차 단회</th>`)
    .join('');

  $('monthly-daily-thead').innerHTML = `
    <tr>
      ${showCenterCol ? '<th class="py-3 px-2.5">센터</th>' : ''}
      <th class="py-3 px-3">구분/일자</th>
      <th class="py-3 px-2.5">물동량</th>
      <th class="py-3 px-2.5">가구수</th>
      <th class="py-3 px-2 text-blue-600">총대수</th>
      <th class="py-3 px-2">지입</th>
      <th class="py-3 px-2">직영</th>
      <th class="py-3 px-2 text-amber-600">용차</th>
      <th class="py-3 px-2 text-sky-600">생산성</th>
      ${roundTh}
      <th class="py-3 px-2.5">간선막차</th>
      <th class="py-3 px-2.5">최종출차</th>
      <th class="py-3 px-2.5 text-rose-600">지연배송율</th>
      <th class="py-3 px-2 text-brand-700">점착/BOX</th>
      <th class="py-3 px-3 text-emerald-700">매출액(원)</th>
      <th class="py-3 px-2 text-brand-700">AI 진단</th>
    </tr>
  `;

  const sorted = [...dailyRows].sort((a, b) => String(a.운영일자).localeCompare(String(b.운영일자)));
  if (!sorted.length) {
    const cols = 15 + activeRounds.length * 3 + (showCenterCol ? 1 : 0);
    $('monthly-daily-tbody').innerHTML = `<tr><td colspan="${cols}" class="py-10 text-slate-400">선택한 기간의 일별 기록이 없습니다.</td></tr>`;
    $('monthly-daily-tfoot').innerHTML = '';
    return;
  }

  $('monthly-daily-tbody').innerHTML = sorted
    .map((r) => {
      const cfg = getCenterCfg(r.center);
      const box = Number(r.총BOX) || 0;
      const hh = Number(r.총가구수) || (Number(r['1차_가구']) || 0) + (Number(r['2차_가구']) || 0) + (Number(r['3차_가구']) || 0);
      const veh = Number(r.총차량) || (Number(r.지입차) || 0) + (Number(r.직영) || 0) + (Number(r.용차) || 0);
      const prod = veh > 0 ? (box / veh).toFixed(1) : '0.0';
      const boxHH = hh > 0 ? (box / hh).toFixed(2) : '0.00';
      const delay = Number(r['지연배송율(%)']) || 0;
      const rev = box * (Number(cfg.boxUnitPrice) || 1070);

      const rTds = activeRounds
        .map(
          (n) => `
        <td class="py-2.5 px-2">${fmtNum(r[`${n}차_가구`])}</td>
        <td class="py-2.5 px-2">${fmtNum(r[`${n}차_차량`])}</td>
        <td class="py-2.5 px-2 font-bold text-brand-600">${fmtNum(r[`${n}차_단회`])}</td>
      `
        )
        .join('');

      return `
        <tr class="hover:bg-brand-50/30">
          ${showCenterCol ? `<td class="py-2.5 px-2.5 font-bold text-slate-600">${escapeHtml(r.center)}</td>` : ''}
          <td class="py-2.5 px-3 font-extrabold text-slate-900">${escapeHtml(r.운영일자)}</td>
          <td class="py-2.5 px-2.5 font-extrabold text-slate-900">${fmtNum(box)}</td>
          <td class="py-2.5 px-2.5">${fmtNum(hh)}</td>
          <td class="py-2.5 px-2 font-extrabold text-blue-600">${fmtNum(veh)}</td>
          <td class="py-2.5 px-2">${fmtNum(r.지입차)}</td>
          <td class="py-2.5 px-2">${fmtNum(r.직영)}</td>
          <td class="py-2.5 px-2 font-bold text-amber-600">${fmtNum(r.용차)}</td>
          <td class="py-2.5 px-2 font-bold text-sky-600">${prod}</td>
          ${rTds}
          <td class="py-2.5 px-2.5">${escapeHtml(r.간선막차 || '-')}</td>
          <td class="py-2.5 px-2.5">${escapeHtml(r.최종출차 || '-')}</td>
          <td class="py-2.5 px-2.5 font-bold ${delay > 3 ? 'text-rose-600' : delay > 1 ? 'text-amber-600' : 'text-emerald-600'}">${delay === 0 ? '0%' : delay.toFixed(2) + '%'}</td>
          <td class="py-2.5 px-2 font-bold text-brand-700">${boxHH}</td>
          <td class="py-2.5 px-3 font-extrabold text-emerald-700">${fmtNum(rev)}</td>
          <td class="py-2 px-2">
            <button type="button" onclick="diagnoseDayWithAi('${escapeAttr(r.id)}')" class="px-2 py-1 rounded-lg bg-brand-50 hover:bg-brand-700 text-brand-700 hover:text-white font-bold text-[10px] transition">✨ AI</button>
          </td>
        </tr>
      `;
    })
    .join('');

  const agg = aggregateMetrics(sorted, []);
  const rFoot = activeRounds
    .map(
      (n) => `
    <td class="py-3 px-2">${fmtNum(agg[`r${n}HH`])}</td>
    <td class="py-3 px-2">${fmtNum(agg[`r${n}Veh`])}</td>
    <td class="py-3 px-2 text-brand-700">${fmtNum(agg[`r${n}Single`])}</td>
  `
    )
    .join('');

  $('monthly-daily-tfoot').innerHTML = `
    <tr class="bg-brand-50/70 border-t-2 border-brand-200 font-extrabold text-slate-900">
      ${showCenterCol ? '<td class="py-3 px-2.5">합계/평균</td>' : ''}
      <td class="py-3 px-3 text-brand-800">합계/평균 (${agg.days}일)</td>
      <td class="py-3 px-2.5">${fmtNum(agg.totalBox)}</td>
      <td class="py-3 px-2.5">${fmtNum(agg.totalHH)}</td>
      <td class="py-3 px-2 text-blue-700">${fmtNum(agg.totalVeh)}</td>
      <td class="py-3 px-2">${fmtNum(agg.jiip)}</td>
      <td class="py-3 px-2">${fmtNum(agg.direct)}</td>
      <td class="py-3 px-2 text-amber-700">${fmtNum(agg.spot)}</td>
      <td class="py-3 px-2 text-sky-700">${agg.productivity.toFixed(1)}</td>
      ${rFoot}
      <td class="py-3 px-2.5 text-brand-700">${agg.avgTrunk.formatted}</td>
      <td class="py-3 px-2.5 text-brand-700">${agg.avgDep.formatted}</td>
      <td class="py-3 px-2.5 ${agg.avgDelay > 3 ? 'text-rose-600' : agg.avgDelay > 1 ? 'text-amber-600' : 'text-emerald-700'}">${agg.avgDelay.toFixed(2)}%</td>
      <td class="py-3 px-2 text-brand-700">${agg.boxPerHH.toFixed(2)}</td>
      <td class="py-3 px-3 text-emerald-700">${fmtNum(agg.logisticsRev)}</td>
      <td class="py-3 px-2">-</td>
    </tr>
  `;
}

// ============================================================================
// 4. TAB 3: 전년도 비교 (YoY)
// ============================================================================

function renderYoYTab() {
  const cName = STATE.selectedCenter;
  const bYr = STATE.yoyBaseYear;
  const cYr = STATE.yoyCompYear;
  const matchedOnly = STATE.yoyMode === 'MATCHED';

  const bDailyAll = getFilteredDaily(cName, bYr, 'ALL');
  const activeMonths = new Set(bDailyAll.map((r) => String(r.운영일자).slice(5, 7)));

  const filterByMode = (arr, isRental) => {
    if (!matchedOnly || !activeMonths.size) return arr;
    return arr.filter((r) => activeMonths.has(String(isRental ? r.귀속월 : r.운영일자).slice(5, 7)));
  };

  const bM = aggregateMetrics(bDailyAll, filterByMode(getFilteredRentals(cName, bYr, 'ALL'), true));
  const cM = aggregateMetrics(
    filterByMode(getFilteredDaily(cName, cYr, 'ALL'), false),
    filterByMode(getFilteredRentals(cName, cYr, 'ALL'), true)
  );

  const diffTxt = (cur, prev, invert = false) => {
    if (!prev) return '<span class="text-slate-400">비교 데이터 없음</span>';
    const p = ((cur - prev) / Math.abs(prev)) * 100;
    const good = invert ? p <= 0 : p >= 0;
    return `<span class="font-extrabold ${good ? 'text-emerald-600' : 'text-rose-600'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}%</span>`;
  };

  $('yoy-kpi-grid').innerHTML = [
    { label: `총 매출 (${bYr} vs ${cYr})`, val: fmtWonFull(bM.totalRev), sub: `${cYr}년 ${fmtWonShort(cM.totalRev)} · ${diffTxt(bM.totalRev, cM.totalRev)}` },
    { label: '영업 순이익', val: fmtWonFull(bM.netProfit), sub: `${cYr}년 ${fmtWonShort(cM.netProfit)} · ${diffTxt(bM.netProfit, cM.netProfit)}` },
    { label: '누적 물동량', val: `${fmtNum(bM.totalBox)} BOX`, sub: `${cYr}년 ${fmtNum(cM.totalBox)} · ${diffTxt(bM.totalBox, cM.totalBox)}` },
    { label: '평균 지연배송율', val: fmtPct(bM.avgDelay, 2), sub: `${cYr}년 ${fmtPct(cM.avgDelay, 2)} · ${diffTxt(bM.avgDelay, cM.avgDelay, true)}` },
    { label: '평균 막차 / 출차', val: `${bM.avgTrunk.formatted} / ${bM.avgDep.formatted}`, sub: `${cYr}년 ${cM.avgTrunk.formatted} / ${cM.avgDep.formatted}` }
  ]
    .map(
      (x) => `
    <div class="card p-4">
      <div class="text-[11px] font-bold text-slate-500">${x.label}</div>
      <div class="text-base sm:text-lg font-extrabold text-slate-900 mt-1 tabular-nums truncate">${x.val}</div>
      <div class="text-[11px] text-slate-500 mt-1">${x.sub}</div>
    </div>
  `
    )
    .join('');

  const mLabels = [];
  const bBoxes = [];
  const cBoxes = [];
  let rowsHtml = '';

  for (let i = 1; i <= 12; i++) {
    const mm = String(i).padStart(2, '0');
    const bm = aggregateMetrics(getFilteredDaily(cName, bYr, mm), getFilteredRentals(cName, bYr, mm));
    const cm = aggregateMetrics(getFilteredDaily(cName, cYr, mm), getFilteredRentals(cName, cYr, mm));
    mLabels.push(`${i}월`);
    bBoxes.push(bm.totalBox);
    cBoxes.push(cm.totalBox);

    rowsHtml += `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3 font-extrabold text-slate-900">${i}월</td>
        <td class="py-2.5 px-2.5 font-bold">${fmtNum(bm.totalBox)}</td>
        <td class="py-2.5 px-2.5 text-slate-500">${fmtNum(cm.totalBox)}</td>
        <td class="py-2.5 px-2.5">${diffTxt(bm.totalBox, cm.totalBox)}</td>
        <td class="py-2.5 px-2.5 font-bold text-brand-700">${fmtWonShort(bm.netProfit)}</td>
        <td class="py-2.5 px-2.5 text-slate-500">${fmtWonShort(cm.netProfit)}</td>
        <td class="py-2.5 px-2.5">${diffTxt(bm.netProfit, cm.netProfit)}</td>
        <td class="py-2.5 px-2.5 font-bold">${bm.days ? fmtPct(bm.avgDelay, 2) : '-'}</td>
        <td class="py-2.5 px-2.5 text-slate-500">${cm.days ? fmtPct(cm.avgDelay, 2) : '-'}</td>
        <td class="py-2.5 px-2.5">${bm.avgDep.formatted} / ${cm.avgDep.formatted}</td>
      </tr>
    `;
  }

  $('yoy-thead').innerHTML = `
    <tr>
      <th class="py-3 px-3">월</th>
      <th class="py-3 px-2.5">${bYr} BOX</th>
      <th class="py-3 px-2.5">${cYr} BOX</th>
      <th class="py-3 px-2.5">물동량 증감</th>
      <th class="py-3 px-2.5">${bYr} 순이익</th>
      <th class="py-3 px-2.5">${cYr} 순이익</th>
      <th class="py-3 px-2.5">순이익 증감</th>
      <th class="py-3 px-2.5">${bYr} 지연율</th>
      <th class="py-3 px-2.5">${cYr} 지연율</th>
      <th class="py-3 px-2.5">평균 출차 (${bYr}/${cYr})</th>
    </tr>
  `;
  $('yoy-tbody').innerHTML = rowsHtml;
  $('yoy-tfoot').innerHTML = `
    <tr class="bg-brand-50/70 font-extrabold border-t-2 border-brand-200">
      <td class="py-3 px-3">합계/평균</td>
      <td class="py-3 px-2.5">${fmtNum(bM.totalBox)}</td>
      <td class="py-3 px-2.5">${fmtNum(cM.totalBox)}</td>
      <td class="py-3 px-2.5">${diffTxt(bM.totalBox, cM.totalBox)}</td>
      <td class="py-3 px-2.5 text-brand-700">${fmtWonShort(bM.netProfit)}</td>
      <td class="py-3 px-2.5">${fmtWonShort(cM.netProfit)}</td>
      <td class="py-3 px-2.5">${diffTxt(bM.netProfit, cM.netProfit)}</td>
      <td class="py-3 px-2.5">${fmtPct(bM.avgDelay, 2)}</td>
      <td class="py-3 px-2.5">${fmtPct(cM.avgDelay, 2)}</td>
      <td class="py-3 px-2.5">${bM.avgDep.formatted} / ${cM.avgDep.formatted}</td>
    </tr>
  `;

  destroyChart('yoyMonthly');
  STATE.charts.yoyMonthly = new Chart($('chart-yoy-monthly'), {
    type: 'bar',
    data: {
      labels: mLabels,
      datasets: [
        { label: `${bYr}년 물동량`, data: bBoxes, backgroundColor: '#5F0080', borderRadius: 5 },
        { label: `${cYr}년 물동량`, data: cBoxes, backgroundColor: '#CBD5E1', borderRadius: 5 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });
}

// ============================================================================
// 5. TAB 4: 주별 KPI 추이 (한국식 월별 주차)
// ============================================================================

function renderWeeklyTab() {
  const rows = getFilteredDaily(STATE.selectedCenter, STATE.selectedYear, STATE.weeklyMonth);
  const map = new Map();
  rows.forEach((r) => {
    const w = getKoreanMonthWeek(r.운영일자);
    if (!map.has(w.key)) map.set(w.key, { label: w.label, rows: [] });
    map.get(w.key).rows.push(r);
  });

  const weeks = Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, v]) => ({ key: k, label: v.label, m: aggregateMetrics(v.rows, []) }));

  destroyChart('weekly');
  STATE.charts.weekly = new Chart($('chart-weekly'), {
    data: {
      labels: weeks.map((w) => w.label.replace(/^\d{4}년 /, '')),
      datasets: [
        { type: 'bar', label: '누적 BOX', data: weeks.map((w) => w.m.totalBox), backgroundColor: 'rgba(124,58,237,0.75)', borderRadius: 5, yAxisID: 'y' },
        { type: 'line', label: '평균 지연율(%)', data: weeks.map((w) => Number(w.m.avgDelay.toFixed(2))), borderColor: '#E11D48', backgroundColor: '#E11D48', tension: 0.3, yAxisID: 'y1' }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
      scales: { y: { position: 'left' }, y1: { position: 'right', grid: { drawOnChartArea: false } } }
    }
  });

  $('weekly-tbody').innerHTML = weeks.length
    ? weeks
        .map((w, idx) => {
          const prev = idx > 0 ? weeks[idx - 1].m.totalBox : 0;
          const wow = prev > 0 ? ((w.m.totalBox - prev) / prev) * 100 : null;
          const wowHtml =
            wow === null
              ? '<span class="text-slate-400">-</span>'
              : `<span class="font-bold ${wow >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${wow >= 0 ? '+' : ''}${wow.toFixed(1)}%</span>`;
          return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 text-left font-bold text-slate-800">${escapeHtml(w.label)}</td>
          <td class="py-2.5 px-2">${w.m.days}일</td>
          <td class="py-2.5 px-2.5 font-extrabold">${fmtNum(w.m.totalBox)}</td>
          <td class="py-2.5 px-2.5">${wowHtml}</td>
          <td class="py-2.5 px-2">${fmtNum(w.m.totalVeh)}</td>
          <td class="py-2.5 px-2 font-bold text-sky-700">${w.m.productivity.toFixed(1)}</td>
          <td class="py-2.5 px-2">${fmtPct(w.m.spotRatio, 1)}</td>
          <td class="py-2.5 px-2">${w.m.avgTrunk.formatted} / ${w.m.avgDep.formatted}</td>
          <td class="py-2.5 px-2.5 font-bold ${w.m.avgDelay > 3 ? 'text-rose-600' : w.m.avgDelay > 1 ? 'text-amber-600' : 'text-emerald-600'}">${fmtPct(w.m.avgDelay, 2)}</td>
          <td class="py-2.5 px-3 font-extrabold text-emerald-700">${fmtWonFull(w.m.logisticsRev)}</td>
        </tr>
      `;
        })
        .join('')
    : '<tr><td colspan="10" class="py-8 text-slate-400">조회된 주간 실적이 없습니다.</td></tr>';
}

// ============================================================================
// 6. TAB 5: 일별 상세 · 실적 입력 (구글 시트 신규 컬럼 순서)
// ============================================================================

function buildDailyRoundInputs() {
  const cName = $('df-center').value || STATE.centers[0]?.name || '';
  const cfg = getCenterCfg(cName);
  const wrap = $('df-rounds-container');
  wrap.innerHTML = cfg.activeRounds
    .map(
      (r) => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
      <div class="text-xs font-extrabold text-brand-700 mb-2">🔄 ${r}회차 라우팅</div>
      <div class="grid grid-cols-3 gap-2">
        <div>
          <label class="block text-[10px] font-bold text-slate-500 mb-1">가구수</label>
          <input id="df-r${r}-hh" type="number" min="0" value="0" class="df-hh-in w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums" />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-500 mb-1">배차(대)</label>
          <input id="df-r${r}-veh" type="number" min="0" value="0" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums" />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-500 mb-1">단회(대)</label>
          <input id="df-r${r}-single" type="number" min="0" value="0" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums" />
        </div>
      </div>
    </div>
  `
    )
    .join('');

  document.querySelectorAll('.df-hh-in').forEach((inp) => inp.addEventListener('input', recalcDailyAutoFields));
  recalcDailyAutoFields();
}

function recalcDailyAutoFields() {
  const v = (Number($('df-jiip').value) || 0) + (Number($('df-direct').value) || 0) + (Number($('df-spot').value) || 0);
  $('df-total-veh').value = v;
  let hh = 0;
  document.querySelectorAll('.df-hh-in').forEach((i) => {
    hh += Number(i.value) || 0;
  });
  $('df-total-hh').value = hh;
}

function resetDailyForm() {
  $('df-date').value = new Date().toISOString().slice(0, 10);
  ['df-jiip', 'df-direct', 'df-spot', 'df-box', 'df-delay'].forEach((id) => {
    $(id).value = 0;
  });
  $('df-dep').value = '';
  $('df-trunk').value = '';
  buildDailyRoundInputs();
}

function renderDailyTab() {
  const q = ($('daily-search').value || '').trim();
  const rows = getFilteredDaily(STATE.selectedCenter, STATE.selectedYear, 'ALL')
    .filter((r) => !q || String(r.운영일자).includes(q) || String(r.center).includes(q))
    .sort((a, b) =>
      STATE.dailySortDesc
        ? String(b.운영일자).localeCompare(String(a.운영일자))
        : String(a.운영일자).localeCompare(String(b.운영일자))
    );

  const cfg = STATE.selectedCenter === 'ALL' ? null : getCenterCfg(STATE.selectedCenter);
  const rounds = cfg ? cfg.activeRounds : [1, 2, 3];

  const rTh = rounds
    .map((r) => `<th class="py-2.5 px-2">${r}차_가구</th><th class="py-2.5 px-2">${r}차_차량</th><th class="py-2.5 px-2">${r}차_단회</th>`)
    .join('');

  $('daily-sheet-thead').innerHTML = `
    <tr>
      <th class="py-2.5 px-2.5">센터</th>
      <th class="py-2.5 px-2.5">운영일자</th>
      <th class="py-2.5 px-2 text-brand-700">총차량</th>
      <th class="py-2.5 px-2">지입차</th>
      <th class="py-2.5 px-2">직영</th>
      <th class="py-2.5 px-2">용차</th>
      ${rTh}
      <th class="py-2.5 px-2">총가구수</th>
      <th class="py-2.5 px-2.5">총BOX</th>
      <th class="py-2.5 px-2">최종출차</th>
      <th class="py-2.5 px-2">간선막차</th>
      <th class="py-2.5 px-2.5 text-rose-600">지연배송율</th>
      <th class="py-2.5 px-2.5">관리</th>
    </tr>
  `;

  $('daily-sheet-tbody').innerHTML = rows.length
    ? rows
        .map((r) => {
          const rTd = rounds
            .map(
              (n) => `<td class="py-2 px-2">${fmtNum(r[`${n}차_가구`])}</td><td class="py-2 px-2">${fmtNum(r[`${n}차_차량`])}</td><td class="py-2 px-2">${fmtNum(r[`${n}차_단회`])}</td>`
            )
            .join('');
          const dl = Number(r['지연배송율(%)']) || 0;
          const veh = Number(r.총차량) || (Number(r.지입차) || 0) + (Number(r.직영) || 0) + (Number(r.용차) || 0);
          const hh = Number(r.총가구수) || (Number(r['1차_가구']) || 0) + (Number(r['2차_가구']) || 0) + (Number(r['3차_가구']) || 0);

          return `
        <tr class="hover:bg-slate-50">
          <td class="py-2 px-2.5 font-bold">${escapeHtml(r.center)}</td>
          <td class="py-2 px-2.5 font-extrabold">${escapeHtml(r.운영일자)}</td>
          <td class="py-2 px-2 font-extrabold text-brand-700">${fmtNum(veh)}</td>
          <td class="py-2 px-2">${fmtNum(r.지입차)}</td>
          <td class="py-2 px-2">${fmtNum(r.직영)}</td>
          <td class="py-2 px-2">${fmtNum(r.용차)}</td>
          ${rTd}
          <td class="py-2 px-2 font-semibold">${fmtNum(hh)}</td>
          <td class="py-2 px-2.5 font-extrabold">${fmtNum(r.총BOX)}</td>
          <td class="py-2 px-2">${escapeHtml(r.최종출차 || '-')}</td>
          <td class="py-2 px-2">${escapeHtml(r.간선막차 || '-')}</td>
          <td class="py-2 px-2.5 font-bold ${dl > 3 ? 'text-rose-600' : dl > 1 ? 'text-amber-600' : 'text-emerald-600'}">${dl.toFixed(2)}%</td>
          <td class="py-2 px-2.5 space-x-1">
            <button type="button" onclick="editDailyRow('${escapeAttr(r.id)}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-brand-100 text-slate-700 font-bold text-[10px]">수정</button>
            <button type="button" onclick="deleteDailyRow('${escapeAttr(r.center)}', '${escapeAttr(r.운영일자)}')" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]">삭제</button>
          </td>
        </tr>
      `;
        })
        .join('')
    : `<tr><td colspan="${12 + rounds.length * 3}" class="py-8 text-slate-400">조회된 데이터가 없습니다.</td></tr>`;
}

window.editDailyRow = function (id) {
  const r = STATE.dailyRecords.find((x) => x.id === id);
  if (!r) return;
  $('df-center').value = r.center;
  buildDailyRoundInputs();
  $('df-date').value = r.운영일자;
  $('df-jiip').value = Number(r.지입차) || 0;
  $('df-direct').value = Number(r.직영) || 0;
  $('df-spot').value = Number(r.용차) || 0;
  $('df-box').value = Number(r.총BOX) || 0;
  $('df-dep').value = r.최종출차 || '';
  $('df-trunk').value = r.간선막차 || '';
  $('df-delay').value = Number(r['지연배송율(%)']) || 0;

  [1, 2, 3].forEach((n) => {
    if ($(`df-r${n}-hh`)) $(`df-r${n}-hh`).value = Number(r[`${n}차_가구`]) || 0;
    if ($(`df-r${n}-veh`)) $(`df-r${n}-veh`).value = Number(r[`${n}차_차량`]) || 0;
    if ($(`df-r${n}-single`)) $(`df-r${n}-single`).value = Number(r[`${n}차_단회`]) || 0;
  });

  recalcDailyAutoFields();
  switchTab('daily');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  showToast(`${r.center} ${r.운영일자} 실적을 입력창에 불러왔습니다.`, 'info');
};

window.deleteDailyRow = function (center, date) {
  askConfirm(`[${center}] ${date} 일별 실적 행을 구글 시트에서 영구 삭제할까요?`, async () => {
    try {
      const res = await callGasApi({ action: 'deleteDaily', token: STATE.token, center, date });
      if (!res.success) throw new Error(res.message || '삭제 실패');
      await loadAllSheetData(true);
      showToast('구글 시트에서 삭제되었습니다.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
};

// ============================================================================
// 7. TAB 6: 임대 · 지입 정산 관리
// ============================================================================

function recalcRentalPreview() {
  const cnt = Number($('rf-count').value) || 0;
  const rent = Number($('rf-rent').value) || 0;
  const jiip = Number($('rf-jiip').value) || 0;
  const adj = Number($('rf-adj').value) || 0;
  const tot = cnt * (rent + jiip) + adj;
  $('rf-total-preview').textContent = fmtWonFull(tot);
  return tot;
}

function resetRentalForm() {
  $('rf-id').value = '';
  const yr = STATE.selectedYear === 'ALL' || !STATE.selectedYear ? new Date().getFullYear() : STATE.selectedYear;
  $('rf-ym').value = `${yr}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  $('rf-item').value = '';
  ['rf-count', 'rf-rent', 'rf-jiip', 'rf-adj'].forEach((id) => {
    $(id).value = 0;
  });
  recalcRentalPreview();
}

function renderRentalTab() {
  const rows = getFilteredRentals(STATE.selectedCenter, STATE.selectedYear, 'ALL').sort((a, b) =>
    String(b.귀속월).localeCompare(String(a.귀속월))
  );

  const mMap = {};
  rows.forEach((r) => {
    const ym = r.귀속월 || '-';
    if (!mMap[ym]) mMap[ym] = { rentCnt: 0, jiipCnt: 0, adj: 0, total: 0 };
    const isJiip = String(r.정산항목 || '').includes('지입');
    if (isJiip) mMap[ym].jiipCnt += Number(r.투입대수) || 0;
    else mMap[ym].rentCnt += Number(r.투입대수) || 0;
    mMap[ym].adj += Number(r.공제오류금액) || 0;
    mMap[ym].total += Number(r.최종정산금액) || 0;
  });

  const yms = Object.keys(mMap).sort().reverse();
  $('rental-summary-tbody').innerHTML = yms.length
    ? yms
        .map(
          (ym) => `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-3 font-extrabold">${escapeHtml(ym)}</td>
        <td class="py-2.5 px-3">${fmtNum(mMap[ym].rentCnt)}대</td>
        <td class="py-2.5 px-3">${fmtNum(mMap[ym].jiipCnt)}대</td>
        <td class="py-2.5 px-3 ${mMap[ym].adj < 0 ? 'text-rose-600' : 'text-slate-700'}">${fmtWonFull(mMap[ym].adj)}</td>
        <td class="py-2.5 px-3 font-extrabold text-brand-700">${fmtWonFull(mMap[ym].total)}</td>
      </tr>
    `
        )
        .join('')
    : '<tr><td colspan="5" class="py-6 text-slate-400">정산 데이터가 없습니다.</td></tr>';

  $('rental-detail-tbody').innerHTML = rows.length
    ? rows
        .map(
          (r) => `
      <tr class="hover:bg-slate-50">
        <td class="py-2 px-3 font-bold">${escapeHtml(r.center)}</td>
        <td class="py-2 px-3 font-bold">${escapeHtml(r.귀속월)}</td>
        <td class="py-2 px-3 text-left font-semibold">${escapeHtml(r.정산항목)}</td>
        <td class="py-2 px-2.5">${fmtNum(r.투입대수)}</td>
        <td class="py-2 px-2.5">${fmtNum(r.임대료단가)}</td>
        <td class="py-2 px-2.5">${fmtNum(r.지입료단가)}</td>
        <td class="py-2 px-2.5 ${Number(r.공제오류금액) < 0 ? 'text-rose-600' : ''}">${fmtNum(r.공제오류금액)}</td>
        <td class="py-2 px-3 font-extrabold text-brand-700">${fmtWonFull(r.최종정산금액)}</td>
        <td class="py-2 px-3 space-x-1">
          <button type="button" onclick="editRentalRow('${escapeAttr(r.id)}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-brand-100 text-[10px] font-bold">수정</button>
          <button type="button" onclick="deleteRentalRow('${escapeAttr(r.center)}', '${escapeAttr(r.id)}')" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-bold">삭제</button>
        </td>
      </tr>
    `
        )
        .join('')
    : '<tr><td colspan="9" class="py-8 text-slate-400">등록된 상세 정산 내역이 없습니다.</td></tr>';
}

window.editRentalRow = function (id) {
  const r = STATE.rentalRecords.find((x) => x.id === id);
  if (!r) return;
  $('rf-id').value = r.id;
  $('rf-center').value = r.center;
  $('rf-ym').value = r.귀속월;
  $('rf-item').value = r.정산항목;
  $('rf-count').value = Number(r.투입대수) || 0;
  $('rf-rent').value = Number(r.임대료단가) || 0;
  $('rf-jiip').value = Number(r.지입료단가) || 0;
  $('rf-adj').value = Number(r.공제오류금액) || 0;
  recalcRentalPreview();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteRentalRow = function (center, id) {
  askConfirm('선택한 정산 내역을 구글 시트에서 삭제하시겠습니까?', async () => {
    try {
      const res = await callGasApi({ action: 'deleteRental', token: STATE.token, center, id });
      if (!res.success) throw new Error(res.message || '삭제 실패');
      await loadAllSheetData(true);
      showToast('정산 내역이 삭제되었습니다.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
};

// ============================================================================
// 8. TAB 7: 박스단가 · 하불단가 시뮬레이터
// ============================================================================

function loadCenterIntoSimulator() {
  const cName = STATE.selectedCenter === 'ALL' ? STATE.centers[0]?.name || '' : STATE.selectedCenter;
  const cfg = getCenterCfg(cName);
  const dRows = getFilteredDaily(cName, STATE.selectedYear, STATE.selectedMonth);
  const rRows = getFilteredRentals(cName, STATE.selectedYear, STATE.selectedMonth);
  const m = aggregateMetrics(dRows, rRows);

  if (m.days > 0) {
    $('sim-daily-box').value = Math.round(m.totalBox / m.days);
    $('sim-prod').value = Math.max(80, Math.round(m.productivity));
  }
  const distinctMonths = new Set(rRows.map((r) => r.귀속월)).size || 1;
  if (m.rentalRev !== 0) {
    $('sim-rental-base').value = Math.round(m.rentalRev / distinctMonths);
  }

  $('sim-contract').value = cfg.boxUnitPrice;
  $('sim-sub-type').value = cfg.subcontractType;
  $('sim-sub-val').value = cfg.subcontractValue;
  renderSimulator();
}

function renderSimulator() {
  const subType = $('sim-sub-type').value;
  $('sim-sub-label').textContent = subType === 'UNIT' ? '하불단가 (원/BOX)' : '하불율 (%)';

  const dailyBox = Number($('sim-daily-box').value) || 0;
  const days = Number($('sim-days').value) || 30;
  const contract = Number($('sim-contract').value) || 0;
  const subVal = Number($('sim-sub-val').value) || 0;
  const prod = Math.max(1, Number($('sim-prod').value) || 190);
  const rentalBase = Number($('sim-rental-base').value) || 0;
  const convCnt = Number($('sim-conv-count').value) || 0;
  const convUnit = Number($('sim-conv-unit').value) || 0;

  const convAdd = convCnt * convUnit;
  $('sim-conv-label').textContent = `${convCnt}대 (+${fmtWonFull(convAdd)})`;

  const monthBox = dailyBox * days;
  const marginPerBox = subType === 'UNIT' ? contract - subVal : (contract * (100 - subVal)) / 100;
  const simLogRev = monthBox * contract;
  const simLogMargin = monthBox * marginPerBox;
  const simRental = rentalBase + convAdd;
  const simTotalRev = simLogRev + simRental;
  const simNetProfit = simLogMargin + simRental;
  const reqVeh = Math.ceil(dailyBox / prod);

  const curD = getFilteredDaily(STATE.selectedCenter, STATE.selectedYear, STATE.selectedMonth);
  const curR = getFilteredRentals(STATE.selectedCenter, STATE.selectedYear, STATE.selectedMonth);
  const curM = aggregateMetrics(curD, curR);
  const curMonths = Math.max(1, new Set(curD.map((r) => String(r.운영일자).slice(0, 7))).size);
  const curMonthlyRev = curM.totalRev / curMonths;
  const curMonthlyProfit = curM.netProfit / curMonths;

  $('sim-result-cards').innerHTML = [
    { title: '예상 월 총매출', val: fmtWonFull(simTotalRev), sub: `${fmtWonShort(simTotalRev)} · 월 ${fmtNum(monthBox)} BOX`, cls: 'text-slate-900' },
    { title: '예상 월 영업 순이익', val: fmtWonFull(simNetProfit), sub: `${fmtWonShort(simNetProfit)} (하불마진 ${fmtWonShort(simLogMargin)} + 임대 ${fmtWonShort(simRental)})`, cls: 'text-brand-700' },
    { title: '박스당 순마진', val: `${marginPerBox.toFixed(1)}원 / BOX`, sub: `계약 ${fmtNum(contract)}원 · ${subType === 'UNIT' ? '하불 ' + fmtNum(subVal) + '원' : '하불율 ' + subVal + '%'}`, cls: 'text-emerald-700' },
    { title: '일일 필요 적정 차량', val: `${fmtNum(reqVeh)}대 / 일`, sub: `일 ${fmtNum(dailyBox)} BOX ÷ 생산성 ${prod} BOX`, cls: 'text-sky-700' }
  ]
    .map(
      (c) => `
    <div class="card p-4">
      <div class="text-[11px] font-bold text-slate-500">${c.title}</div>
      <div class="text-lg font-extrabold ${c.cls} mt-1 tabular-nums">${c.val}</div>
      <div class="text-[11px] text-slate-400 mt-1">${c.sub}</div>
    </div>
  `
    )
    .join('');

  destroyChart('sim');
  STATE.charts.sim = new Chart($('chart-sim'), {
    type: 'bar',
    data: {
      labels: ['월 매출(만원)', '월 영업 순이익(만원)'],
      datasets: [
        { label: '현재 월평균 실적', data: [Math.round(curMonthlyRev / 10000), Math.round(curMonthlyProfit / 10000)], backgroundColor: '#CBD5E1', borderRadius: 6 },
        { label: '시뮬레이션 예상', data: [Math.round(simTotalRev / 10000), Math.round(simNetProfit / 10000)], backgroundColor: '#5F0080', borderRadius: 6 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
  });
}

// ============================================================================
// 9. 드릴다운, 이상치 모달, 센터·하불 설정 모달
// ============================================================================

window.openDrilldown = function (metricKey, title) {
  const rows = getFilteredDaily(STATE.selectedCenter, STATE.selectedYear, STATE.selectedMonth);
  const byMonth = STATE.selectedMonth === 'ALL';
  const grp = {};
  rows.forEach((r) => {
    const k = byMonth ? String(r.운영일자).slice(0, 7) : r.운영일자;
    if (!grp[k]) grp[k] = [];
    grp[k].push(r);
  });

  const items = Object.keys(grp)
    .sort()
    .map((k) => {
      const rRows = byMonth ? getFilteredRentals(STATE.selectedCenter, STATE.selectedYear, k.slice(5, 7)) : [];
      const m = aggregateMetrics(grp[k], rRows);
      let val = 0, label = '';
      if (metricKey === 'totalRev') { val = Math.round(m.totalRev / 10000); label = fmtWonFull(m.totalRev); }
      else if (metricKey === 'netProfit') { val = Math.round(m.netProfit / 10000); label = fmtWonFull(m.netProfit); }
      else if (metricKey === 'totalBox') { val = m.totalBox; label = `${fmtNum(m.totalBox)} BOX`; }
      else if (metricKey === 'productivity') { val = Number(m.productivity.toFixed(1)); label = `${m.productivity.toFixed(1)} BOX`; }
      else if (metricKey === 'spotRatio') { val = Number(m.spotRatio.toFixed(1)); label = fmtPct(m.spotRatio, 1); }
      else if (metricKey === 'singleTripRatio') { val = Number(m.singleTripRatio.toFixed(1)); label = fmtPct(m.singleTripRatio, 1); }
      else if (metricKey === 'avgDelay') { val = Number(m.avgDelay.toFixed(2)); label = fmtPct(m.avgDelay, 2); }
      else { val = m.avgDep.minutes || 0; label = `막차 ${m.avgTrunk.formatted} / 출차 ${m.avgDep.formatted}`; }
      return { key: k, val, label };
    });

  STATE.currentDrilldown = { title, items };
  $('drilldown-title').textContent = `${title} 상세 드릴다운`;
  $('drilldown-sub').textContent = `${STATE.selectedCenter === 'ALL' ? '전사 통합' : STATE.selectedCenter} · ${STATE.selectedYear}년 ${STATE.selectedMonth === 'ALL' ? '월별 추이' : Number(STATE.selectedMonth) + '월 일별 추이'}`;
  $('drilldown-ai-box').classList.add('hidden');
  $('drilldown-ai-box').innerHTML = '';

  destroyChart('drilldown');
  STATE.charts.drilldown = new Chart($('chart-drilldown'), {
    type: 'line',
    data: {
      labels: items.map((x) => x.key),
      datasets: [{ label: title, data: items.map((x) => x.val), borderColor: '#5F0080', backgroundColor: 'rgba(124,58,237,0.12)', fill: true, tension: 0.3 }]
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
  });

  $('drilldown-table').innerHTML = `
    <table class="w-full text-xs text-center tabular-nums">
      <thead class="bg-slate-50 border-b border-slate-200 font-bold text-slate-600">
        <tr><th class="py-2 px-3">기간</th><th class="py-2 px-3">수치</th></tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${items.map((x) => `<tr><td class="py-2 px-3 font-bold">${escapeHtml(x.key)}</td><td class="py-2 px-3 font-extrabold text-brand-700">${escapeHtml(x.label)}</td></tr>`).join('')}
      </tbody>
    </table>
  `;
  openModal('drilldown-modal');
};

function openAnomalyModal() {
  $('anomaly-list-wrap').innerHTML = STATE.anomalies.length
    ? STATE.anomalies
        .map(
          (a) => `
      <div class="p-3.5 rounded-xl border ${a.level === 'HIGH' ? 'border-rose-200 bg-rose-50/60' : 'border-amber-200 bg-amber-50/60'} flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="font-extrabold text-slate-900">[${escapeHtml(a.center)} · ${escapeHtml(a.date)}] <span class="text-rose-700">${escapeHtml(a.type)}</span></div>
          <div class="text-slate-600 mt-0.5">${escapeHtml(a.msg)}</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="closeModal('anomaly-modal'); editDailyRow('${escapeAttr(a.id)}')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 hover:bg-slate-50">수정하기</button>
          <button type="button" onclick="closeModal('anomaly-modal'); diagnoseDayWithAi('${escapeAttr(a.id)}')" class="px-2.5 py-1 rounded-lg bg-brand-700 text-white font-bold">✨ AI 진단</button>
        </div>
      </div>
    `
        )
        .join('')
    : '<div class="py-8 text-center text-slate-400">감지된 이상치가 없습니다.</div>';
  openModal('anomaly-modal');
}

function openCenterModal() {
  $('center-list-cards').innerHTML = STATE.centers
    .map((c) => {
      const mi = calcBoxMargin(c);
      return `
      <div class="p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-xs font-extrabold text-slate-900">${escapeHtml(c.name)}
            <span class="ml-1.5 px-2 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px]">${c.activeRounds.map((r) => r + '차').join(', ')}</span>
          </div>
          <div class="text-[11px] text-slate-500 mt-0.5">계약 ${fmtNum(mi.contract)}원 · ${mi.label} (마진 ${mi.marginWon.toFixed(1)}원/BOX) · 목표지연 ${c.targetDelay}%</div>
        </div>
        <button type="button" onclick="fillCenterForm('${escapeAttr(c.name)}')" class="px-3 py-1.5 rounded-lg border border-brand-200 bg-brand-50 text-brand-700 text-xs font-bold">편집</button>
      </div>
    `;
    })
    .join('');
  openModal('center-modal');
}

window.fillCenterForm = function (name) {
  const c = getCenterCfg(name);
  $('cf-name').value = c.name;
  $('cf-price').value = c.boxUnitPrice;
  $('cf-delay').value = c.targetDelay;
  $('cf-sub-type').value = c.subcontractType;
  $('cf-sub-val').value = c.subcontractValue;
  $('cf-note').value = c.note || '';
  $('cf-r1').checked = c.activeRounds.includes(1);
  $('cf-r2').checked = c.activeRounds.includes(2);
  $('cf-r3').checked = c.activeRounds.includes(3);
  $('cf-sub-label').textContent = c.subcontractType === 'UNIT' ? '하불단가 (원/BOX) 예: 1037' : '하불율 (%) 예: 97';
};
