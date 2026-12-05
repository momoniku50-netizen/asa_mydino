(() => {
  const statDefinitions = [
    { key: 'health', label: '体力' },
    { key: 'stamina', label: 'スタミナ' },
    { key: 'oxygen', label: '酸素量' },
    { key: 'food', label: '食料' },
    { key: 'weight', label: '重量' },
    { key: 'melee', label: '近接攻撃力' }
  ];
  const dialog = document.createElement('dialog');
  dialog.className = 'breeding-plan-dialog';
  dialog.setAttribute('aria-labelledby', 'breeding-plan-title');
  dialog.innerHTML = `
    <div class="breeding-plan-header">
      <h3 id="breeding-plan-title">育成計画</h3>
      <button type="button" data-close>閉じる</button>
    </div>
    <p class="breeding-plan-species" data-species></p>
    <div class="breeding-plan-tabs" role="tablist" aria-label="育成計画">
      <button class="breeding-plan-tab active" type="button" role="tab" aria-selected="true" data-tab="stats">ステータス</button>
      <button class="breeding-plan-tab" type="button" role="tab" aria-selected="false" data-tab="period">期間</button>
    </div>
    <section class="breeding-plan-panel" role="tabpanel" data-panel="stats">
      <p class="breeding-plan-note">ブリ個体を想定しTEは100%、刷り込みステータス倍率は1、公式サーバー倍率で計算します。刷り込みはスタミナ・酸素量を除くステータスに反映します。</p>
      <p class="breeding-plan-error" data-stats-error role="status" aria-live="polite"></p>
      <div class="breeding-plan-table-wrap">
        <table class="breeding-plan-table">
          <thead><tr>
            <th>ステータス</th><th>野生Pt</th><th>変異Pt</th><th>刷込み率 (%)</th><th>レベル振りPt</th><th>最終ステータス</th>
          </tr></thead>
          <tbody>
            ${statDefinitions.map((stat, index) => `
              <tr data-stat-row="${index}">
                <td>${stat.label}</td>
                <td><input type="number" min="0" step="1" value="0" required data-stat-index="${index}" data-field="wild" aria-label="${stat.label} 野生Pt"></td>
                <td><input type="number" min="0" step="1" value="0" required data-stat-index="${index}" data-field="mutation" aria-label="${stat.label} 変異Pt"></td>
                <td><input type="number" min="0" max="100" step="0.1" value="100" required data-stat-index="${index}" data-field="imprint" aria-label="${stat.label} 刷込み率"></td>
                <td>
                  <div class="breeding-plan-level-input">
                    <input type="number" min="0" step="1" value="0" required data-stat-index="${index}" data-field="domesticated" aria-label="${stat.label} レベル振りPt">
                    <small data-level-increase="${index}">↑（-）</small>
                  </div>
                </td>
                <td class="text-center" data-final-stat="${index}">-</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="breeding-plan-base-reference">
        <h4>基礎ステータス（参考）</h4>
        <div class="breeding-plan-base-stats" data-base-stats></div>
      </div>
    </section>
    <section class="breeding-plan-panel" role="tabpanel" data-panel="period" hidden>
      <div class="breeding-plan-section">
        <div>
          <h4>交配回数のシミュレーション</h4>
          <div class="breeding-plan-count">
            <label for="breeding-plan-count">交配回数</label>
            <input id="breeding-plan-count" type="number" min="1" step="1" value="1">
            <span>回の目安</span>
          </div>
          <p class="breeding-plan-note">1回を「孵化／妊娠時間＋成熟時間」の1世代として計算します。交配クールダウンは含まず、各時間は等倍換算です。</p>
          <div class="breeding-plan-result" data-period-result>-</div>
          <p class="breeding-plan-date" data-period-date></p>
        </div>
        <div>
          <h4>交配回数の例</h4>
          <div class="breeding-plan-examples">
            <div class="breeding-plan-example"><span>メレー変異のために20回交配</span><strong><span data-example-duration="20">-</span><small data-example-date="20"></small></strong></div>
            <div class="breeding-plan-example"><span>オバフロのために30回交配</span><strong><span data-example-duration="30">-</span><small data-example-date="30"></small></strong></div>
          </div>
        </div>
        <div>
          <section class="maturity-reference breeding-plan-maturity-reference">
            <h4>種類ごとの育成期間（等倍・基準値）</h4>
            <p>種類ごとの基準時間です。個体ごとの実測値や成長倍率は含みません。</p>
            <table class="maturity-stage-table">
              <thead><tr><th>成長段階</th><th>成熟度</th><th>等倍の所要時間</th></tr></thead>
              <tbody data-maturity-stage-rows></tbody>
            </table>
          </section>
        </div>
        <p class="breeding-plan-error" data-period-error role="status" aria-live="polite"></p>
      </div>
    </section>
    <div class="breeding-plan-actions"><button type="button" data-close>閉じる</button></div>
  `;
  document.body.appendChild(dialog);

  const speciesLabel = dialog.querySelector('[data-species]');
  const statsError = dialog.querySelector('[data-stats-error]');
  const periodError = dialog.querySelector('[data-period-error]');
  const statInputs = Array.from(dialog.querySelectorAll('[data-stat-index]'));
  let selectedStats = null;
  let selectedEntityId = null;
  let previousEntityId = null;

  function getSelectedEntityId() {
    const records = dinoList.filter(dino => dino.species === selectedSpecies);
    const matchingRecord = records.find(dino =>
      typeof dino.entityId === 'string' && STATS_MASTER.has(dino.entityId));
    if (matchingRecord) return matchingRecord.entityId;
    if (typeof getCreatureEntityIdByName === 'function') {
      const entityId = getCreatureEntityIdByName(selectedSpecies);
      if (typeof entityId === 'string' && STATS_MASTER.has(entityId)) return entityId;
    }
    return null;
  }

  function formatDuration(seconds) {
    let remaining = Math.round(seconds);
    const days = Math.floor(remaining / 86400);
    remaining %= 86400;
    const hours = Math.floor(remaining / 3600);
    remaining %= 3600;
    const minutes = Math.floor(remaining / 60);
    const secs = remaining % 60;
    const parts = [];
    if (days) parts.push(`${days}日`);
    if (hours) parts.push(`${hours}時間`);
    if (minutes) parts.push(`${minutes}分`);
    if (secs || parts.length === 0) parts.push(`${secs}秒`);
    return parts.join(' ');
  }

  function formatCompletionDate(seconds, startTimestamp) {
    const completionTimestamp = startTimestamp + seconds * 1000;
    const date = new Date(completionTimestamp);
    if (!Number.isFinite(completionTimestamp) || Number.isNaN(date.getTime())) {
      return '日付の算出範囲外';
    }
    return `${date.getFullYear()}年${String(date.getMonth() + 1).padStart(2, '0')}月${String(date.getDate()).padStart(2, '0')}日`;
  }

  function renderMaturityStageTable(breedingStats) {
    const rows = dialog.querySelector('[data-maturity-stage-rows]');
    rows.replaceChildren();
    const stages = breedingStats
      ? [
        ['幼年期', '0〜10%', breedingStats.babySec],
        ['少年期', '10〜50%', breedingStats.juvenileSec],
        ['青年期', '50〜100%', breedingStats.adolescentSec],
        ['全期間', '0〜100%', breedingStats.matureSec]
      ]
      : [['育成期間データなし', '-', '-']];
    stages.forEach(([stage, maturityRange, duration]) => {
      const row = document.createElement('tr');
      [stage, maturityRange, typeof duration === 'number'
        ? formatDuration(duration)
        : duration
      ].forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.appendChild(cell);
      });
      rows.appendChild(row);
    });
  }

  function getInputValue(input) {
    const value = input.valueAsNumber;
    const field = input.dataset.field;
    const isIntegerField = field === 'wild' || field === 'mutation' || field === 'domesticated';
    const isValid = Number.isFinite(value) && value >= 0 &&
      (field !== 'imprint' || value <= 100) &&
      (!isIntegerField || Number.isSafeInteger(value));
    input.setAttribute('aria-invalid', String(!isValid));
    return isValid ? value : null;
  }

  function formatStatValue(value, index) {
    const rounded = Number((index === 5 ? value * 100 : value).toFixed(2));
    return index === 5
      ? `${rounded.toLocaleString('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
      : rounded.toLocaleString('ja-JP', { maximumFractionDigits: 2 });
  }

  function renderBaseStats(stats) {
    const container = dialog.querySelector('[data-base-stats]');
    container.innerHTML = stats.map((stat, index) => {
      const base = index === 5 ? `${stat[0] * 100}%` : stat[0].toLocaleString('ja-JP');
      return `<div>${statDefinitions[index].label}: ${base}</div>`;
    }).join('');
  }

  function renderFinalStats() {
    statsError.textContent = '';
    if (!selectedStats) return;
    const valuesByStat = statDefinitions.map((stat, index) => {
      const inputs = {};
      statInputs.filter(input => Number(input.dataset.statIndex) === index)
        .forEach(input => { inputs[input.dataset.field] = input; });
      return {
        wild: getInputValue(inputs.wild),
        mutation: getInputValue(inputs.mutation),
        imprint: getInputValue(inputs.imprint),
        domesticated: getInputValue(inputs.domesticated)
      };
    });
    const hasInvalidInput = valuesByStat.some(values =>
      Object.values(values).some(value => value === null));
    if (hasInvalidInput) {
      statsError.textContent = '各ポイントは0以上の整数、刷込み率は0～100で入力してください。';
      statDefinitions.forEach((stat, index) => {
        dialog.querySelector(`[data-final-stat="${index}"]`).textContent = '-';
        dialog.querySelector(`[data-level-increase="${index}"]`).textContent = '↑（-）';
      });
      return;
    }

    const multipliers = SERVER_MULTIPLIERS.official;
    statDefinitions.forEach((stat, index) => {
      const [base, wildIncrease, tamedIncrease, tameAdd, tameAffinity] =
        selectedStats.stats[index];
      const values = valuesByStat[index];
      const wildLevels = values.wild + values.mutation;
      const wildValue = base * (1 + wildLevels * wildIncrease * multipliers.wild[index]);
      const imprintMultiplier = index === 1 || index === 2
        ? 1
        : 1 + (values.imprint / 100) * 0.2;
      const baseHealthMultiplier = index === 0
        ? selectedStats.baseHealthMultiplier
        : 1;
      const postTameValue =
        (wildValue * baseHealthMultiplier * imprintMultiplier +
          tameAdd * multipliers.tamedAdd[index]) *
        (1 + tameAffinity * multipliers.tamedAff[index]);
      const oneLevelIncrease =
        postTameValue * tamedIncrease * multipliers.tamed[index];
      const finalValue = postTameValue *
        (1 + values.domesticated * tamedIncrease * multipliers.tamed[index]);
      dialog.querySelector(`[data-final-stat="${index}"]`).textContent =
        formatStatValue(finalValue, index);
      dialog.querySelector(`[data-level-increase="${index}"]`).textContent =
        `↑（${formatStatValue(oneLevelIncrease, index)}）`;
    });
  }

  function renderPeriod() {
    const breedingStats = calcBreedingStats(selectedEntityId);
    const result = dialog.querySelector('[data-period-result]');
    const periodDate = dialog.querySelector('[data-period-date]');
    const exampleResults = Array.from(dialog.querySelectorAll('[data-example-duration]'));
    periodError.textContent = '';
    renderMaturityStageTable(breedingStats);
    if (!breedingStats) {
      periodError.textContent = 'この恐竜の交配・育成時間データがありません。';
      result.textContent = '-';
      periodDate.textContent = '';
      exampleResults.forEach(example => { example.textContent = '-'; });
      dialog.querySelectorAll('[data-example-date]').forEach(exampleDate => {
        exampleDate.textContent = '';
      });
      return;
    }

    const generationSeconds = breedingStats.hatchSec + breedingStats.matureSec;
    const countInput = dialog.querySelector('#breeding-plan-count');
    const count = countInput.valueAsNumber;
    const validCount = Number.isSafeInteger(count) && count >= 1;
    const now = Date.now();
    countInput.setAttribute('aria-invalid', String(!validCount));
    result.textContent = validCount
      ? formatDuration(generationSeconds * count)
      : '交配回数を1以上の整数で入力してください。';
    periodDate.textContent = validCount
      ? `到達予定日: ${formatCompletionDate(generationSeconds * count, now)}`
      : '';
    exampleResults.forEach(example => {
      const exampleCount = Number(example.dataset.exampleDuration);
      example.textContent = formatDuration(generationSeconds * exampleCount);
      dialog.querySelector(`[data-example-date="${exampleCount}"]`).textContent =
        `到達予定日: ${formatCompletionDate(generationSeconds * exampleCount, now)}`;
    });
  }

  function switchTab(tabName) {
    dialog.querySelectorAll('[data-tab]').forEach(button => {
      const active = button.dataset.tab === tabName;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    dialog.querySelectorAll('[data-panel]').forEach(panel => {
      panel.hidden = panel.dataset.panel !== tabName;
    });
  }

  function openPlanner() {
    speciesLabel.textContent = selectedSpecies
      ? `対象: ${selectedSpecies}`
      : '対象の恐竜の種類を選択してください。';
    statsError.textContent = '';
    periodError.textContent = '';
    selectedEntityId = getSelectedEntityId();
    if (selectedEntityId !== previousEntityId) {
      statInputs.forEach(input => {
        input.value = input.dataset.field === 'imprint' ? '100' : '0';
      });
      previousEntityId = selectedEntityId;
    }
    const masterEntry = selectedEntityId ? STATS_MASTER.get(selectedEntityId) : null;
    selectedStats = Array.isArray(masterEntry) && Array.isArray(masterEntry[0]) &&
      masterEntry[0].length === statDefinitions.length &&
      masterEntry[0].every(stat => Array.isArray(stat) && stat.length >= 5) &&
      Number.isFinite(masterEntry[1])
      ? { stats: masterEntry[0], baseHealthMultiplier: masterEntry[1] }
      : null;
    statInputs.forEach(input => { input.disabled = !selectedStats; });

    if (selectedStats) {
      renderBaseStats(selectedStats.stats);
      statsError.textContent = '';
      renderFinalStats();
    } else {
      dialog.querySelector('[data-base-stats]').textContent = '';
      statsError.textContent = selectedSpecies
        ? '選択中の種類のステータスマスターが見つからないか、データ形式が不正です。'
        : 'まず恐竜の種類を選択してください。';
      statDefinitions.forEach((stat, index) => {
        dialog.querySelector(`[data-final-stat="${index}"]`).textContent = '-';
        dialog.querySelector(`[data-level-increase="${index}"]`).textContent = '↑（-）';
      });
    }
    renderPeriod();
    switchTab('stats');
    dialog.showModal();
  }

  dialog.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () => dialog.close());
  });
  dialog.querySelectorAll('[data-tab]').forEach(button => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
  statInputs.forEach(input => input.addEventListener('input', renderFinalStats));
  dialog.querySelector('#breeding-plan-count').addEventListener('input', renderPeriod);
  document.getElementById('open-breeding-plan-btn').addEventListener('click', openPlanner);
})();
