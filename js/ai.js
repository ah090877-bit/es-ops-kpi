/**
 * ============================================================================
 * js/ai.js — 통계 스냅샷, 서버 Gemini 프록시 호출, 마크다운 렌더러, 챗봇
 * ============================================================================
 */

// 경량 안전 마크다운 → HTML 변환기 (제목, 굵게, 코드, 인용, 목록, 표 지원)
function renderMd(md) {
  const lines = escapeHtml(md).split('\n');
  let html = '';
  let inUl = false;
  let inOl = false;
  let inTbl = false;
  let tblRows = [];

  const inline = (s) =>
    s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 text-brand-700 font-mono text-[11px]">$1</code>');

  const closeList = () => {
    if (inUl) { html += '</ul>'; inUl = false; }
    if (inOl) { html += '</ol>'; inOl = false; }
  };

  const flushTbl = () => {
    if (!inTbl) return;
    const clean = tblRows.filter((r) => !/^\|?[\s\-:|]+\|?$/.test(r.trim()));
    if (clean.length) {
      html += '<div class="overflow-x-auto"><table>';
      clean.forEach((r, idx) => {
        const cells = r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const tag = idx === 0 ? 'th' : 'td';
        html += `<tr>${cells.map((c) => `<${tag}>${inline(c)}</${tag}>`).join('')}</tr>`;
      });
      html += '</table></div>';
    }
    tblRows = [];
    inTbl = false;
  };

  lines.forEach((raw) => {
    const l = raw.trim();
    if (l.startsWith('|') && l.endsWith('|')) {
      closeList();
      inTbl = true;
      tblRows.push(l);
      return;
    }
    if (inTbl) flushTbl();
    if (!l) {
      closeList();
      return;
    }
    if (/^#{1,3}\s+/.test(l)) {
      closeList();
      html += `<h3>${inline(l.replace(/^#{1,3}\s+/, ''))}</h3>`;
      return;
    }
    if (/^####\s+/.test(l)) {
      closeList();
      html += `<h4>${inline(l.replace(/^####\s+/, ''))}</h4>`;
      return;
    }
    if (/^&gt;\s?/.test(l)) {
      closeList();
      html += `<blockquote>${inline(l.replace(/^&gt;\s?/, ''))}</blockquote>`;
      return;
    }
    if (/^[-*•]\s+/.test(l)) {
      if (inOl) { html += '</ol>'; inOl = false; }
      if (!inUl) { html += '<ul>'; inUl = true; }
      html += `<li>${inline(l.replace(/^[-*•]\s+/, ''))}</li>`;
      return;
    }
    if (/^\d+\.\s+/.test(l)) {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (!inOl) { html += '<ol>'; inOl = true; }
      html += `<li>${inline(l.replace(/^\d+\.\s+/, ''))}</li>`;
      return;
    }
    closeList();
    html += `<p>${inline(l)}</p>`;
  });

  flushTbl();
  closeList();
  return html;
}

// 피어슨 상관계수 (간선막차↔지연율, 용차비중↔지연율 인과 진단용)
function calcPearson(xs, ys) {
  if (xs.length < 3 || xs.length !== ys.length) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xs[i] - mx;
    const vy = ys[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  return dx && dy ? Number((num / Math.sqrt(dx * dy)).toFixed(3)) : 0;
}

// 실시간 대시보드 데이터 + 통계 교차 진단 스냅샷 구성
function buildAiSnapshot() {
  const curD = getFilteredDaily(STATE.selectedCenter, STATE.selectedYear, STATE.selectedMonth);
  const curR = getFilteredRentals(STATE.selectedCenter, STATE.selectedYear, STATE.selectedMonth);
  const m = aggregateMetrics(curD, curR);

  // 전년 동기간 YoY 스냅샷
  let yoySnap = null;
  if (STATE.selectedYear && STATE.selectedYear !== 'ALL') {
    const prevYr = String(Number(STATE.selectedYear) - 1);
    const pD = getFilteredDaily(STATE.selectedCenter, prevYr, STATE.selectedMonth);
    if (pD.length) {
      const pM = aggregateMetrics(pD, getFilteredRentals(STATE.selectedCenter, prevYr, STATE.selectedMonth));
      yoySnap = {
        비교연도: prevYr,
        전년총매출원: Math.round(pM.totalRev),
        전년순이익원: Math.round(pM.netProfit),
        전년물동량BOX: pM.totalBox,
        전년평균지연율: `${pM.avgDelay.toFixed(2)}%`,
        전년평균막차출차: `${pM.avgTrunk.formatted}/${pM.avgDep.formatted}`
      };
    }
  }

  // 요일별 패턴 & 상관계수 계산
  const dows = ['일', '월', '화', '수', '목', '금', '토'].map((d) => ({ 요일: d, box: 0, delay: 0, cnt: 0 }));
  const tMins = [], dVals = [], sVals = [], dVals2 = [];

  curD.forEach((r) => {
    const dt = new Date(`${r.운영일자}T00:00:00`);
    if (!isNaN(dt.getTime())) {
      const b = dows[dt.getDay()];
      b.box += Number(r.총BOX) || 0;
      b.delay += Number(r['지연배송율(%)']) || 0;
      b.cnt++;
    }
    const tm = parseTimeMin(r.간선막차);
    const dl = Number(r['지연배송율(%)']);
    if (tm !== null && !isNaN(dl)) {
      tMins.push(tm);
      dVals.push(dl);
    }
    const tv = Number(r.총차량) || (Number(r.지입차) || 0) + (Number(r.직영) || 0) + (Number(r.용차) || 0);
    if (tv > 0 && !isNaN(dl)) {
      sVals.push(((Number(r.용차) || 0) / tv) * 100);
      dVals2.push(dl);
    }
  });

  const worst5 = [...curD]
    .sort((a, b) => (Number(b['지연배송율(%)']) || 0) - (Number(a['지연배송율(%)']) || 0))
    .slice(0, 5)
    .map((r) => ({
      센터: r.center,
      일자: r.운영일자,
      BOX: r.총BOX,
      용차: r.용차,
      막차: r.간선막차,
      출차: r.최종출차,
      지연율: `${Number(r['지연배송율(%)']).toFixed(2)}%`
    }));

  const centerSummary = STATE.centers.map((c) => {
    const cm = aggregateMetrics(
      getFilteredDaily(c.name, STATE.selectedYear, 'ALL'),
      getFilteredRentals(c.name, STATE.selectedYear, 'ALL')
    );
    const mi = calcBoxMargin(c);
    return {
      센터: c.name,
      계약단가: mi.contract,
      하불기준: mi.label,
      박스마진원: Number(mi.marginWon.toFixed(1)),
      총매출원: Math.round(cm.totalRev),
      순이익원: Math.round(cm.netProfit),
      누적BOX: cm.totalBox,
      생산성: Number(cm.productivity.toFixed(1)),
      용차비중: `${cm.spotRatio.toFixed(1)}%`,
      평균지연율: `${cm.avgDelay.toFixed(2)}%`,
      평균막차출차: `${cm.avgTrunk.formatted}/${cm.avgDep.formatted}`
    };
  });

  return {
    조회필터: { 센터: STATE.selectedCenter, 연도: STATE.selectedYear, 월: STATE.selectedMonth },
    핵심KPI: {
      운영일수: m.days,
      총매출원: Math.round(m.totalRev),
      영업순이익원: Math.round(m.netProfit),
      물류하불마진원: Math.round(m.logisticsMargin),
      임대지입수익원: Math.round(m.rentalRev),
      누적BOX: m.totalBox,
      생산성: Number(m.productivity.toFixed(1)),
      용차비중: `${m.spotRatio.toFixed(1)}%`,
      단회운행율: `${m.singleTripRatio.toFixed(1)}%`,
      평균지연율: `${m.avgDelay.toFixed(2)}%`,
      평균막차: m.avgTrunk.formatted,
      평균출차: m.avgDep.formatted
    },
    전년동기간YoY: yoySnap,
    통계진단: {
      간선막차_지연율_상관계수: calcPearson(tMins, dVals),
      용차비중_지연율_상관계수: calcPearson(sVals, dVals2),
      요일별요약: dows
        .filter((x) => x.cnt > 0)
        .map((x) => ({ 요일: x.요일, 평균BOX: Math.round(x.box / x.cnt), 평균지연율: Number((x.delay / x.cnt).toFixed(2)) })),
      지연상위5일: worst5,
      이상치목록: STATE.anomalies.slice(0, 6)
    },
    전센터비교: centerSummary
  };
}

// Apps Script 서버 프록시를 통해 Gemini API 안전 호출
async function askServerGemini(prompt, history = []) {
  const model = $('ai-model-select')?.value || 'gemini-helium';
  const systemInstruction = [
    '당신은 유진소닉 컬리넥스트마일 물류 운영 총괄 수석 전략 컨설턴트 AI(Gemini)입니다.',
    '단순 숫자 나열을 절대 금지하고 [현상 핵심 → 통계·현장 원인(Why) → 수익/품질 영향(So What) → 즉시 실행할 구체적 액션(Action Plan)] 구조로 깊이 있게 분석하세요.',
    '제공된 JSON 데이터의 실제 수치만 정확히 인용하고, 금액은 원/만원 단위로 명확히 표기하세요. 마크다운(###, **, 목록, 표)을 활용해 임원에게 바로 보고할 수 있게 작성하세요.',
    '[실시간 대시보드 데이터 스냅샷]',
    JSON.stringify(buildAiSnapshot())
  ].join('\n');

  const res = await callGasApi({
    action: 'askGemini',
    token: STATE.token,
    model,
    prompt,
    history,
    systemInstruction
  });

  if (!res.success) throw new Error(res.message || 'Gemini 호출 오류');
  return res;
}

function setAiLoading(el, msg) {
  el.innerHTML = `<div class="flex items-center gap-2.5 py-2 text-brand-700 font-bold text-xs"><span class="flex gap-1"><span class="ai-dot"></span><span class="ai-dot"></span><span class="ai-dot"></span></span><span>${escapeHtml(msg)}</span></div>`;
}

// 각 탭 전용 원클릭 Gemini AI 리포트 작성기
window.runTabAiReport = async function (tab) {
  const cfg = {
    overview: {
      id: 'ai-box-overview',
      prompt: '전사 멀티센터 통합 관점에서 센터별 계약·하불 마진 구조, 생산성, 용차 비중, 지연 리스크를 비교해 경영진 전략 보고서를 작성해 주세요.'
    },
    monthly: {
      id: 'ai-box-monthly',
      prompt: (() => {
        const t = $('monthly-ai-tone').value;
        if (t === 'kakao') return '임원 단톡방에 바로 올릴 수 있게 핵심 실적·지연 원인·액션을 딱 5~7줄로 임팩트 있게 요약해 주세요.';
        if (t === 'field') return '현장 소장 및 배차 관리자용으로 요일별 피크, 간선막차 지연, 용차·단회 개선 실행안을 구체적으로 작성해 주세요.';
        return '임원 보고용 월간 KPI 심층 운영 브리핑(수익성, 품질·지연 상관계수, 핵심 리스크 및 의사결정 제언)을 작성해 주세요.';
      })()
    },
    yoy: {
      id: 'ai-box-yoy',
      prompt: `${STATE.yoyBaseYear}년과 ${STATE.yoyCompYear}년의 전년 대비(YoY) 성과 격차, 계절성, 수익성 및 출차 시간 변화 원인과 차기 대응 전략을 진단해 주세요.`
    },
    weekly: {
      id: 'ai-box-weekly',
      prompt: '현재 조회 기간의 주차별 물동량·용차·지연 추이를 바탕으로 바로 공유 가능한 [주간 운영 회의록] 초안을 작성해 주세요.'
    },
    rental: {
      id: 'ai-box-rental',
      prompt: '임대·지입 수익이 전체 순이익에서 차지하는 비중과 공제/오류금 리스크, 스팟 용차의 지입 전환 전략을 분석해 주세요.'
    }
  }[tab];

  if (!cfg) return;
  const box = $(cfg.id);
  setAiLoading(box, '서버 Gemini가 실제 구글 시트 데이터를 심층 분석하고 있습니다...');

  try {
    const res = await askServerGemini(cfg.prompt);
    box.innerHTML = `<div class="text-[10px] font-bold text-emerald-700 mb-2">✨ 응답 모델: ${escapeHtml(res.model)}${res.fallbackUsed ? ' (자동 우회)' : ''}</div>${renderMd(res.text)}`;
    showToast('Gemini AI 리포트 작성 완료!', 'success');
  } catch (err) {
    box.innerHTML = `<div class="text-rose-600 font-bold text-xs">⚠️ ${escapeHtml(err.message)}</div>`;
  }
};

// 일별 대장 특정 날짜 1건 정밀 진단
window.diagnoseDayWithAi = async function (recordId) {
  const r = STATE.dailyRecords.find((x) => x.id === recordId);
  if (!r) return;

  $('ai-drawer').classList.remove('translate-x-full');
  appendChat('user', `📌 [${r.center} ${r.운영일자}] 특정일 정밀 진단해줘`);

  const sameM = getFilteredDaily(r.center, String(r.운영일자).slice(0, 4), String(r.운영일자).slice(5, 7));
  const avg = aggregateMetrics(sameM, []);
  const prompt = `특정 운영일(${r.center}, ${r.운영일자})의 실적(${JSON.stringify(r)})을 동월 평균(일평균 BOX ${Math.round(avg.totalBox / (avg.days || 1))}, 평균 지연율 ${avg.avgDelay.toFixed(2)}%, 평균 막차 ${avg.avgTrunk.formatted}, 평균 출차 ${avg.avgDep.formatted})과 비교해 오타 여부, 지연 원인, 현장 피드백 포인트를 명쾌하게 진단해 주세요.`;
  await sendChatToGemini(prompt);
};

// AI 어시스턴트 채팅 UI 및 멀티턴 대화 전송
function appendChat(role, text, isMd = false) {
  const box = $('ai-chat-messages');
  const wrap = document.createElement('div');
  wrap.className = `flex ${role === 'user' ? 'justify-end' : 'justify-start'}`;

  const bubble = document.createElement('div');
  bubble.className =
    role === 'user'
      ? 'max-w-[90%] px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-brand-700 text-white font-medium whitespace-pre-line'
      : 'max-w-[92%] px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white border border-slate-200 text-slate-800 ai-md';

  if (isMd && role !== 'user') {
    bubble.innerHTML = renderMd(text);
    const footer = document.createElement('div');
    footer.className = 'mt-2 pt-1.5 border-t border-slate-100 flex justify-end';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'text-[10px] font-bold text-slate-400 hover:text-brand-700';
    btn.textContent = '답변 복사';
    btn.onclick = () => copyTextSafe(text);
    footer.appendChild(btn);
    bubble.appendChild(footer);
  } else {
    bubble.textContent = text;
  }

  wrap.appendChild(bubble);
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
}

async function sendChatToGemini(prompt) {
  const box = $('ai-chat-messages');
  const loader = document.createElement('div');
  loader.className = 'flex justify-start';
  loader.innerHTML =
    '<div class="px-3.5 py-2.5 rounded-2xl bg-white border border-brand-200 text-brand-700 text-xs font-bold flex items-center gap-2"><span class="flex gap-1"><span class="ai-dot"></span><span class="ai-dot"></span><span class="ai-dot"></span></span><span>Gemini가 운영 데이터를 추론 중입니다...</span></div>';
  box.appendChild(loader);
  box.scrollTop = box.scrollHeight;

  try {
    const res = await askServerGemini(prompt, STATE.chatHistory.slice(-6));
    loader.remove();
    appendChat('ai', res.text, true);
    STATE.chatHistory.push({ role: 'user', text: prompt }, { role: 'model', text: res.text });
  } catch (err) {
    loader.remove();
    appendChat('ai', `⚠️ 오류: ${err.message}`);
  }
}
