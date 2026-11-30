const STORAGE_KEY = 'asa_dino_manager_data_v1';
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
function saveToStorage() { localStorage.setItem(STORAGE_KEY, JSON.stringify(dinoList)); }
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
