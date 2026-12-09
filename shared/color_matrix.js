let viewMode = 'TABLE';

function toggleViewMode(mode) {
  viewMode = mode;
  document.getElementById('dino-table').style.display = mode === 'TABLE' ? 'table' : 'none';
  document.getElementById('color-matrix-wrap').style.display = mode === 'MATRIX' ? 'block' : 'none';
  document.getElementById('btn-mode-table').classList.toggle('active', mode === 'TABLE');
  document.getElementById('btn-mode-matrix').classList.toggle('active', mode === 'MATRIX');
  if (mode === 'MATRIX') renderColorMatrix();
  else renderTable();
}

function renderColorMatrix() {
  const wrap = document.getElementById('color-matrix-wrap');
  if (!selectedSpecies) { wrap.innerHTML = '<div class="empty-msg">表示する恐竜データがありません</div>'; return; }
  const speciesDinos = dinoList.filter(d => d.species === selectedSpecies);
  const ownedMap = {};
  const activeRegions = [false, false, false, false, false, false];

  speciesDinos.forEach(d => {
    d.colors.forEach((c, idx) => {
      const arkCol = getArkColorInfo(c);
      if (arkCol.id > 0) {
        activeRegions[idx] = true;
        if (!ownedMap[arkCol.id]) ownedMap[arkCol.id] = new Set();
        ownedMap[arkCol.id].add(idx);
      }
    });
  });

  const allColors = getAllArkColors();
  const maxCols = Number(wrap.dataset.maxColumns || 4);
  const colsCount = Math.max(1, Math.min(maxCols, Math.floor((wrap.clientWidth || window.innerWidth - 40) / 350)));
  const perCol = Math.ceil(allColors.length / colsCount);

  const buildSubTable = (list) => {
    let h = `<table class="matrix-table"><thead><tr><th style="width:32px;">No</th><th>カラー名</th>`;
    for (let r = 0; r <= 5; r++) {
      h += activeRegions[r] ? `<th style="width:24px;">R${r}</th>` : `<th class="matrix-unused-th" style="width:24px;" title="R${r}はこの恐竜では未使用">×</th>`;
    }
    h += `</tr></thead><tbody>`;
    list.forEach(c => {
      const regions = ownedMap[c.id];
      h += `<tr style="${regions ? '' : 'opacity:0.55;'}"><td class="text-center" style="color:#aaa;">${c.id}</td>`;
      h += `<td class="matrix-name" style="background:${c.hex};" onclick="pickColorIdAndSwitch(${c.id})">${c.name}</td>`;
      for (let r = 0; r <= 5; r++) {
        if (!activeRegions[r]) {
          h += `<td class="text-center matrix-unused" title="未使用部位">-</td>`;
        } else if (regions && regions.has(r)) {
          h += `<td class="text-center matrix-hit" onclick="pickColorIdAndSwitch(${c.id})" title="ID ${c.id} (R${r}) を検索">●</td>`;
        } else {
          h += `<td class="text-center" style="color:#444;">・</td>`;
        }
      }
      h += `</tr>`;
    });
    return h + `</tbody></table>`;
  };

  let gridHtml = `<div class="matrix-grid" style="grid-template-columns:repeat(${colsCount}, 1fr);">`;
  for (let i = 0; i < colsCount; i++) {
    const chunk = allColors.slice(i * perCol, (i + 1) * perCol);
    if (chunk.length) gridHtml += buildSubTable(chunk);
  }
  gridHtml += `</div>`;

  const ownedCount = Object.keys(ownedMap).length;
  countDisplay.textContent = `【${selectedSpecies}】 全 ${speciesDinos.length} 体中 / 所持カラー: ${ownedCount} 色 (全 ${allColors.length} 色)`;
  wrap.innerHTML = gridHtml;
}

window.addEventListener('resize', () => { if (viewMode === 'MATRIX') renderColorMatrix(); });
window.pickColorIdAndSwitch = id => { toggleViewMode('TABLE'); pickColorId(id); };
