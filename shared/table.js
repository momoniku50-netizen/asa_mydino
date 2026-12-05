function inRange(val, minId, maxId) {
  const minVal = parseFloat(document.getElementById(minId).value), maxVal = parseFloat(document.getElementById(maxId).value);
  return (isNaN(minVal) || val >= minVal) && (isNaN(maxVal) || val <= maxVal);
}

function formatImportDate(ts) {
  if (!ts) return '-';
  const d = new Date(ts);
  const yy = String(d.getFullYear()).slice(-2), mm = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0'), min = String(d.getMinutes()).padStart(2, '0');
  return `${yy}/${mm}/${dd} ${hh}:${min}`;
}

function renderTable() {
  if (!selectedSpecies) { tbody.innerHTML = '<tr><td colspan="13" class="empty-msg">表示する恐竜データがありません</td></tr>'; countDisplay.textContent = '表示中: 0 体'; return; }
  const speciesDinos = dinoList.filter(d => d.species === selectedSpecies);
  const maxStats = { hp: 0, stamina: 0, oxygen: 0, food: 0, weight: 0, meleePct: 0 };
  speciesDinos.forEach(d => { for (const k in maxStats) if (d[k] > maxStats[k]) maxStats[k] = d[k]; });

  const fGender = document.getElementById('f-gender').value;
  const growingOnly = document.getElementById('f-growing').checked;
  const targetIds = document.getElementById('f-color-id').value.split(/[,、\s]+/).map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
  const cidMin = parseInt(document.getElementById('f-cid-min').value, 10), cidMax = parseInt(document.getElementById('f-cid-max').value, 10);
  const minDateStr = document.getElementById('f-date-min').value, maxDateStr = document.getElementById('f-date-max').value;
  const minTime = minDateStr ? new Date(minDateStr).getTime() : NaN, maxTime = maxDateStr ? new Date(maxDateStr).getTime() + 59999 : NaN;

  const filtered = speciesDinos.filter(d => {
    if (fGender !== 'ALL' && d.genderCode !== fGender) return false;
    if (growingOnly) {
      const maturity = getMaturityEstimate(d);
      if (!maturity || maturity.currentAge >= 1) return false;
    }
    if (!inRange(d.level, 'f-lv-min', 'f-lv-max') || !inRange(d.hp, 'f-hp-min', 'f-hp-max')) return false;
    if (!inRange(d.stamina, 'f-st-min', 'f-st-max') || !inRange(d.oxygen, 'f-ox-min', 'f-ox-max')) return false;
    if (!inRange(d.food, 'f-fd-min', 'f-fd-max') || !inRange(d.weight, 'f-wt-min', 'f-wt-max')) return false;
    if (!inRange(d.meleePct, 'f-ml-min', 'f-ml-max')) return false;
    if (!isNaN(minTime) && (!d.importedAt || d.importedAt < minTime)) return false;
    if (!isNaN(maxTime) && (!d.importedAt || d.importedAt > maxTime)) return false;
    const dinoIds = d.colors.map(c => getArkColorInfo(c).id).filter(id => id > 0);
    if (targetIds.length > 0 && !targetIds.some(tid => dinoIds.includes(tid))) return false;
    if ((!isNaN(cidMin) || !isNaN(cidMax)) && !dinoIds.some(id => (isNaN(cidMin) || id >= cidMin) && (isNaN(cidMax) || id <= cidMax))) return false;
    return true;
  });

  filtered.sort((a, b) => typeof a[sortKey] === 'string'
    ? (sortAsc ? a[sortKey].localeCompare(b[sortKey]) : b[sortKey].localeCompare(a[sortKey]))
    : (sortAsc ? (a[sortKey] || 0) - (b[sortKey] || 0) : (b[sortKey] || 0) - (a[sortKey] || 0)));

  countDisplay.textContent = `【${selectedSpecies}】 表示中: ${filtered.length} 体 / 全 ${speciesDinos.length} 体`;
  tbody.innerHTML = filtered.length ? '' : '<tr><td colspan="13" class="empty-msg">絞り込み条件に一致する個体がいません</td></tr>';

  filtered.forEach(d => {
    const maturity = getMaturityEstimate(d);
    const maturityPercent = maturity
      ? Math.floor(maturity.currentAge * 100)
      : null;
    const maturityButtonHtml = maturity && maturity.currentAge < 1
      ? `<button class="maturity-status-button" type="button" aria-label="${escapeHtml(d.name)}の成熟度 ${maturityPercent}パーセントを表示">🐣 ${maturityPercent}%</button>`
      : '';
    const colorHtml = d.colors.map((c, idx) => {
      const arkCol = getArkColorInfo(c);
      if (arkCol.none) return `<span class="color-box color-none" title="部位${idx}: カラー無し (未使用領域)">-</span>`;
      return `<span class="color-box" style="background:${arkCol.hex}" title="部位${idx}: ID ${arkCol.id} (${arkCol.name})" data-color-id="${arkCol.id}">${arkCol.id}</span>`;
    }).join('');
    const tr = document.createElement('tr');
    const copyNameButton = d.source === 'ocr' && document.getElementById('ocr-entry-form')
      ? ''
      : `<button class="btn-copy-ini" style="padding:3px 6px; margin-right:4px;">${d.source === 'ocr' ? '📷 OCR' : '📋 ini名'}</button>`;
    tr.innerHTML = `
      <td class="text-left"><span class="dino-name">${escapeHtml(d.name)}</span>${maturityButtonHtml}</td><td class="text-center">${d.gender}</td><td>${d.level}</td>
      <td class="${d.hp === maxStats.hp && d.hp > 0 ? 'best-stat' : ''}">${d.hp.toFixed(1)}</td>
      <td class="${d.stamina === maxStats.stamina && d.stamina > 0 ? 'best-stat' : ''}">${d.stamina.toFixed(1)}</td>
      <td class="${d.oxygen === maxStats.oxygen && d.oxygen > 0 ? 'best-stat' : ''}">${d.oxygen.toFixed(1)}</td>
      <td class="${d.food === maxStats.food && d.food > 0 ? 'best-stat' : ''}">${d.food.toFixed(1)}</td>
      <td class="${d.weight === maxStats.weight && d.weight > 0 ? 'best-stat' : ''}">${d.weight.toFixed(1)}</td>
      <td class="${d.meleePct === maxStats.meleePct && d.meleePct > 0 ? 'best-stat' : ''}">${d.meleePct.toFixed(1)}%</td>
      <td class="text-center">${d.mutMale} / ${d.mutFemale}</td><td class="text-center" style="white-space:nowrap;">${colorHtml}</td>
      <td class="text-center" style="font-size:12px; color:#bbb; white-space:nowrap;">${formatImportDate(d.importedAt)}</td>
      <td class="text-center" style="white-space:nowrap;">${copyNameButton}<button class="btn-edit-row">編集</button><button class="btn-del-row">削除</button></td>`;
    const copyButton = tr.querySelector('.btn-copy-ini');
    if (copyButton) {
      copyButton.title = d.fileName || '未記録';
      copyButton.addEventListener('click', () => copyIniName(d.id));
    }
    const maturityButton = tr.querySelector('.maturity-status-button');
    if (maturityButton) {
      maturityButton.title = 'クリックして成体になる予測を表示・成熟度を更新';
      maturityButton.addEventListener('click', () => openMaturityDialog(d.id));
    }
    tr.querySelector('.btn-edit-row').addEventListener('click', () => editDino(d.id));
    tr.querySelector('.btn-del-row').addEventListener('click', () => deleteDino(d.id));
    tr.querySelectorAll('[data-color-id]').forEach(colorBox => {
      colorBox.addEventListener('click', () => pickColorId(Number(colorBox.dataset.colorId)));
    });
    tbody.appendChild(tr);
  });
}
