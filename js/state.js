/**
 * ============================================================================
 * js/state.js — 전역 상태(STATE), 포맷터, 시간평균, 한국식 주차, API 통신
 * ============================================================================
 */

// 배포된 Google Apps Script 웹 앱 기본 주소
const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbwZmSGdm-UWepzNlpVYhZU9rYcgSpbuWos9c4iT3RDQEJQbLvkPtBDSCI3nx9LdBQRD/exec';

// 전역 앱 상태 객체
const STATE = {
  gasUrl: localStorage.getItem('kurly_v2_gas_url') || DEFAULT_GAS_URL,
  token: sessionStorage.getItem('kurly_v2_token') || '',
  user: JSON.parse(sessionStorage.getItem('kurly_v2_user') || 'null'),
  activeTab: 'monthly',
  selectedCenter: 'ALL',
  selectedYear: '',
  selectedMonth: '',
  weeklyMonth: 'ALL',
  yoyBaseYear: '',
  yoyCompYear: '',
  yoyMode: 'MATCHED',
  dailySortDesc: true,
  centers: [],
  dailyRecords: [],
  rentalRecords: [],
  anomalies: [],
  charts: {},
  chatHistory: [],
  currentDrilldown: null,
  confirmAction: null
};

// DOM 셀렉터 헬퍼
const $ = (id) => document.getElementById(id);

// ============================================================================
// 1. 알림 · 이스케이프 · 포맷터 유틸리티
// ============================================================================

function showToast(msg, type = 'info') {
  const el = $('toast');
  if (!el) return;
  const styleMap = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    info: 'bg-slate-900 text-white'
  };
  el.className = `fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl text-xs font-bold shadow-lg ${styleMap[type] || styleMap.info}`;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 3200);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 인라인 onclick 속성용 안전 이스케이프
function escapeAttr(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function fmtNum(v) {
  return Math.round(Number(v) || 0).toLocaleString('ko-KR');
}

function fmtWonFull(v) {
  return `${Math.round(Number(v) || 0).toLocaleString('ko-KR')}원`;
}

function fmtPct(v, digits = 1) {
  return `${(Number(v) || 0).toFixed(digits)}%`;
}

// 한국식 요약 금액 (소수점 억 미사용: 3,148만원 / 1억 2,340만원)
function fmtWonShort(v) {
  const n = Math.round(Number(v) || 0);
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 100000000) {
    const eok = Math.floor(abs / 100000000);
    const man = Math.round((abs % 100000000) / 10000);
    return man > 0 ? `${sign}${eok}억 ${man.toLocaleString('ko-KR')}만원` : `${sign}${eok}억원`;
  }
  if (abs >= 10000) {
    return `${sign}${Math.round(abs / 10000).toLocaleString('ko-KR')}만원`;
  }
  return `${sign}${abs.toLocaleString('ko-KR')}원`;
}

// ============================================================================
// 2. 새벽 입출차 평균 시각 & 한국식 월별 주차 계산
// ============================================================================

function parseTimeMin(str) {
  const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h > 23 || min > 59) return null;
  // 자정 이전(예: 23:40) 입차는 다음날 새벽 시간과 자연스럽게 평균되도록 음수 분 변환
  if (h >= 18) h -= 24;
  return h * 60 + min;
}

function calcAverageTime(list) {
  const vals = list.map(parseTimeMin).filter((v) => v !== null);
  if (!vals.length) return { minutes: null, formatted: '-' };
  const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  let adj = avg;
  if (adj < 0) adj += 1440;
  const h = Math.floor(adj / 60) % 24;
  const m = adj % 60;
  return { minutes: avg, formatted: `${h}:${String(m).padStart(2, '0')}` };
}

// 매월 1일~첫 일요일을 1주차로 집계 (월~일 기준)
function getKoreanMonthWeek(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return { key: 'unknown', label: dateStr, ym: '' };
  const y = d.getFullYear();
  const mo = d.getMonth();
  const day = d.getDate();

  const firstDay = new Date(y, mo, 1);
  const firstDowMon0 = (firstDay.getDay() + 6) % 7; // 월=0 .. 일=6
  const weekNum = Math.ceil((day + firstDowMon0) / 7);

  const startDay = Math.max(1, (weekNum - 1) * 7 - firstDowMon0 + 1);
  const lastDateOfMonth = new Date(y, mo + 1, 0).getDate();
  const endDay = Math.min(lastDateOfMonth, weekNum * 7 - firstDowMon0);

  const mm = String(mo + 1).padStart(2, '0');
  const key = `${y}-${mm}-W${weekNum}`;
  const range = `${mm}.${String(startDay).padStart(2, '0')}~${mm}.${String(endDay).padStart(2, '0')}`;
  return { key, ym: `${y}-${mm}`, label: `${y}년 ${mo + 1}월 ${weekNum}주차 (${range})` };
}

// ============================================================================
// 3. 클립보드 · 모달 · 차트 인스턴스 헬퍼
// ============================================================================

function copyTextSafe(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('클립보드에 복사되었습니다.', 'success');
  } catch (_) {
    showToast('복사에 실패했습니다.', 'error');
  }
  document.body.removeChild(ta);
}

window.copyTextById = function (id) {
  const el = $(id);
  if (el) copyTextSafe(el.innerText || el.textContent || '');
};

function openModal(id) {
  const m = $(id);
  if (!m) return;
  m.classList.remove('hidden');
  m.classList.add('flex');
  if (window.lucide) lucide.createIcons();
}

window.closeModal = function (id) {
  const m = $(id);
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('flex');
};

function askConfirm(message, onConfirm) {
  $('confirm-message').textContent = message;
  STATE.confirmAction = onConfirm;
  openModal('confirm-modal');
}

function destroyChart(key) {
  if (STATE.charts[key]) {
    STATE.charts[key].destroy();
    delete STATE.charts[key];
  }
}

// ============================================================================
// 4. 비공개 Google Apps Script 통신 & 전체 DB 동기화
// ============================================================================

async function callGasApi(payload) {
  const url = (STATE.gasUrl || '').trim();
  if (!url) throw new Error('Apps Script 웹 앱 URL이 설정되지 않았습니다.');

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow'
  });

  const txt = await res.text();
  let data;
  try {
    data = JSON.parse(txt);
  } catch (_) {
    throw new Error('서버 응답이 올바르지 않습니다. Apps Script 배포 설정을 확인해 주세요.');
  }

  if (data.code === 'UNAUTHORIZED') {
    clearSession();
    throw new Error(data.message || '세션이 만료되었습니다. 다시 로그인해 주세요.');
  }
  return data;
}

function clearSession() {
  STATE.token = '';
  STATE.user = null;
  sessionStorage.removeItem('kurly_v2_token');
  sessionStorage.removeItem('kurly_v2_user');
  $('app-view').classList.add('hidden');
  $('login-view').classList.remove('hidden');
}

async function checkServerPing() {
  const dot = $('ping-dot');
  const txt = $('ping-text');
  dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 animate-pulse';
  txt.textContent = '비공개 DB 서버 연결 확인 중...';

  try {
    const r = await callGasApi({ action: 'ping' });
    if (r.success) {
      dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0';
      txt.textContent = '유진소닉_컬리_DB 서버 연결 정상';
    } else {
      throw new Error(r.message || '응답 오류');
    }
  } catch (err) {
    dot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0';
    txt.textContent = `연결 실패: ${err.message}`;
  }
}

async function loadAllSheetData(silent = false) {
  const syncBtn = $('sync-db-btn');
  if (syncBtn) syncBtn.disabled = true;

  try {
    const res = await callGasApi({ action: 'getAllData', token: STATE.token });
    if (!res.success) throw new Error(res.message || '데이터 동기화 실패');

    STATE.centers = (res.centers || []).map((c) => ({
      name: c.name,
      activeRounds: Array.isArray(c.activeRounds) && c.activeRounds.length ? c.activeRounds : [1, 3],
      boxUnitPrice: Number(c.boxUnitPrice) || 1070,
      subcontractType: c.subcontractType === 'UNIT' ? 'UNIT' : 'RATE',
      subcontractValue: Number(c.subcontractValue) || (c.subcontractType === 'UNIT' ? 1037 : 97),
      targetDelay: Number(c.targetDelay) || 1.0,
      active: c.active !== false,
      note: c.note || ''
    }));

    STATE.dailyRecords = (res.dailyRecords || []).map((r, idx) => ({
      ...r,
      id: r.id || `${r.center}_${r.운영일자}_${idx}`
    }));

    STATE.rentalRecords = (res.rentalRecords || []).map((r, idx) => ({
      ...r,
      id: r.id || r.고유ID || `RENT-${idx}`
    }));

    if (res.user) STATE.user = res.user;

    detectAnomalies();
    initGlobalSelectors();
    renderAllViews();

    if (!silent) {
      showToast(`최신 DB 동기화 완료 (실적 ${fmtNum(STATE.dailyRecords.length)}건)`, 'success');
    }
  } catch (err) {
    showToast(err.message, 'error');
    throw err;
  } finally {
    if (syncBtn) syncBtn.disabled = false;
  }
}
