let currentTraitCat = 'ALL';

function openTraitsModal() {
  let modal = document.getElementById('traits-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'traits-modal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-window">
        <div class="modal-header">
          <h3>🧬 遺伝子特質一覧（ARK: Survival Ascended）</h3>
          <button onclick="document.getElementById('traits-modal').style.display='none'">✕ 閉じる</button>
        </div>
        <div class="modal-controls">
          <div id="trait-cat-tabs" class="species-tabs"></div>
          <input type="text" id="trait-search" placeholder="特質名や効果で検索..." style="padding:6px; background:#141617; color:#fff; border:1px solid #444; border-radius:4px; width:200px;">
        </div>
        <div class="modal-body">
          <table><thead><tr><th>カテゴリ</th><th>名称 (英語名)</th><th>効果説明</th><th>Tier 1 / 2 / 3</th><th>上限</th></tr></thead>
          <tbody id="traits-tbody"></tbody></table>
        </div>
      </div>`;
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.style.display = 'none'; });
    document.body.appendChild(modal);
    document.getElementById('trait-search').addEventListener('input', renderTraitsTable);
  }
  modal.style.display = 'flex';
  renderTraitCats();
  renderTraitsTable();
}

function renderTraitCats() {
  const cats = ['ALL', ...new Set((typeof ARK_TRAITS !== 'undefined' ? ARK_TRAITS : []).map(t => t.cat))];
  const el = document.getElementById('trait-cat-tabs');
  el.innerHTML = '';
  cats.forEach(c => {
    const btn = document.createElement('button');
    btn.className = 'species-tab' + (c === currentTraitCat ? ' active' : '');
    btn.textContent = c === 'ALL' ? 'すべて' : c;
    btn.onclick = () => { currentTraitCat = c; renderTraitCats(); renderTraitsTable(); };
    el.appendChild(btn);
  });
}

function renderTraitsTable() {
  const q = (document.getElementById('trait-search').value || '').toLowerCase();
  const list = (typeof ARK_TRAITS !== 'undefined' ? ARK_TRAITS : []).filter(t => {
    if (currentTraitCat !== 'ALL' && t.cat !== currentTraitCat) return false;
    return !q || t.name.toLowerCase().includes(q) || t.en.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q);
  });
  document.getElementById('traits-tbody').innerHTML = list.map(t => `
    <tr><td class="text-center">${t.cat}</td><td class="text-left"><b>${t.name}</b><br><span style="font-size:11px;color:#aaa;">${t.en}</span></td>
    <td class="text-left">${t.desc}</td><td class="text-left" style="font-size:12px; white-space:nowrap;">T1: ${t.t1}<br>T2: ${t.t2}<br>T3: ${t.t3}</td><td class="text-center">${t.max}</td></tr>
  `).join('');
}
