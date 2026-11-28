function getDinoColorIds(dino) {
  return dino.colors.map(c => findClosestArkColor(c.r, c.g, c.b, c.rawR, c.rawG, c.rawB, c.rawA || 0).id);
}

// 1. AI相談用テキスト生成＆クリップボードコピー
function copyAiConsultText() {
  if (!selectedSpecies) return alert('恐竜が選択されていません。');
  const list = dinoList.filter(d => d.species === selectedSpecies);
  if (!list.length) return alert('データがありません。');

  const targetIds = document.getElementById('f-color-id').value.trim();
  let text = `【ASA ブリーディング相談：${selectedSpecies}（全${list.length}体）】\n`;
  if (targetIds) text += `※希望カラーID: ${targetIds}\n`;
  text += `\n`;

  list.forEach((d, i) => {
    const cIds = getDinoColorIds(d).map(id => id === 0 ? '-' : id).join(', ');
    text += `${i + 1}. [${d.gender}] ${d.name} (Lv${d.level}) | `;
    text += `体力:${d.hp.toFixed(1)} / スタ:${d.stamina.toFixed(1)} / 重量:${d.weight.toFixed(1)} / 近接:${d.meleePct.toFixed(1)}% | `;
    text += `変異(父${d.mutMale}/母${d.mutFemale}) | カラーID:[${cIds}]\n`;
  });

  text += `\nこの手持ち個体を使って、高ステータス統合や希望カラー統一を行うための最も効率的なブリーディング手順・掛け合わせ順を教えてください。`;

  navigator.clipboard.writeText(text).then(() => {
    alert(`「${selectedSpecies}」(${list.length}体分) のAI相談用データをコピーしました！\nチャット欄にそのまま貼り付けて質問できます。`);
  });
}

// 2. 最適ペアリング自動計算
function calculateBestPairs() {
  const box = document.getElementById('pair-result-box');
  if (!selectedSpecies) return;
  const list = dinoList.filter(d => d.species === selectedSpecies);
  const males = list.filter(d => d.genderCode === 'M');
  const females = list.filter(d => d.genderCode === 'F');

  const closeBtn = `<button onclick="document.getElementById('pair-result-box').style.display='none'" style="padding:2px 8px; font-size:11px;">✕ 閉じる</button>`;

  if (!males.length || !females.length) {
    box.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;"><span style="color:#ff8a80;">⚠️ オス（${males.length}体）とメス（${females.length}体）の両方が揃っていないためペアを計算できません。</span>${closeBtn}</div>`;
    box.style.display = 'block';
    return;
  }

  const statKeys = ['hp', 'stamina', 'weight', 'meleePct'];
  const maxVal = {};
  statKeys.forEach(k => maxVal[k] = Math.max(...list.map(d => d[k])));

  const targetIds = document.getElementById('f-color-id').value.split(/[,、\s]+/).map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n > 0);

  let bestStatPair = null, bestStatScore = -1, bestStatDetails = [];
  let bestColorPair = null, bestColorCount = -1, bestColorMatched = [];

  for (const m of males) {
    for (const f of females) {
      let score = 0, details = [];
      const labels = { hp: '体力', stamina: 'スタミナ', weight: '重量', meleePct: '近接' };
      statKeys.forEach(k => {
        const childMax = Math.max(m[k], f[k]);
        if (childMax > 0 && childMax === maxVal[k]) { score++; details.push(`${labels[k]}(${childMax})`); }
      });
      if (score > bestStatScore) { bestStatScore = score; bestStatPair = { m, f }; bestStatDetails = details; }

      if (targetIds.length > 0) {
        const combinedIds = new Set([...getDinoColorIds(m), ...getDinoColorIds(f)].filter(id => id > 0));
        const matched = targetIds.filter(id => combinedIds.has(id));
        if (matched.length > bestColorCount) { bestColorCount = matched.length; bestColorPair = { m, f }; bestColorMatched = matched; }
      }
    }
  }

  let html = `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><h4 style="margin:0; color:#81c784;">🧬 【${selectedSpecies}】おすすめブリーディングペア</h4>${closeBtn}</div>`;
  html += `<p style="margin:0 0 6px 0;"><strong>① ステータス統合ベストペア：</strong> ♂ <b>${bestStatPair.m.name}</b>(Lv${bestStatPair.m.level}) × ♀ <b>${bestStatPair.f.name}</b>(Lv${bestStatPair.f.level})<br>`;
  html += `<span style="color:#aaa; font-size:12px;">→ 引き継げる種内最高ステータス (${bestStatScore}/4項目): ${bestStatDetails.join('・') || 'なし'}</span></p>`;

  if (targetIds.length > 0 && bestColorPair) {
    html += `<p style="margin:0;"><strong>② 指定カラー統合ベストペア：</strong> ♂ <b>${bestColorPair.m.name}</b>(Lv${bestColorPair.m.level}) × ♀ <b>${bestColorPair.f.name}</b>(Lv${bestColorPair.f.level})<br>`;
    html += `<span style="color:#aaa; font-size:12px;">→ カバーできる希望カラーID (${bestColorCount}/${targetIds.length}色): [${bestColorMatched.join(', ') || '該当なし'}]</span></p>`;
  } else {
    html += `<p style="margin:0; color:#888; font-size:12px;">※上の絞り込み欄の「カラーID」に欲しい色番号を入力して再計算すると、カラー統合ベストペアも表示されます。</p>`;
  }

  box.innerHTML = html;
  box.style.display = 'block';
}
