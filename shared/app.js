const STORAGE_KEY = 'asa_dino_manager_data_v1';
const DELETED_DINO_IDS_STORAGE_KEY = 'asa_dino_manager_deleted_dino_ids_v1';
const BACKUP_FORMAT = 'asa-mydino-manager';
const BACKUP_VERSION = 1;
let dinoList = [], selectedSpecies = null, sortKey = 'importedAt', sortAsc = false;
let deletedDinoIds = new Set();
const dropZone = document.getElementById('drop-zone'), fileInput = document.getElementById('file-input');
const speciesTabsEl = document.getElementById('species-tabs'), tbody = document.querySelector('#dino-table tbody');
const speciesSearchInput = document.getElementById('species-search');
const speciesExpandButton = document.getElementById('species-expand-btn');
const countDisplay = document.getElementById('count-display');
const toggleFilterBtn = document.getElementById('toggle-filter-btn'), filterBody = document.getElementById('filter-body');
let speciesExpanded = false;
let lastSpeciesVisibleLimit;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function refreshCurrentView() {
  if (typeof viewMode !== 'undefined' && viewMode === 'MATRIX') renderColorMatrix();
  else renderTable();
}

function loadFromStorage() {
  try { const saved = localStorage.getItem(STORAGE_KEY); if (saved) dinoList = JSON.parse(saved); } catch (e) {}
  ensureSelectedSpecies(); renderSpeciesTabs(); refreshCurrentView();
}
function saveToStorage(records = dinoList) { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); }

function loadDeletedDinoIds() {
  try {
    const saved = localStorage.getItem(DELETED_DINO_IDS_STORAGE_KEY);
    if (!saved) return;
    const ids = JSON.parse(saved);
    if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string')) {
      console.error('保存された削除済み恐竜IDの形式が不正です。');
      return;
    }
    deletedDinoIds = new Set(ids);
  } catch (error) {
    console.error('削除済み恐竜IDを読み込めませんでした。', error);
  }
}

function rememberDeletedDinoIds(records) {
  if (!records.length) return true;
  const updatedIds = new Set(deletedDinoIds);
  records.forEach(dino => updatedIds.add(dino.id));
  try {
    localStorage.setItem(DELETED_DINO_IDS_STORAGE_KEY, JSON.stringify([...updatedIds]));
  } catch (error) {
    alert(`削除済み恐竜の記録を保存できませんでした: ${error.message}`);
    return false;
  }
  deletedDinoIds = updatedIds;
  return true;
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateBackupRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
    typeof record.id !== 'string' || !record.id ||
    typeof record.name !== 'string' || typeof record.species !== 'string' ||
    (record.genderCode !== 'F' && record.genderCode !== 'M') ||
    typeof record.gender !== 'string' ||
    !['level', 'hp', 'stamina', 'oxygen', 'food', 'weight', 'meleePct',
      'mutMale', 'mutFemale', 'mutTotal', 'importedAt'].every(key => isFiniteNumber(record[key])) ||
    !Array.isArray(record.colors) || record.colors.length > 6) {
    return false;
  }
  if (record.fileName !== undefined && typeof record.fileName !== 'string') return false;
  if (record.source !== undefined && typeof record.source !== 'string') return false;
  if (record.entityId !== undefined && record.entityId !== null && typeof record.entityId !== 'string') return false;
  if (record.babyAge !== undefined &&
    (!isFiniteNumber(record.babyAge) || record.babyAge < 0 || record.babyAge > 1)) return false;
  if (record.babyAgeAsOf !== undefined &&
    (!isFiniteNumber(record.babyAgeAsOf) || record.babyAge === undefined)) return false;
  return record.colors.every(color => color && typeof color === 'object' &&
    !Array.isArray(color) &&
    ['r', 'g', 'b', 'rawR', 'rawG', 'rawB', 'rawA'].every(key => isFiniteNumber(color[key])) &&
    (color.id === undefined || (Number.isInteger(color.id) && color.id >= 0 && color.id <= 254)));
}

function exportDinoBackup() {
  const exportDate = new Date();
  const exportedAt = exportDate.toISOString();
  const timestamp = new Date(exportDate.getTime() + 9 * 60 * 60 * 1000)
    .toISOString().slice(0, 16).replace(/[T:]/g, '-');
  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    dinos: dinoList.map(dino => ({
      ...dino,
      entityId: typeof dino.entityId === 'string' ? dino.entityId : null
    }))
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `asa-mydino-backup-${timestamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function importDinoBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let backup;
    try {
      backup = JSON.parse(reader.result);
    } catch (error) {
      alert(`JSONを読み込めませんでした: ${error.message}`);
      return;
    }
    if (!backup || backup.format !== BACKUP_FORMAT || backup.version !== BACKUP_VERSION ||
      !Array.isArray(backup.dinos) || !backup.dinos.every(validateBackupRecord)) {
      alert('このバックアップ形式に対応していないか、データが不正です。');
      return;
    }

    const mergedDinos = dinoList.slice();
    let addedCount = 0;
    let updatedCount = 0;
    backup.dinos.forEach(record => {
      const cleanRecord = {
        id: record.id,
        fileName: record.fileName || '',
        source: record.source || '',
        importedAt: record.importedAt,
        name: record.name,
        species: record.species,
        entityId: typeof record.entityId === 'string' ? record.entityId : null,
        genderCode: record.genderCode,
        gender: record.gender,
        level: record.level,
        hp: record.hp,
        stamina: record.stamina,
        oxygen: record.oxygen,
        food: record.food,
        weight: record.weight,
        meleePct: record.meleePct,
        mutMale: record.mutMale,
        mutFemale: record.mutFemale,
        mutTotal: record.mutTotal,
        ...(record.babyAge === undefined
          ? {}
          : {
            babyAge: record.babyAge,
            babyAgeAsOf: record.babyAgeAsOf ?? record.importedAt
          }),
        colors: record.colors.map(color => ({
          ...(color.id === undefined ? {} : { id: color.id }),
          r: color.r,
          g: color.g,
          b: color.b,
          rawR: color.rawR,
          rawG: color.rawG,
          rawB: color.rawB,
          rawA: color.rawA
        }))
      };
      const existingIndex = mergedDinos.findIndex(dino => dino.id === cleanRecord.id);
      if (existingIndex < 0) {
        mergedDinos.push(cleanRecord);
        addedCount++;
      } else {
        mergedDinos[existingIndex] = cleanRecord;
        updatedCount++;
      }
    });

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mergedDinos));
    } catch (error) {
      alert(`データを保存できませんでした: ${error.message}`);
      return;
    }
    dinoList = mergedDinos;
    ensureSelectedSpecies();
    renderSpeciesTabs();
    refreshCurrentView();
    alert(`データを読み込みました。\n新規追加: ${addedCount}体\n更新: ${updatedCount}体`);
  };
  reader.onerror = () => {
    alert('バックアップファイルを読み込めませんでした。');
  };
  reader.readAsText(file);
}
function ensureSelectedSpecies() {
  const speciesSet = new Set(dinoList.map(d => d.species));
  if (!speciesSet.size) selectedSpecies = null;
  else if (!selectedSpecies || !speciesSet.has(selectedSpecies)) selectedSpecies = speciesSet.values().next().value;
}

function handleFiles(fileList, options = {}) {
  const { skipDeleted = false, onComplete } = options;
  const files = Array.from(fileList).filter(f => f.name.toLowerCase().endsWith('.ini'));
  if (!files.length) return;
  let loadedCount = 0, lastAdded = null;
  let importedCount = 0, skippedCount = 0, invalidCount = 0, readErrorCount = 0;
  const completeFile = () => {
    if (++loadedCount !== files.length) return;
    if (lastAdded && !selectedSpecies) selectedSpecies = lastAdded;
    saveToStorage(); ensureSelectedSpecies(); renderSpeciesTabs(); refreshCurrentView();
    if (onComplete) onComplete({ importedCount, skippedCount, invalidCount, readErrorCount });
  };
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const parsed = parseIni(e.target.result, file.name);
      if (parsed) {
        const isDeletedAndMissing = skipDeleted && deletedDinoIds.has(parsed.id) &&
          !dinoList.some(dino => dino.id === parsed.id);
        if (isDeletedAndMissing) {
          skippedCount++;
        } else {
          lastAdded = parsed.species;
          upsertDinoRecord(parsed);
          importedCount++;
        }
      } else {
        invalidCount++;
      }
      completeFile();
    };
    reader.onerror = () => {
      readErrorCount++;
      completeFile();
    };
    reader.readAsText(file);
  });
}

function upsertDinoRecord(parsed) {
  const idx = dinoList.findIndex(d => d.id === parsed.id);
  if (idx > -1) dinoList[idx] = parsed;
  else dinoList.push(parsed);
}

document.getElementById('open-traits-btn').addEventListener('click', openTraitsModal);
document.getElementById('open-colors-btn').addEventListener('click', openColorsModal);
document.getElementById('export-data-btn').addEventListener('click', exportDinoBackup);
const importDataButton = document.getElementById('import-data-btn');
const importDataInput = document.getElementById('import-data-input');
importDataButton.addEventListener('click', () => importDataInput.click());
importDataInput.addEventListener('change', () => {
  const file = importDataInput.files[0];
  if (file) importDinoBackup(file);
  importDataInput.value = '';
});
const openIniSettingsButton = document.getElementById('open-ini-settings-btn');
if (openIniSettingsButton) {
  openIniSettingsButton.addEventListener('click', () => {
    document.getElementById('ini-settings-dialog').showModal();
  });
}
const closeIniSettingsButton = document.getElementById('close-ini-settings-btn');
if (closeIniSettingsButton) {
  closeIniSettingsButton.addEventListener('click', () => {
    document.getElementById('ini-settings-dialog').close();
  });
}
toggleFilterBtn.addEventListener('click', () => {
  const isHidden = filterBody.style.display === 'none';
  filterBody.style.display = isHidden ? 'flex' : 'none';
  toggleFilterBtn.textContent = (isHidden ? '▼' : '▶') + ' 🔍 詳細絞り込み（クリックで開閉）';
});

if (dropZone && fileInput) {
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => e.preventDefault());
  dropZone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', e => { handleFiles(e.target.files); fileInput.value = ''; });
  dropZone.addEventListener('dragover', e => {
    e.preventDefault(); e.stopPropagation(); dropZone.style.background = '#2e3538';
  });
  dropZone.addEventListener('dragleave', e => {
    e.preventDefault(); e.stopPropagation(); dropZone.style.background = '#1e2122';
  });
  dropZone.addEventListener('drop', e => {
    e.preventDefault(); e.stopPropagation(); dropZone.style.background = '#1e2122';
    handleFiles(e.dataTransfer.files);
  });
}

function renderSpeciesTabs() {
  speciesTabsEl.innerHTML = '';
  speciesTabsEl.classList.toggle('expanded', speciesExpanded);
  const breedingPlanButton = document.getElementById('open-breeding-plan-btn');
  if (breedingPlanButton) {
    breedingPlanButton.disabled = !selectedSpecies ||
      !dinoList.some(dino => dino.species === selectedSpecies);
  }
  const counts = new Map();
  dinoList.forEach(d => counts.set(d.species, (counts.get(d.species) || 0) + 1));
  const names = [...counts.keys()].sort((a, b) =>
    counts.get(b) - counts.get(a) || a.localeCompare(b, 'ja'));
  const visibleLimit = window.matchMedia('(max-width: 600px)').matches ? 3 : 5;
  lastSpeciesVisibleLimit = visibleLimit;
  const searchTerm = speciesSearchInput.value.trim().toLocaleLowerCase('ja');
  const filteredNames = names.filter(name => name.toLocaleLowerCase('ja').includes(searchTerm));
  let visibleNames = speciesExpanded ? filteredNames : filteredNames.slice(0, visibleLimit);
  if (!speciesExpanded && filteredNames.includes(selectedSpecies) && !visibleNames.includes(selectedSpecies)) {
    visibleNames = [...visibleNames.slice(0, -1), selectedSpecies].sort((a, b) =>
      counts.get(b) - counts.get(a) || a.localeCompare(b, 'ja'));
  }
  speciesSearchInput.disabled = !names.length;
  speciesExpandButton.hidden = filteredNames.length <= visibleLimit;
  speciesExpandButton.setAttribute('aria-expanded', String(speciesExpanded));
  speciesExpandButton.textContent = speciesExpanded
    ? '－ 閉じる'
    : `＋ すべて表示 (全${names.length}種)`;
  if (!names.length) {
    const message = fileInput
      ? 'データがありません。.iniファイルをドロップしてください。'
      : 'データがありません。恐竜データを登録してください。';
    speciesTabsEl.innerHTML = `<span style="color:#777; font-size:13px;">${message}</span>`;
    return;
  }
  if (!filteredNames.length) {
    speciesTabsEl.innerHTML = '<span class="species-no-results">該当する種類がありません</span>';
    return;
  }
  visibleNames.forEach(sp => {
    const btn = document.createElement('button');
    btn.className = 'species-tab' + (sp === selectedSpecies ? ' active' : '');
    const nameLabel = document.createElement('span');
    nameLabel.className = 'species-tab-name';
    nameLabel.textContent = sp;
    const countLabel = document.createElement('span');
    countLabel.className = 'species-tab-count';
    countLabel.textContent = `(${counts.get(sp)})`;
    btn.append(nameLabel, countLabel);
    btn.title = `${sp} (${counts.get(sp)}体)`;
    btn.onclick = () => { selectedSpecies = sp; renderSpeciesTabs(); refreshCurrentView(); };
    speciesTabsEl.appendChild(btn);
  });
}

speciesSearchInput.addEventListener('input', () => {
  speciesExpanded = false;
  renderSpeciesTabs();
});
speciesExpandButton.addEventListener('click', () => {
  speciesExpanded = !speciesExpanded;
  renderSpeciesTabs();
});
window.addEventListener('resize', () => {
  const visibleLimit = window.matchMedia('(max-width: 600px)').matches ? 3 : 5;
  if (visibleLimit !== lastSpeciesVisibleLimit) renderSpeciesTabs();
});

window.pickColorId = id => { document.getElementById('f-color-id').value = id; document.getElementById('f-cid-min').value = ''; document.getElementById('f-cid-max').value = ''; filterBody.style.display = 'flex'; toggleFilterBtn.textContent = '▼ 🔍 詳細絞り込み（クリックで開閉）'; renderTable(); };
window.copyIniName = id => { const d = dinoList.find(x => x.id === id); if (d && d.fileName) { navigator.clipboard.writeText(d.fileName); alert('コピーしました:\n' + d.fileName); } else alert('再読み込みするとファイル名が記録されます'); };
window.deleteDino = id => {
  const deletedDino = dinoList.find(dino => dino.id === id);
  if (!deletedDino || !rememberDeletedDinoIds([deletedDino])) return;
  dinoList = dinoList.filter(dino => dino.id !== id);
  saveToStorage(); ensureSelectedSpecies(); renderSpeciesTabs(); refreshCurrentView();
};

let dinoEditDialog;
let dinoEditForm;
let dinoEditError;
let editingDinoId;

function createDinoEditDialog() {
  if (dinoEditDialog) return;
  dinoEditDialog = document.createElement('dialog');
  dinoEditDialog.id = 'dino-edit-dialog';
  dinoEditDialog.className = 'dino-edit-dialog';
  dinoEditDialog.setAttribute('aria-labelledby', 'dino-edit-title');
  dinoEditDialog.innerHTML = `
    <form class="dino-edit-form">
      <h3 id="dino-edit-title">登録内容を編集</h3>
      <div class="dino-edit-fields">
        <label>恐竜の種類<input name="species" required autocomplete="off"></label>
        <label>名前<input name="name" required autocomplete="off"></label>
        <label>性別<select name="gender" required><option value="">選択してください</option><option value="F">メス ♀</option><option value="M">オス ♂</option></select></label>
        <label>レベル<input name="level" type="number" min="1" step="1" required></label>
        <label>体力<input name="hp" type="number" min="0" step="any" required></label>
        <label>スタミナ<input name="stamina" type="number" min="0" step="any" required></label>
        <label>酸素量<input name="oxygen" type="number" min="0" step="any" required></label>
        <label>食料<input name="food" type="number" min="0" step="any" required></label>
        <label>重量<input name="weight" type="number" min="0" step="any" required></label>
        <label>近接攻撃力 (%)<input name="meleePct" type="number" min="0" step="any" required></label>
        <label>変異（父）<input name="mutMale" type="number" min="-2147483648" max="2147483647" step="1" required></label>
        <label>変異（母）<input name="mutFemale" type="number" min="-2147483648" max="2147483647" step="1" required></label>
        <label>成熟度（%）
          <span class="dino-edit-maturity-inputs">
            <input name="babyAgePercent" type="number" min="0" max="100" step="0.1">
            <input name="babyAgeSlider" type="range" min="0" max="100" step="0.1" aria-label="成熟度スライダー">
          </span>
        </label>
        ${Array.from({ length: 6 }, (_, index) =>
    `<label>カラー R${index}<input name="color${index}" type="number" min="0" max="254" step="1" required></label>`
  ).join('')}
      </div>
      <p class="dino-edit-error" role="status" aria-live="polite"></p>
      <div class="dino-edit-actions">
        <button class="btn-green" type="submit">保存</button>
        <button type="button" data-edit-cancel>キャンセル</button>
      </div>
    </form>`;
  document.body.appendChild(dinoEditDialog);
  dinoEditForm = dinoEditDialog.querySelector('form');
  dinoEditError = dinoEditDialog.querySelector('.dino-edit-error');
  dinoEditForm.addEventListener('submit', saveEditedDino);
  const babyAgePercent = dinoEditForm.elements.namedItem('babyAgePercent');
  const babyAgeSlider = dinoEditForm.elements.namedItem('babyAgeSlider');
  babyAgePercent.addEventListener('input', () => { babyAgeSlider.value = babyAgePercent.value || '0'; });
  babyAgeSlider.addEventListener('input', () => { babyAgePercent.value = babyAgeSlider.value; });
  dinoEditDialog.querySelector('[data-edit-cancel]').addEventListener('click', () => {
    dinoEditDialog.close();
  });
}

function saveEditedDino(event) {
  event.preventDefault();
  if (!dinoEditForm.reportValidity()) return;
  const current = dinoList.find(dino => dino.id === editingDinoId);
  if (!current) {
    dinoEditError.textContent = '編集対象の恐竜データが見つかりません。';
    return;
  }
  const values = Object.fromEntries(new FormData(dinoEditForm).entries());
  const name = values.name.trim();
  const species = values.species.trim();
  if (!name || !species) {
    dinoEditError.textContent = '恐竜の種類と名前を入力してください。';
    return;
  }
  const colorIds = Array.from({ length: 6 }, (_, index) => Number(values[`color${index}`]));
  const colors = colorIds.map(arkColorRecordFromId);
  if (colors.some(color => color === null)) {
    dinoEditError.textContent = 'カラーIDに登録されていない値があります。0〜100または128〜254から選んでください。';
    return;
  }

  const maleMutations = Number(values.mutMale);
  const femaleMutations = Number(values.mutFemale);
  if (!Number.isInteger(maleMutations) || !Number.isInteger(femaleMutations) ||
    maleMutations < -2147483648 || maleMutations > 2147483647 ||
    femaleMutations < -2147483648 || femaleMutations > 2147483647) {
    dinoEditError.textContent = '変異回数は32ビット符号付き整数（-2147483648〜2147483647）の範囲で入力してください。';
    return;
  }
  const babyAgeText = values.babyAgePercent.trim();
  const babyAgePercent = babyAgeText === '' ? null : Number(babyAgeText);
  if (babyAgePercent !== null && (!Number.isFinite(babyAgePercent) || babyAgePercent < 0 || babyAgePercent > 100)) {
    dinoEditError.textContent = '成熟度は0〜100%で入力してください。';
    return;
  }
  const updated = {
    ...current,
    name,
    species,
    entityId: species === current.species && current.entityId
      ? current.entityId
      : getCreatureEntityIdByName(species),
    genderCode: values.gender,
    gender: values.gender === 'F' ? 'メス ♀' : 'オス ♂',
    level: Number(values.level),
    hp: Number(values.hp),
    stamina: Number(values.stamina),
    oxygen: Number(values.oxygen),
    food: Number(values.food),
    weight: Number(values.weight),
    meleePct: Number(values.meleePct),
    mutMale: maleMutations,
    mutFemale: femaleMutations,
    mutTotal: maleMutations + femaleMutations,
    ...(babyAgePercent === null
      ? {}
      : {
          babyAge: babyAgePercent / 100,
          babyAgeAsOf: Date.now()
        }),
    colors
  };
  if (babyAgePercent === null) {
    delete updated.babyAge;
    delete updated.babyAgeAsOf;
  }
  const updatedList = dinoList.map(dino => dino.id === editingDinoId ? updated : dino);
  try {
    saveToStorage(updatedList);
  } catch (error) {
    dinoEditError.textContent = `データを保存できませんでした: ${error.message}`;
    return;
  }
  dinoList = updatedList;
  if (selectedSpecies === current.species) selectedSpecies = updated.species;
  ensureSelectedSpecies();
  renderSpeciesTabs();
  refreshCurrentView();
  dinoEditDialog.close();
}

window.editDino = id => {
  const dino = dinoList.find(item => item.id === id);
  if (!dino) {
    alert('編集対象の恐竜データが見つかりません。');
    return;
  }
  createDinoEditDialog();
  editingDinoId = dino.id;
  dinoEditForm.reset();
  dinoEditError.textContent = '';
  for (const key of [
    'species', 'name', 'level', 'hp', 'stamina', 'oxygen', 'food', 'weight',
    'meleePct', 'mutMale', 'mutFemale'
  ]) {
    dinoEditForm.elements.namedItem(key).value = dino[key] ?? '';
  }
  dinoEditForm.elements.namedItem('gender').value = dino.genderCode;
  const babyAgePercent = typeof dino.babyAge === 'number' && Number.isFinite(dino.babyAge)
    ? (dino.babyAge * 100).toFixed(1)
    : '';
  dinoEditForm.elements.namedItem('babyAgePercent').value = babyAgePercent;
  dinoEditForm.elements.namedItem('babyAgeSlider').value = babyAgePercent || '0';
  for (let index = 0; index < 6; index++) {
    const color = dino.colors[index];
    dinoEditForm.elements.namedItem(`color${index}`).value =
      color ? getArkColorInfo(color).id : '';
  }
  dinoEditDialog.showModal();
};

const deleteDataDialog = document.getElementById('delete-data-dialog');
const deleteSpeciesAction = document.getElementById('delete-selected-species-btn');
const deleteAllAction = document.getElementById('delete-all-data-btn');
const refreshSpeciesDialog = document.getElementById('refresh-species-dialog');
const refreshSpeciesMessage = document.getElementById('refresh-species-message');
const refreshSpeciesError = document.getElementById('refresh-species-error');
const confirmSpeciesRefreshButton = document.getElementById('confirm-species-refresh-btn');
let pendingSpeciesRefresh = null;
function getSpeciesRefreshPlan(species) {
  const records = dinoList.filter(dino => dino.species === species);
  const updates = [];
  let skippedCount = 0;
  let unchangedCount = 0;
  records.forEach(dino => {
    const target = typeof dino.entityId === 'string'
      ? CREATURE_NAMES_BY_ENTITY_ID.get(dino.entityId)
      : null;
    if (typeof target !== 'string' || !target) {
      skippedCount++;
    } else if (target === dino.species) {
      unchangedCount++;
    } else {
      updates.push({ id: dino.id, target });
    }
  });
  return { recordCount: records.length, updates, skippedCount, unchangedCount };
}
document.getElementById('refresh-species-btn').addEventListener('click', () => {
  const plan = getSpeciesRefreshPlan(selectedSpecies);
  pendingSpeciesRefresh = null;
  refreshSpeciesError.textContent = '';
  confirmSpeciesRefreshButton.disabled = true;

  if (!selectedSpecies || plan.recordCount === 0) {
    refreshSpeciesMessage.textContent = '更新する種類が選択されていません。';
  } else if (plan.updates.length === 0 && plan.skippedCount === plan.recordCount) {
    refreshSpeciesMessage.textContent =
      `「${selectedSpecies}」にはEntity IDがないか、対応するNameがないため更新できません（${plan.recordCount}体）。`;
  } else if (plan.updates.length === 0) {
    const unchangedMessage = plan.unchangedCount
      ? `Entity IDに対応するNameと一致している${plan.unchangedCount}体`
      : '';
    const skippedMessage = plan.skippedCount
      ? `Entity IDがない、または対応するNameがない${plan.skippedCount}体`
      : '';
    refreshSpeciesMessage.textContent =
      `更新対象はありません。${[unchangedMessage, skippedMessage].filter(Boolean).join('、')}。`;
  } else {
    const targetSpecies = [...new Set(plan.updates.map(update => update.target))];
    const skippedMessage = plan.skippedCount
      ? ` Entity IDがない、または対応するNameがない${plan.skippedCount}体は変更しません。`
      : '';
    const unchangedMessage = plan.unchangedCount
      ? ` すでに最新の${plan.unchangedCount}体は変更しません。`
      : '';
    refreshSpeciesMessage.textContent =
      `選択中の種類「${selectedSpecies}」の${plan.updates.length}体をEntity IDに対応するName（${targetSpecies.join('、')}）へ更新します。${skippedMessage}${unchangedMessage}`;
    pendingSpeciesRefresh = { source: selectedSpecies };
    confirmSpeciesRefreshButton.disabled = false;
  }
  refreshSpeciesDialog.showModal();
});
document.getElementById('cancel-species-refresh-btn').addEventListener('click', () => {
  pendingSpeciesRefresh = null;
  refreshSpeciesDialog.close();
});
confirmSpeciesRefreshButton.addEventListener('click', () => {
  if (!pendingSpeciesRefresh) return;
  const { source } = pendingSpeciesRefresh;
  const plan = getSpeciesRefreshPlan(source);
  if (selectedSpecies !== source || plan.recordCount === 0 || plan.updates.length === 0) {
    refreshSpeciesMessage.textContent = '選択中の種類が変わったため、更新できません。';
    pendingSpeciesRefresh = null;
    confirmSpeciesRefreshButton.disabled = true;
    return;
  }
  const targetsById = new Map(plan.updates.map(update => [update.id, update.target]));
  const updatedDinoList = dinoList.map(dino =>
    dino.species === source && targetsById.has(dino.id)
      ? { ...dino, species: targetsById.get(dino.id) }
      : dino
  );
  try {
    saveToStorage(updatedDinoList);
  } catch (error) {
    refreshSpeciesError.textContent = `種類を保存できませんでした: ${error.message}`;
    return;
  }
  dinoList = updatedDinoList;
  selectedSpecies = updatedDinoList.some(dino => dino.species === source)
    ? source
    : plan.updates[0].target;
  ensureSelectedSpecies();
  renderSpeciesTabs();
  refreshCurrentView();
  pendingSpeciesRefresh = null;
  refreshSpeciesDialog.close();
});
document.getElementById('delete-data-btn').addEventListener('click', () => {
  const speciesCount = dinoList.filter(dino => dino.species === selectedSpecies).length;
  document.getElementById('delete-data-target-species').textContent =
    selectedSpecies ? `選択中の種類: ${selectedSpecies}（${speciesCount}体）` : '選択中の種類はありません。';
  deleteSpeciesAction.disabled = speciesCount === 0;
  deleteAllAction.disabled = dinoList.length === 0;
  deleteDataDialog.showModal();
});
document.getElementById('cancel-delete-data-btn').addEventListener('click', () => {
  deleteDataDialog.close();
});
deleteSpeciesAction.addEventListener('click', () => {
  if (!selectedSpecies || !dinoList.some(dino => dino.species === selectedSpecies)) return;
  const deletedDinos = dinoList.filter(dino => dino.species === selectedSpecies);
  if (!rememberDeletedDinoIds(deletedDinos)) return;
  dinoList = dinoList.filter(dino => dino.species !== selectedSpecies);
  saveToStorage();
  ensureSelectedSpecies();
  renderSpeciesTabs();
  refreshCurrentView();
  deleteDataDialog.close();
});
deleteAllAction.addEventListener('click', () => {
  if (!dinoList.length) return;
  if (!rememberDeletedDinoIds(dinoList)) return;
  dinoList = [];
  saveToStorage();
  ensureSelectedSpecies();
  renderSpeciesTabs();
  refreshCurrentView();
  deleteDataDialog.close();
});
document.getElementById('f-color-id').addEventListener('input', () => { document.getElementById('f-cid-min').value = ''; document.getElementById('f-cid-max').value = ''; });
['f-cid-min','f-cid-max'].forEach(id => document.getElementById(id).addEventListener('input', () => { document.getElementById('f-color-id').value = ''; }));

const filterIds = ['f-gender','f-growing','f-lv-min','f-lv-max','f-hp-min','f-hp-max','f-st-min','f-st-max','f-ox-min','f-ox-max','f-fd-min','f-fd-max','f-wt-min','f-wt-max','f-ml-min','f-ml-max','f-color-id','f-cid-min','f-cid-max','f-date-min','f-date-max'];
filterIds.forEach(id => document.getElementById(id).addEventListener(
  id === 'f-growing' ? 'change' : 'input',
  renderTable
));
document.getElementById('reset-filters-btn').addEventListener('click', () => {
  document.getElementById('f-gender').value = 'ALL';
  filterIds.slice(1).forEach(id => {
    const control = document.getElementById(id);
    if (control.type === 'checkbox') control.checked = false;
    else control.value = '';
  });
  renderTable();
});
document.querySelectorAll('th[data-key]').forEach(th => {
  th.addEventListener('click', () => { const key = th.dataset.key; if (sortKey === key) sortAsc = !sortAsc; else { sortKey = key; sortAsc = false; } renderTable(); });
});
loadDeletedDinoIds();
loadFromStorage();
