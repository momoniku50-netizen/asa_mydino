const STORAGE_KEY = 'asa_dino_manager_data_v1';
const BACKUP_FORMAT = 'asa-mydino-manager';
const BACKUP_VERSION = 1;
let dinoList = [], selectedSpecies = null, sortKey = 'importedAt', sortAsc = false;

const dropZone = document.getElementById('drop-zone'), fileInput = document.getElementById('file-input');
const speciesTabsEl = document.getElementById('species-tabs'), tbody = document.querySelector('#dino-table tbody');
const countDisplay = document.getElementById('count-display');
const toggleFilterBtn = document.getElementById('toggle-filter-btn'), filterBody = document.getElementById('filter-body');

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
  return record.colors.every(color => color && typeof color === 'object' &&
    !Array.isArray(color) &&
    ['r', 'g', 'b', 'rawR', 'rawG', 'rawB', 'rawA'].every(key => isFiniteNumber(color[key])) &&
    (color.id === undefined || (Number.isInteger(color.id) && color.id >= 0 && color.id <= 254)));
}

function exportDinoBackup() {
  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    dinos: dinoList
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `asa-mydino-backup-${new Date().toISOString().slice(0, 10)}.json`;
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

function handleFiles(fileList) {
  const files = Array.from(fileList).filter(f => f.name.toLowerCase().endsWith('.ini'));
  if (!files.length) return;
  let loadedCount = 0, lastAdded = null;
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const parsed = parseIni(e.target.result, file.name);
      if (parsed) {
        lastAdded = parsed.species;
        const idx = dinoList.findIndex(d => d.id === parsed.id);
        if (idx > -1) dinoList[idx] = parsed; else dinoList.push(parsed);
      }
      if (++loadedCount === files.length) {
        if (lastAdded && !selectedSpecies) selectedSpecies = lastAdded;
        saveToStorage(); ensureSelectedSpecies(); renderSpeciesTabs(); refreshCurrentView();
      }
    };
    reader.readAsText(file);
  });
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
const toggleHelpButton = document.getElementById('toggle-help-btn');
if (toggleHelpButton) {
  toggleHelpButton.addEventListener('click', () => {
    const box = document.getElementById('help-box');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  });
}
const copyPathButton = document.getElementById('copy-path-btn');
if (copyPathButton) {
  copyPathButton.addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('export-path').textContent);
    alert('フォルダパスをコピーしました！');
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
  const counts = {};
  dinoList.forEach(d => { counts[d.species] = (counts[d.species] || 0) + 1; });
  const names = Object.keys(counts).sort();
  if (!names.length) {
    const message = fileInput
      ? 'データがありません。.iniファイルをドロップしてください。'
      : 'データがありません。恐竜データを登録してください。';
    speciesTabsEl.innerHTML = `<span style="color:#777; font-size:13px;">${message}</span>`;
    return;
  }
  names.forEach(sp => {
    const btn = document.createElement('button');
    btn.className = 'species-tab' + (sp === selectedSpecies ? ' active' : '');
    btn.textContent = `${sp} (${counts[sp]})`;
    btn.onclick = () => { selectedSpecies = sp; renderSpeciesTabs(); refreshCurrentView(); };
    speciesTabsEl.appendChild(btn);
  });
}

window.pickColorId = id => { document.getElementById('f-color-id').value = id; document.getElementById('f-cid-min').value = ''; document.getElementById('f-cid-max').value = ''; filterBody.style.display = 'flex'; toggleFilterBtn.textContent = '▼ 🔍 詳細絞り込み（クリックで開閉）'; renderTable(); };
window.copyIniName = id => { const d = dinoList.find(x => x.id === id); if (d && d.fileName) { navigator.clipboard.writeText(d.fileName); alert('コピーしました:\n' + d.fileName); } else alert('再読み込みするとファイル名が記録されます'); };
window.deleteDino = id => { dinoList = dinoList.filter(d => d.id !== id); saveToStorage(); ensureSelectedSpecies(); renderSpeciesTabs(); refreshCurrentView(); };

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
        <label>変異（父）<input name="mutMale" type="number" min="0" step="1" required></label>
        <label>変異（母）<input name="mutFemale" type="number" min="0" step="1" required></label>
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
  const updated = {
    ...current,
    name,
    species,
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
    colors
  };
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
  for (let index = 0; index < 6; index++) {
    const color = dino.colors[index];
    dinoEditForm.elements.namedItem(`color${index}`).value =
      color ? getArkColorInfo(color).id : '';
  }
  dinoEditDialog.showModal();
};

document.getElementById('delete-species-btn').addEventListener('click', () => {
  if (selectedSpecies && confirm(`「${selectedSpecies}」のデータをすべて削除しますか？`)) { dinoList = dinoList.filter(d => d.species !== selectedSpecies); saveToStorage(); ensureSelectedSpecies(); renderSpeciesTabs(); refreshCurrentView(); }
});
document.getElementById('delete-all-btn').addEventListener('click', () => {
  if (dinoList.length && confirm('保存されているすべての恐竜データを完全に削除しますか？')) { dinoList = []; saveToStorage(); ensureSelectedSpecies(); renderSpeciesTabs(); refreshCurrentView(); }
});
document.getElementById('f-color-id').addEventListener('input', () => { document.getElementById('f-cid-min').value = ''; document.getElementById('f-cid-max').value = ''; });
['f-cid-min','f-cid-max'].forEach(id => document.getElementById(id).addEventListener('input', () => { document.getElementById('f-color-id').value = ''; }));

const filterIds = ['f-gender','f-lv-min','f-lv-max','f-hp-min','f-hp-max','f-st-min','f-st-max','f-ox-min','f-ox-max','f-fd-min','f-fd-max','f-wt-min','f-wt-max','f-ml-min','f-ml-max','f-color-id','f-cid-min','f-cid-max','f-date-min','f-date-max'];
filterIds.forEach(id => document.getElementById(id).addEventListener('input', renderTable));
document.getElementById('reset-filters-btn').addEventListener('click', () => {
  document.getElementById('f-gender').value = 'ALL';
  filterIds.slice(1).forEach(id => document.getElementById(id).value = '');
  renderTable();
});
document.querySelectorAll('th[data-key]').forEach(th => {
  th.addEventListener('click', () => { const key = th.dataset.key; if (sortKey === key) sortAsc = !sortAsc; else { sortKey = key; sortAsc = false; } renderTable(); });
});
loadFromStorage();
