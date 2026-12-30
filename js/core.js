/**
 * ============================================================================
 * js/core.js — 계약·하불 마진 계산, KPI 집계 엔진, 이상치 감시, 엑셀 추출
 * ============================================================================
 */

// 센터 설정 조회 (미등록 시 기본값 반환)
function getCenterCfg(centerName) {
  return (
    STATE.centers.find((c) => c.name === centerName) || {
      name: centerName,
      activeRounds: [1, 3],
      boxUnitPrice: 1070,
      subcontractType: 'RATE',
      subcontractValue: 97,
      targetDelay: 1.0
    }
  );
}

// 센터별 컬리 계약단가 & 하불 기준(하불율 % vs 하불단가 원) 마진 계산
function calcBoxMargin(cfg) {
  const contract = Number(cfg.boxUnitPrice) || 0;
  if (cfg.subcontractType === 'UNIT') {
    const subUnit = Number(cfg.subcontractValue) || 0;
    const marginWon = contract - subUnit;
    const marginPct = contract > 0 ? (marginWon / contract) * 100 : 0;
    return { contract, subUnit, marginWon, marginPct, label: `하불단가 ${fmtNum(subUnit)}원` };
  }
  const subRate = Number(cfg.subcontractValue) || 97;
  const marginPct = 100 - subRate;
  const subUnit = contract * (subRate / 100);
  const marginWon = contract - subUnit;
  return { contract, subUnit, marginWon, marginPct, label: `하불율 ${subRate}%` };
}

// 필터 조건에 맞는 일별 실적 추출
function getFilteredDaily(center = STATE.selectedCenter, year = STATE.selectedYear, month = STATE.selectedMonth) {
  return STATE.dailyRecords.filter((r) => {
    if (center !== 'ALL' && r.center !== center) return false;
    const d = String(r.운영일자 || '');
    if (year && year !== 'ALL' && !d.startsWith(year)) return false;
    if (month && month !== 'ALL' && d.slice(5, 7) !== String(month).padStart(2, '0')) return false;
    return true;
  });
}

// 필터 조건에 맞는 임대·지입 정산 추출
function getFilteredRentals(center = STATE.selectedCenter, year = STATE.selectedYear, month = STATE.selectedMonth) {
  return STATE.rentalRecords.filter((r) => {
    if (center !== 'ALL' && r.center !== center) return false;
    const ym = String(r.귀속월 || '');
    if (year && year !== 'ALL' && !ym.startsWith(year)) return false;
    if (month && month !== 'ALL' && ym.slice(5, 7) !== String(month).padStart(2, '0')) return false;
    return true;
  });
}

// 통합 KPI 집계 엔진 (매출, 하불마진, 임대수익, 순이익, 차량, 생산성, 평균 입출차)
function aggregateMetrics(dailyRows, rentalRows) {
  let totalBox = 0;
  let totalHH = 0;
  let totalVeh = 0;
  let jiip = 0;
  let direct = 0;
  let spot = 0;

  let r1HH = 0, r1Veh = 0, r1Single = 0;
  let r2HH = 0, r2Veh = 0, r2Single = 0;
  let r3HH = 0, r3Veh = 0, r3Single = 0;

  let logisticsRev = 0;
  let logisticsMargin = 0;
  let delaySum = 0;
  let delayCnt = 0;

  const trunks = [];
  const deps = [];

  dailyRows.forEach((r) => {
    const cfg = getCenterCfg(r.center);
    const mi = calcBoxMargin(cfg);
    const box = Number(r.총BOX) || 0;
    const hh =
      Number(r.총가구수) ||
      (Number(r['1차_가구']) || 0) + (Number(r['2차_가구']) || 0) + (Number(r['3차_가구']) || 0);
    const j = Number(r.지입차) || 0;
    const dr = Number(r.직영) || 0;
    const sp = Number(r.용차) || 0;
    const veh = Number(r.총차량) || (j + dr + sp);

    totalBox += box;
    totalHH += hh;
    totalVeh += veh;
    jiip += j;
    direct += dr;
    spot += sp;

    r1HH += Number(r['1차_가구']) || 0;
    r1Veh += Number(r['1차_차량']) || 0;
    r1Single += Number(r['1차_단회']) || 0;

    r2HH += Number(r['2차_가구']) || 0;
    r2Veh += Number(r['2차_차량']) || 0;
    r2Single += Number(r['2차_단회']) || 0;

    r3HH += Number(r['3차_가구']) || 0;
    r3Veh += Number(r['3차_차량']) || 0;
    r3Single += Number(r['3차_단회']) || 0;

    logisticsRev += box * mi.contract;
    logisticsMargin += box * mi.marginWon;

    if (r['지연배송율(%)'] !== '' && r['지연배송율(%)'] !== null && r['지연배송율(%)'] !== undefined) {
      delaySum += Number(r['지연배송율(%)']) || 0;
      delayCnt++;
    }
    if (r.간선막차) trunks.push(r.간선막차);
    if (r.최종출차) deps.push(r.최종출차);
  });

  const rentalRev = (rentalRows || []).reduce((sum, x) => sum + (Number(x.최종정산금액) || 0), 0);
  const totalRev = logisticsRev + rentalRev;
  const netProfit = logisticsMargin + rentalRev;
  const roundVehSum = r1Veh + r2Veh + r3Veh;
  const singleSum = r1Single + r2Single + r3Single;

  return {
    days: dailyRows.length,
    totalBox,
    totalHH,
    totalVeh,
    jiip,
    direct,
    spot,
    r1HH, r1Veh, r1Single,
    r2HH, r2Veh, r2Single,
    r3HH, r3Veh, r3Single,
    logisticsRev,
    logisticsMargin,
    rentalRev,
    totalRev,
    netProfit,
    productivity: totalVeh > 0 ? totalBox / totalVeh : 0,
    boxPerHH: totalHH > 0 ? totalBox / totalHH : 0,
    spotRatio: totalVeh > 0 ? (spot / totalVeh) * 100 : 0,
    singleTripRatio: roundVehSum > 0 ? (singleSum / roundVehSum) * 100 : 0,
    avgDelay: delayCnt > 0 ? delaySum / delayCnt : 0,
    avgTrunk: calcAverageTime(trunks),
    avgDep: calcAverageTime(deps)
  };
}

// 데이터 오타 · 지연 급등 이상치 자동 감시
function detectAnomalies() {
  const list = [];
  STATE.dailyRecords.forEach((r) => {
    [1, 2, 3].forEach((n) => {
      const v = Number(r[`${n}차_차량`]) || 0;
      const s = Number(r[`${n}차_단회`]) || 0;
      if (v > 0 && s > v) {
        list.push({
          id: r.id,
          center: r.center,
          date: r.운영일자,
          level: 'HIGH',
          type: '단회 오타 의심',
          msg: `${n}차 단회(${s}대)가 ${n}차 배차(${v}대)보다 크게 입력됨`
        });
      }
    });

    const dl = Number(r['지연배송율(%)']) || 0;
    if (dl >= 5) {
      list.push({
        id: r.id,
        center: r.center,
        date: r.운영일자,
        level: 'HIGH',
        type: '지연배송율 급등',
        msg: `지연배송율 ${dl.toFixed(2)}% (막차 ${r.간선막차 || '-'} / 출차 ${r.최종출차 || '-'})`
      });
    }

    const totVeh = Number(r.총차량) || ((Number(r.지입차) || 0) + (Number(r.직영) || 0) + (Number(r.용차) || 0));
    if ((Number(r.총BOX) || 0) > 0 && totVeh === 0) {
      list.push({
        id: r.id,
        center: r.center,
        date: r.운영일자,
        level: 'MID',
        type: '차량수 누락',
        msg: `물동량 ${fmtNum(r.총BOX)} BOX이나 총차량이 0대`
      });
    }
  });

  STATE.anomalies = list.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const btn = $('open-anomaly-btn');
  if (btn) {
    if (STATE.anomalies.length > 0) {
      btn.classList.remove('hidden');
      $('anomaly-badge-text').textContent = `AI 이상치 ${STATE.anomalies.length}건`;
    } else {
      btn.classList.add('hidden');
    }
  }
}

// 현재 화면 기준 엑셀(.xlsx) 추출
function exportCurrentViewExcel() {
  let data = [];
  let fileName = `유진소닉_컬리KPI_${STATE.selectedCenter}_${STATE.selectedYear}`;

  if (STATE.activeTab === 'rental') {
    fileName += '_임대정산.xlsx';
    data = getFilteredRentals(STATE.selectedCenter, STATE.selectedYear, 'ALL');
  } else if (STATE.activeTab === 'overview') {
    fileName += '_전사센터비교.xlsx';
    data = STATE.centers.map((c) => {
      const m = aggregateMetrics(
        getFilteredDaily(c.name, STATE.selectedYear, 'ALL'),
        getFilteredRentals(c.name, STATE.selectedYear, 'ALL')
      );
      const mi = calcBoxMargin(c);
      return {
        센터명: c.name,
        운영회차: c.activeRounds.join(','),
        계약단가: mi.contract,
        하불기준: mi.label,
        박스당마진원: Number(mi.marginWon.toFixed(1)),
        총매출액: Math.round(m.totalRev),
        영업순이익: Math.round(m.netProfit),
        누적BOX: m.totalBox,
        생산성: Number(m.productivity.toFixed(1)),
        용차비중: `${m.spotRatio.toFixed(1)}%`,
        평균지연율: `${m.avgDelay.toFixed(2)}%`,
        평균간선막차: m.avgTrunk.formatted,
        평균최종출차: m.avgDep.formatted
      };
    });
  } else {
    const mm = STATE.activeTab === 'monthly' ? STATE.selectedMonth : 'ALL';
    fileName += `_${mm === 'ALL' ? '전체' : mm + '월'}_실적대장.xlsx`;
    data = getFilteredDaily(STATE.selectedCenter, STATE.selectedYear, mm)
      .sort((a, b) => String(a.운영일자).localeCompare(String(b.운영일자)))
      .map(({ id, ...rest }) => rest);
  }

  if (!data.length) {
    showToast('추출할 데이터가 없습니다.', 'error');
    return;
  }

  try {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'KPI_Report');
    XLSX.writeFile(wb, fileName);
    showToast(`${fileName} 파일이 다운로드되었습니다.`, 'success');
  } catch (err) {
    showToast(`엑셀 추출 오류: ${err.message}`, 'error');
  }
}
