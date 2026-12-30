/**
 * ============================================================================
 * js/app.js — DOM 초기화, 로그인/세션 복구, 전체 UI 이벤트 바인딩
 * ============================================================================
 */

document.addEventListener('DOMContentLoaded', async () => {
  if (window.lucide) lucide.createIcons();
  $('gas-url-input').value = STATE.gasUrl;

  // --------------------------------------------------------------------------
  // 1. 로그인 · 서버 연결 · 로그아웃 이벤트
  // --------------------------------------------------------------------------
  $('retry-ping-btn').addEventListener('click', checkServerPing);
  $('toggle-url-btn').addEventListener('click', () => $('url-config-wrap').classList.toggle('hidden'));

  $('save-url-btn').addEventListener('click', () => {
    const u = $('gas-url-input').value.trim();
    if (!u) return showToast('연결 주소를 입력해 주세요.', 'error');
    STATE.gasUrl = u;
    localStorage.setItem('kurly_ops_gas_url', u);
    showToast('연결 주소가 저장되었습니다.', 'success');
    checkServerPing();
  });

  $('reset-url-btn').addEventListener('click', () => {
    STATE.gasUrl = DEFAULT_GAS_URL;
    localStorage.removeItem('kurly_ops_gas_url');
    $('gas-url-input').value = DEFAULT_GAS_URL;
    showToast('기본 서버 주소로 복원되었습니다.', 'info');
    checkServerPing();
  });

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('login-error');
    const btn = $('login-submit-btn');
    errBox.classList.add('hidden');
    btn.disabled = true;
    btn.innerHTML = '<span>로그인 및 데이터 불러오는 중...</span>';

    try {
      const res = await callGasApi({
        action: 'login',
        userId: $('login-id').value.trim(),
        password: $('login-pw').value.trim()
      });
      if (!res.success) {
        errBox.textContent = res.message || '로그인 실패';
        errBox.classList.remove('hidden');
        return;
      }

      STATE.token = res.token;
      STATE.user = res.user;
      sessionStorage.setItem('kurly_ops_token', res.token);
      sessionStorage.setItem('kurly_ops_user', JSON.stringify(res.user));

      await loadAllSheetData(true);
      resetDailyForm();
      resetRentalForm();
      loadCenterIntoSimulator();

      $('login-view').classList.add('hidden');
      $('app-view').classList.remove('hidden');
      showToast(`${res.user.name}님 환영합니다.`, 'success');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="log-in" class="w-4 h-4"></i><span>로그인</span>';
      if (window.lucide) lucide.createIcons();
    }
  });

  $('logout-btn').addEventListener('click', async () => {
    try {
      await callGasApi({ action: 'logout', token: STATE.token });
    } catch (_) {
      // 세션 만료 상태여도 정상 로그아웃 처리
    }
    clearSession();
    showToast('로그아웃되었습니다.', 'info');
  });

  // --------------------------------------------------------------------------
  // 2. 사이드바 · 글로벌 필터 · 상단 툴바 이벤트
  // --------------------------------------------------------------------------
  $('open-sidebar-btn').addEventListener('click', openMobileSidebar);
  $('close-sidebar-btn').addEventListener('click', closeMobileSidebar);
  $('mobile-backdrop').addEventListener('click', closeMobileSidebar);
  document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  $('global-center').addEventListener('change', (e) => {
    STATE.selectedCenter = e.target.value;
    if (STATE.selectedCenter !== 'ALL') {
      $('df-center').value = STATE.selectedCenter;
      $('rf-center').value = STATE.selectedCenter;
      buildDailyRoundInputs();
    }
    renderCurrentTab();
  });

  $('global-year').addEventListener('change', (e) => {
    STATE.selectedYear = e.target.value;
    renderCurrentTab();
  });

  $('sync-db-btn').addEventListener('click', () => loadAllSheetData(false));
  $('export-excel-btn').addEventListener('click', exportCurrentViewExcel);
  $('open-anomaly-btn').addEventListener('click', openAnomalyModal);
  $('open-center-modal-btn').addEventListener('click', openCenterModal);

  // --------------------------------------------------------------------------
  // 3. YoY 비교 필터 이벤트
  // --------------------------------------------------------------------------
  $('yoy-base-year').addEventListener('change', (e) => { STATE.yoyBaseYear = e.target.value; renderYoYTab(); });
  $('yoy-comp-year').addEventListener('change', (e) => { STATE.yoyCompYear = e.target.value; renderYoYTab(); });
  $('yoy-mode').addEventListener('change', (e) => { STATE.yoyMode = e.target.value; renderYoYTab(); });

  // --------------------------------------------------------------------------
  // 4. 일별 실적 입력 · 검색 · 저장 이벤트
  // --------------------------------------------------------------------------
  $('df-center').addEventListener('change', buildDailyRoundInputs);
  document.querySelectorAll('.df-veh-in').forEach((i) => i.addEventListener('input', recalcDailyAutoFields));
  $('reset-daily-form-btn').addEventListener('click', resetDailyForm);
  $('daily-search').addEventListener('input', renderDailyTab);

  $('toggle-daily-sort').addEventListener('click', () => {
    STATE.dailySortDesc = !STATE.dailySortDesc;
    $('toggle-daily-sort').textContent = `정렬: ${STATE.dailySortDesc ? '최신순' : '과거순'}`;
    renderDailyTab();
  });

  $('daily-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const center = $('df-center').value;
    const record = {
      운영일자: $('df-date').value,
      총차량: Number($('df-total-veh').value) || 0,
      지입차: Number($('df-jiip').value) || 0,
      직영: Number($('df-direct').value) || 0,
      용차: Number($('df-spot').value) || 0,
      '1차_가구': Number($('df-r1-hh')?.value) || 0,
      '1차_차량': Number($('df-r1-veh')?.value) || 0,
      '1차_단회': Number($('df-r1-single')?.value) || 0,
      '2차_가구': Number($('df-r2-hh')?.value) || 0,
      '2차_차량': Number($('df-r2-veh')?.value) || 0,
      '2차_단회': Number($('df-r2-single')?.value) || 0,
      '3차_가구': Number($('df-r3-hh')?.value) || 0,
      '3차_차량': Number($('df-r3-veh')?.value) || 0,
      '3차_단회': Number($('df-r3-single')?.value) || 0,
      총가구수: Number($('df-total-hh').value) || 0,
      총BOX: Number($('df-box').value) || 0,
      최종출차: $('df-dep').value.trim(),
      간선막차: $('df-trunk').value.trim(),
      '지연배송율(%)': Number($('df-delay').value) || 0
    };

    const btn = $('save-daily-btn');
    btn.disabled = true;
    try {
      const res = await callGasApi({ action: 'saveDaily', token: STATE.token, center, record });
      if (!res.success) throw new Error(res.message || '저장 실패');
      await loadAllSheetData(true);
      showToast(`[${center}] ${record.운영일자} 실적이 저장되었습니다.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // --------------------------------------------------------------------------
  // 5. 임대 · 지입 정산 폼 저장 이벤트
  // --------------------------------------------------------------------------
  document.querySelectorAll('.rf-calc').forEach((i) => i.addEventListener('input', recalcRentalPreview));
  $('reset-rental-form-btn').addEventListener('click', resetRentalForm);

  $('rental-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const center = $('rf-center').value;
    const record = {
      id: $('rf-id').value.trim(),
      귀속월: $('rf-ym').value,
      정산항목: $('rf-item').value.trim(),
      투입대수: Number($('rf-count').value) || 0,
      임대료단가: Number($('rf-rent').value) || 0,
      지입료단가: Number($('rf-jiip').value) || 0,
      공제오류금액: Number($('rf-adj').value) || 0,
      최종정산금액: recalcRentalPreview()
    };

    const btn = $('save-rental-btn');
    btn.disabled = true;
    try {
      const res = await callGasApi({ action: 'saveRental', token: STATE.token, center, record });
      if (!res.success) throw new Error(res.message || '정산 저장 실패');
      resetRentalForm();
      await loadAllSheetData(true);
      showToast('정산 내역이 저장되었습니다.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // --------------------------------------------------------------------------
  // 6. 센터 · 운영회차 · 하불단가 설정 폼 이벤트
  // --------------------------------------------------------------------------
  $('cf-sub-type').addEventListener('change', (e) => {
    $('cf-sub-label').textContent = e.target.value === 'UNIT' ? '하불단가 (원/BOX) 예: 1037' : '하불율 (%) 예: 97';
  });

  $('center-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rounds = [1, 2, 3].filter((n) => $(`cf-r${n}`).checked);
    if (!rounds.length) return showToast('최소 1개 이상의 운영 회차를 선택해 주세요.', 'error');

    const centerObj = {
      name: $('cf-name').value.trim(),
      activeRounds: rounds,
      boxUnitPrice: Number($('cf-price').value) || 1070,
      subcontractType: $('cf-sub-type').value,
      subcontractValue: Number($('cf-sub-val').value) || 97,
      targetDelay: Number($('cf-delay').value) || 1.0,
      active: true,
      note: $('cf-note').value.trim()
    };

    const btn = $('save-center-btn');
    btn.disabled = true;
    try {
      const res = await callGasApi({ action: 'saveCenter', token: STATE.token, center: centerObj });
      if (!res.success) throw new Error(res.message || '센터 저장 실패');
      await loadAllSheetData(true);
      openCenterModal();
      showToast(`[${centerObj.name}] 설정이 저장 및 반영되었습니다.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // --------------------------------------------------------------------------
  // 7. 시뮬레이터 & 드릴다운 & AI 어시스턴트 이벤트
  // --------------------------------------------------------------------------
  $('sim-load-center-btn').addEventListener('click', loadCenterIntoSimulator);
  document.querySelectorAll('.sim-in').forEach((i) => i.addEventListener('input', renderSimulator));

  $('sim-gemini-btn').addEventListener('click', async () => {
    const box = $('ai-box-sim');
    box.classList.remove('hidden');
    setAiLoading(box, 'Gemini AI가 시뮬레이션 조건의 손익·배차 리스크를 분석하고 있습니다...');
    const cond = {
      기준센터: STATE.selectedCenter,
      일물동량BOX: $('sim-daily-box').value,
      월운영일수: $('sim-days').value,
      계약단가: $('sim-contract').value,
      하불방식: $('sim-sub-type').value,
      하불값: $('sim-sub-val').value,
      목표생산성: $('sim-prod').value,
      고정임대수익: $('sim-rental-base').value,
      지입전환대수: $('sim-conv-count').value
    };
    try {
      const res = await askServerGemini(
        `다음 시뮬레이션 조건(${JSON.stringify(cond)})을 현재 센터 실적과 비교해 [1. 수익성·손익분기 평가 2. 배차 부하 및 지연 리스크 3. 최적의 하불단가·지입 전환 전략]을 자문해 주세요.`
      );
      box.innerHTML = renderMd(res.text);
    } catch (err) {
      box.innerHTML = `<div class="text-rose-600 font-bold text-xs">⚠️ ${escapeHtml(err.message)}</div>`;
    }
  });

  $('drilldown-ai-btn').addEventListener('click', async () => {
    if (!STATE.currentDrilldown) return;
    const box = $('drilldown-ai-box');
    box.classList.remove('hidden');
    setAiLoading(box, `[${STATE.currentDrilldown.title}] 급등락 원인을 분석 중입니다...`);
    try {
      const res = await askServerGemini(
        `드릴다운 지표 [${STATE.currentDrilldown.title}] 추이(${JSON.stringify(STATE.currentDrilldown.items)})에서 급등/급락 시점, 원인, 실행 개선안을 5줄 이내로 핵심 진단해 주세요.`
      );
      box.innerHTML = renderMd(res.text);
    } catch (err) {
      box.innerHTML = `<div class="text-rose-600 font-bold text-xs">⚠️ ${escapeHtml(err.message)}</div>`;
    }
  });

  $('open-ai-drawer-btn').addEventListener('click', () => {
    $('ai-drawer').classList.remove('translate-x-full');
    if (!$('ai-chat-messages').children.length) {
      appendChat(
        'ai',
        '안녕하세요! **유진소닉 컬리넥스트마일 AI 물류 경영 컨설턴트**입니다.\n\n현재 전 센터의 실적, 계약·하불 마진, 요일별 패턴, 간선막차·지연 상관계수를 실시간으로 분석하고 있습니다. 보고서 작성, 원인 분석, 배차 전략 등 무엇이든 물어보세요.',
        true
      );
    }
  });

  $('close-ai-drawer-btn').addEventListener('click', () => $('ai-drawer').classList.add('translate-x-full'));

  $('ai-clear-btn').addEventListener('click', () => {
    STATE.chatHistory = [];
    $('ai-chat-messages').innerHTML = '';
    appendChat('ai', '대화가 초기화되었습니다. 새로운 질문을 입력해 주세요.', true);
  });

  document.querySelectorAll('.ai-quick-btn').forEach((b) =>
    b.addEventListener('click', () => {
      const q = b.textContent.trim();
      appendChat('user', q);
      sendChatToGemini(q);
    })
  );

  $('ai-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('ai-chat-input');
    const q = inp.value.trim();
    if (!q) return;
    inp.value = '';
    appendChat('user', q);
    sendChatToGemini(q);
  });

  // 커스텀 삭제 확인 모달
  $('confirm-ok-btn').addEventListener('click', async () => {
    closeModal('confirm-modal');
    if (typeof STATE.confirmAction === 'function') {
      const fn = STATE.confirmAction;
      STATE.confirmAction = null;
      await fn();
    }
  });

  // --------------------------------------------------------------------------
  // 8. 기존 세션 토큰 자동 복구
  // --------------------------------------------------------------------------
  if (STATE.token) {
    try {
      await loadAllSheetData(true);
      resetDailyForm();
      resetRentalForm();
      loadCenterIntoSimulator();
      $('login-view').classList.add('hidden');
      $('app-view').classList.remove('hidden');
    } catch (_) {
      checkServerPing();
    }
  } else {
    checkServerPing();
  }
});
