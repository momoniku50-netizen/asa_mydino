let currentColorCat = 'ALL';

function openColorsModal() {
  let modal = document.getElementById('colors-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'colors-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-window">
        <div class="modal-header">
          <h3>🎨 ARK カラーコード一覧（クリックでID絞り込み）</h3>
          <button onclick="document.getElementById('colors-modal').style.display='none'">✕ 閉じる</button>
        </div>
        <div class="modal-controls">
          <div id="color-cat-tabs" class="species-tabs"></div>
          <input type="text" id="color-search" placeholder="ID・英語名・HEXで検索..." style="padding:6px; background:#141617; color:#fff; border:1px solid #444; border-radius:4px; width:200px;">
        </div>
        <div class="modal-body" id="colors-grid-body" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); grid-auto-rows:32px; gap:6px; overflow-y:auto; padding-right:4px;"></div>
      </div>`;
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
    document.body.appendChild(modal);
    document.getElementById('color-search').addEventListener('input', renderColorsGrid);
  }
  modal.style.display = 'flex';
  renderColorCats();
  renderColorsGrid();
}

function renderColorCats() {
  const cats = [{ id: 'ALL', label: 'すべて (227色)' }, { id: 'BASE', label: '基本色 (1〜100)' }, { id: 'EXT', label: '拡張・染料 (128〜254)' }];
  const el = document.getElementById('color-cat-tabs');
  el.innerHTML = cats.map(c => `<button class="species-tab ${c.id === currentColorCat ? 'active' : ''}" onclick="currentColorCat='${c.id}'; renderColorCats(); renderColorsGrid();">${c.label}</button>`).join('');
}

function renderColorsGrid() {
  const q = (document.getElementById('color-search').value || '').toLowerCase().trim();
  const list = getAllArkColors().filter(c => {
    if (currentColorCat === 'BASE' && c.id > 100) return false;
    if (currentColorCat === 'EXT' && c.id < 128) return false;
    return !q || String(c.id).includes(q) || c.name.toLowerCase().includes(q) || c.hex.toLowerCase().includes(q);
  });
  document.getElementById('colors-grid-body').innerHTML = list.map(c => `
    <div onclick="pickColorId(${c.id}); document.getElementById('colors-modal').style.display='none';" style="display:flex; align-items:center; height:32px; border:1px solid #323639; border-radius:4px; overflow:hidden; cursor:pointer; background:#222527; font-size:13px;" title="クリックでID ${c.id} を検索">
      <span style="width:38px; text-align:right; padding:0 8px; line-height:32px; border-right:1px solid #323639; color:#ccc;">${c.id}</span>
      <span style="flex:1; padding:0 8px; line-height:32px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${c.name}</span>
      <span style="width:82px; padding:0 8px; line-height:32px; background:${c.hex}; color:#fff; font-weight:bold; font-family:monospace; text-shadow:-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000;">${c.hex.toLowerCase()}</span>
    </div>
  `).join('');
}
