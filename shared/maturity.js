const GROWTH_CALENDAR_STORAGE_KEY = 'asa_dino_growth_calendar_v1';
let growthMultipliersByDate = {};
let growthCalendarLoadError = '';

function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function dateKeyForTimestamp(timestamp) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getDefaultGrowthMultiplierForDate(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const weekday = new Date(year, month - 1, day).getDay();
  return weekday === 0 || weekday === 1 || weekday === 6 ? 2 : 1;
}

function loadGrowthMultipliers() {
  const saved = localStorage.getItem(GROWTH_CALENDAR_STORAGE_KEY);
  if (!saved) return {};
  const parsed = JSON.parse(saved);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('成長倍率カレンダーの保存データが不正です。');
  }
  const entries = Object.entries(parsed);
  if (entries.some(([date, multiplier]) =>
    !isValidDateKey(date) || typeof multiplier !== 'number' ||
    !Number.isFinite(multiplier) || multiplier < 0
  )) {
    throw new Error('成長倍率カレンダーに不正な日付または倍率があります。');
  }
  return parsed;
}

try {
  growthMultipliersByDate = loadGrowthMultipliers();
} catch (error) {
  growthCalendarLoadError = `成長倍率カレンダーを読み込めませんでした: ${error.message}`;
  console.error('成長倍率カレンダーを読み込めませんでした。', error);
}

function getGrowthMultiplier(timestamp) {
  const dateKey = dateKeyForTimestamp(timestamp);
  const multiplier = growthMultipliersByDate[dateKey];
  return multiplier === undefined
    ? getDefaultGrowthMultiplierForDate(dateKey)
    : multiplier;
}

function getMaturityProgressBetween(start, end) {
  let cursor = start;
  let progressSeconds = 0;
  while (cursor < end) {
    const date = new Date(cursor);
    const nextDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
    const intervalEnd = Math.min(end, nextDay);
    progressSeconds += ((intervalEnd - cursor) / 1000) * getGrowthMultiplier(cursor);
    cursor = intervalEnd;
  }
  return progressSeconds;
}

function estimateMaturityTimestamp(start, remainingProgressSeconds) {
  let cursor = start;
  let remaining = remainingProgressSeconds;
  const deadline = start + 100 * 366 * 24 * 60 * 60 * 1000;
  while (remaining > 0 && cursor < deadline) {
    const date = new Date(cursor);
    const nextDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
    const intervalSeconds = (nextDay - cursor) / 1000;
    const multiplier = getGrowthMultiplier(cursor);
    if (multiplier > 0) {
      const intervalProgress = intervalSeconds * multiplier;
      if (remaining <= intervalProgress) {
        return cursor + (remaining / multiplier) * 1000;
      }
      remaining -= intervalProgress;
    }
    cursor = nextDay;
  }
  return null;
}

function getDinoEntityId(dino) {
  if (typeof dino.entityId === 'string' && dino.entityId) return dino.entityId;
  return typeof getCreatureEntityIdByName === 'function'
    ? getCreatureEntityIdByName(dino.species)
    : null;
}

function getMaturityEstimate(dino, now = Date.now()) {
  if (typeof dino.babyAge !== 'number' || !Number.isFinite(dino.babyAge) ||
    dino.babyAge < 0 || dino.babyAge > 1) {
    return null;
  }
  const initialAge = dino.babyAge;
  const asOf = Number.isFinite(dino.babyAgeAsOf)
    ? dino.babyAgeAsOf
    : (Number.isFinite(dino.importedAt) ? dino.importedAt : now);
  const stats = typeof calcBreedingStats === 'function'
    ? calcBreedingStats(getDinoEntityId(dino))
    : null;

  if (initialAge >= 1) {
    return {
      currentAge: 1,
      asOf,
      matureSec: stats && Number.isFinite(stats.matureSec) ? stats.matureSec : null,
      estimatedAt: null,
      unavailable: false
    };
  }

  if (!stats || !Number.isFinite(stats.matureSec) || stats.matureSec <= 0) {
    return {
      currentAge: initialAge,
      asOf,
      matureSec: null,
      estimatedAt: null,
      unavailable: true
    };
  }

  if (asOf > now) {
    return {
      currentAge: initialAge,
      asOf,
      matureSec: stats.matureSec,
      estimatedAt: null,
      unavailable: true
    };
  }

  const elapsedProgress = getMaturityProgressBetween(asOf, now);
  const currentAge = Math.min(1, initialAge + elapsedProgress / stats.matureSec);
  const estimatedAt = currentAge >= 1
    ? null
    : estimateMaturityTimestamp(now, (1 - currentAge) * stats.matureSec);

  return {
    currentAge,
    asOf,
    matureSec: stats.matureSec,
    estimatedAt,
    unavailable: estimatedAt === null && currentAge < 1
  };
}

function formatMaturityDuration(seconds) {
  let remaining = Math.max(0, Math.floor(seconds));
  const days = Math.floor(remaining / 86400);
  remaining %= 86400;
  const hours = Math.floor(remaining / 3600);
  remaining %= 3600;
  const minutes = Math.floor(remaining / 60);
  const parts = [];
  if (days) parts.push(`${days}日`);
  if (hours) parts.push(`${hours}時間`);
  if (minutes && parts.length < 2) parts.push(`${minutes}分`);
  return parts.length ? parts.join('') : '1分未満';
}

function formatMaturityDateTime(timestamp) {
  if (!Number.isFinite(timestamp)) return '算出できません';
  return new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(timestamp));
}

function toLocalDateTimeValue(timestamp) {
  const date = new Date(timestamp);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function saveGrowthMultipliers() {
  localStorage.setItem(GROWTH_CALENDAR_STORAGE_KEY, JSON.stringify(growthMultipliersByDate));
}

let growthCalendarDialog;
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = dateKeyForTimestamp(Date.now());

function ensureGrowthCalendarDialog() {
  if (growthCalendarDialog) return;
  growthCalendarDialog = document.createElement('dialog');
  growthCalendarDialog.className = 'growth-calendar-dialog';
  growthCalendarDialog.setAttribute('aria-labelledby', 'growth-calendar-title');
  growthCalendarDialog.innerHTML = `
    <div class="dialog-header">
      <h3 id="growth-calendar-title">成長倍率設定</h3>
      <button type="button" data-calendar-close>✕ 閉じる</button>
    </div>
    <div class="growth-calendar-navigation">
      <button type="button" data-calendar-month="-1" aria-label="前の月">◀</button>
      <strong data-calendar-month-label></strong>
      <button type="button" data-calendar-month="1" aria-label="次の月">▶</button>
    </div>
    <div class="growth-calendar-grid" role="grid" aria-label="成長倍率カレンダー"></div>
    <div class="growth-calendar-editor">
      <label>選択日 <input type="date" data-calendar-date></label>
      <label>成長倍率 <span><input type="number" min="0" step="0.1" value="1" data-calendar-multiplier> 倍</span></label>
      <p>未設定日は月・土・日が2.0倍、それ以外は1.0倍として計算します。</p>
      <p class="growth-calendar-error" role="status" aria-live="polite"></p>
      <div class="growth-calendar-actions">
        <button type="button" data-calendar-reset>標準倍率に戻す</button>
        <button type="button" class="btn-green" data-calendar-save>この日の倍率を保存</button>
      </div>
    </div>`;
  document.body.appendChild(growthCalendarDialog);
  growthCalendarDialog.querySelector('[data-calendar-month="-1"]').addEventListener('click', () => {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
    renderGrowthCalendar();
  });
  growthCalendarDialog.querySelector('[data-calendar-month="1"]').addEventListener('click', () => {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
    renderGrowthCalendar();
  });
  growthCalendarDialog.querySelector('[data-calendar-date]').addEventListener('change', event => {
    if (!isValidDateKey(event.target.value)) return;
    selectedCalendarDate = event.target.value;
    const [year, month] = selectedCalendarDate.split('-').map(Number);
    calendarMonth = new Date(year, month - 1, 1);
    renderGrowthCalendar();
  });
  growthCalendarDialog.querySelector('[data-calendar-save]').addEventListener('click', () => {
    const input = growthCalendarDialog.querySelector('[data-calendar-multiplier]');
    const error = growthCalendarDialog.querySelector('.growth-calendar-error');
    const value = Number(input.value);
    if (!isValidDateKey(selectedCalendarDate) || !Number.isFinite(value) || value < 0 ||
      Math.abs(value * 10 - Math.round(value * 10)) > 1e-8) {
      error.textContent = '日付と、0以上の0.1刻みの倍率を入力してください。';
      return;
    }
    const previousValue = growthMultipliersByDate[selectedCalendarDate];
    if (value === getDefaultGrowthMultiplierForDate(selectedCalendarDate)) {
      delete growthMultipliersByDate[selectedCalendarDate];
    } else {
      growthMultipliersByDate[selectedCalendarDate] = value;
    }
    try {
      saveGrowthMultipliers();
    } catch (saveError) {
      if (previousValue === undefined) delete growthMultipliersByDate[selectedCalendarDate];
      else growthMultipliersByDate[selectedCalendarDate] = previousValue;
      error.textContent = `倍率を保存できませんでした: ${saveError.message}`;
      return;
    }
    growthCalendarLoadError = '';
    refreshCurrentView();
    renderGrowthCalendar();
    error.textContent = `${selectedCalendarDate}を${value.toFixed(1)}倍に設定しました。`;
  });
  growthCalendarDialog.querySelector('[data-calendar-reset]').addEventListener('click', () => {
    const previousValue = growthMultipliersByDate[selectedCalendarDate];
    delete growthMultipliersByDate[selectedCalendarDate];
    try {
      saveGrowthMultipliers();
    } catch (error) {
      if (previousValue !== undefined) growthMultipliersByDate[selectedCalendarDate] = previousValue;
      growthCalendarDialog.querySelector('.growth-calendar-error').textContent =
        `倍率を保存できませんでした: ${error.message}`;
      return;
    }
    growthCalendarLoadError = '';
    refreshCurrentView();
    renderGrowthCalendar();
    growthCalendarDialog.querySelector('.growth-calendar-error').textContent =
      `${selectedCalendarDate}を標準の${getDefaultGrowthMultiplierForDate(selectedCalendarDate).toFixed(1)}倍に戻しました。`;
  });
  growthCalendarDialog.querySelector('[data-calendar-close]').addEventListener('click', () => {
    growthCalendarDialog.close();
  });
}

function renderGrowthCalendar() {
  const grid = growthCalendarDialog.querySelector('.growth-calendar-grid');
  const label = growthCalendarDialog.querySelector('[data-calendar-month-label]');
  const selectedDateInput = growthCalendarDialog.querySelector('[data-calendar-date]');
  const multiplierInput = growthCalendarDialog.querySelector('[data-calendar-multiplier]');
  const error = growthCalendarDialog.querySelector('.growth-calendar-error');
  label.textContent = new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric',
    month: 'long'
  }).format(calendarMonth);
  selectedDateInput.value = selectedCalendarDate;
  multiplierInput.value = (
    growthMultipliersByDate[selectedCalendarDate] ??
    getDefaultGrowthMultiplierForDate(selectedCalendarDate)
  ).toFixed(1);
  error.textContent = growthCalendarLoadError;
  grid.innerHTML = ['月', '火', '水', '木', '金', '土', '日']
    .map(day => `<span class="growth-calendar-weekday" role="columnheader">${day}</span>`)
    .join('');
  const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
  for (let blank = 0; blank < offset; blank++) {
    grid.insertAdjacentHTML('beforeend', '<span class="growth-calendar-blank"></span>');
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const defaultMultiplier = getDefaultGrowthMultiplierForDate(dateKey);
    const configuredMultiplier = growthMultipliersByDate[dateKey];
    const multiplier = configuredMultiplier === undefined
      ? defaultMultiplier
      : configuredMultiplier;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'growth-calendar-day';
    if (dateKey === selectedCalendarDate) button.classList.add('selected');
    button.textContent = String(day);
    button.title = `${dateKey}: ${multiplier.toFixed(1)}倍${configuredMultiplier === undefined ? '（曜日の標準値）' : '（設定済み）'}`;
    if (configuredMultiplier !== undefined || defaultMultiplier !== 1) {
      const badge = document.createElement('small');
      badge.textContent = `${multiplier.toFixed(1)}倍`;
      button.appendChild(badge);
      button.classList.add('has-multiplier');
    }
    button.addEventListener('click', () => {
      selectedCalendarDate = dateKey;
      renderGrowthCalendar();
    });
    grid.appendChild(button);
  }
}

const growthCalendarButton = document.getElementById('set-growth-calendar-btn');
if (growthCalendarButton) {
  growthCalendarButton.addEventListener('click', () => {
    ensureGrowthCalendarDialog();
    const selectedDate = new Date(`${selectedCalendarDate}T00:00:00`);
    calendarMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    renderGrowthCalendar();
    growthCalendarDialog.showModal();
  });
}

let maturityDialog;
let maturityDinoId;

function ensureMaturityDialog() {
  if (maturityDialog) return;
  maturityDialog = document.createElement('dialog');
  maturityDialog.className = 'maturity-dialog';
  maturityDialog.setAttribute('aria-labelledby', 'maturity-dialog-title');
  maturityDialog.innerHTML = `
    <div class="dialog-header">
      <h3 id="maturity-dialog-title"></h3>
      <button type="button" data-maturity-close>✕ 閉じる</button>
    </div>
    <section class="maturity-estimate-summary">
      <p data-maturity-source></p>
      <p data-maturity-current></p>
      <p data-maturity-estimate></p>
      <p class="maturity-note">成長倍率カレンダーに基づく推定です。実際の成長とずれた場合は、確認日時と成熟度を更新してください。</p>
    </section>
    <section class="maturity-reference">
      <h4>種類ごとの育成期間（等倍・基準値）</h4>
      <p>種類ごとの基準時間です。個体ごとの実測値や成長倍率は含みません。</p>
      <table class="maturity-stage-table">
        <thead><tr><th>成長段階</th><th>成熟度</th><th>等倍の所要時間</th></tr></thead>
        <tbody data-maturity-stage-rows></tbody>
      </table>
    </section>
    <details class="maturity-update-details">
      <summary>成熟度を更新</summary>
      <form class="maturity-update-form">
        <label>いつ時点 <input type="datetime-local" name="babyAgeAsOf" required></label>
        <label>成熟度（%） <input type="number" name="babyAgePercent" min="0" max="100" step="0.1" required></label>
        <input type="range" min="0" max="100" step="0.1" aria-label="成熟度スライダー">
        <p class="maturity-error" role="status" aria-live="polite"></p>
        <div class="maturity-actions">
          <button type="submit" class="btn-green">成熟度を保存</button>
        </div>
      </form>
    </details>`;
  document.body.appendChild(maturityDialog);
  const form = maturityDialog.querySelector('form');
  const percentInput = form.elements.namedItem('babyAgePercent');
  const rangeInput = form.querySelector('input[type="range"]');
  percentInput.addEventListener('input', () => { rangeInput.value = percentInput.value; });
  rangeInput.addEventListener('input', () => { percentInput.value = rangeInput.value; });
  maturityDialog.querySelector('[data-maturity-close]').addEventListener('click', () => {
    maturityDialog.close();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const error = form.querySelector('.maturity-error');
    const value = Number(percentInput.value);
    const asOf = new Date(form.elements.namedItem('babyAgeAsOf').value).getTime();
    if (!Number.isFinite(value) || value < 0 || value > 100 ||
      !Number.isFinite(asOf) || asOf > Date.now()) {
      error.textContent = '成熟度は0〜100%、日時は現在までの時刻を入力してください。';
      return;
    }
    const target = dinoList.find(dino => dino.id === maturityDinoId);
    if (!target) {
      error.textContent = '更新対象の恐竜データが見つかりません。';
      return;
    }
    const updatedList = dinoList.map(dino => dino.id === maturityDinoId
      ? { ...dino, babyAge: value / 100, babyAgeAsOf: asOf }
      : dino);
    try {
      saveToStorage(updatedList);
    } catch (saveError) {
      error.textContent = `成熟度を保存できませんでした: ${saveError.message}`;
      return;
    }
    dinoList = updatedList;
    refreshCurrentView();
    openMaturityDialog(maturityDinoId);
  });
}

function openMaturityDialog(dinoId) {
  const dino = dinoList.find(item => item.id === dinoId);
  if (!dino) {
    alert('恐竜データが見つかりません。');
    return;
  }
  ensureMaturityDialog();
  maturityDinoId = dino.id;
  const estimate = getMaturityEstimate(dino);
  const stats = typeof calcBreedingStats === 'function'
    ? calcBreedingStats(getDinoEntityId(dino))
    : null;
  const title = maturityDialog.querySelector('#maturity-dialog-title');
  title.textContent = `${dino.name}（${dino.species}）`;
  const stageRows = maturityDialog.querySelector('[data-maturity-stage-rows]');
  stageRows.replaceChildren();
  const stages = stats
    ? [
      ['幼年期', '0〜10%', stats.babySec],
      ['少年期', '10〜50%', stats.juvenileSec],
      ['青年期', '50〜100%', stats.adolescentSec],
      ['全期間', '0〜100%', stats.matureSec]
    ]
    : [['育成期間データなし', '-', '-']];
  stages.forEach(([stage, maturityRange, duration]) => {
    const row = document.createElement('tr');
    [stage, maturityRange, typeof duration === 'number'
      ? formatMaturityDuration(duration)
      : duration
    ].forEach(value => {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.appendChild(cell);
    });
    stageRows.appendChild(row);
  });
  maturityDialog.querySelector('[data-maturity-source]').textContent =
    `保存している成熟度: ${(dino.babyAge * 100).toFixed(1)}%（${formatMaturityDateTime(estimate.asOf)}時点）`;
  maturityDialog.querySelector('[data-maturity-current]').textContent = estimate.currentAge >= 1
    ? '現在の推定成熟度: 100%（成体）'
    : `現在の推定成熟度: ${(estimate.currentAge * 100).toFixed(1)}%`;
  const estimateText = maturityDialog.querySelector('[data-maturity-estimate]');
  if (estimate.currentAge >= 1) {
    estimateText.textContent = '成体になる予定日時: 成体になっている推定です。';
  } else if (estimate.estimatedAt) {
    estimateText.textContent =
      `成体になる予定日時: ${formatMaturityDateTime(estimate.estimatedAt)}（推定） / 残り約${formatMaturityDuration((estimate.estimatedAt - Date.now()) / 1000)}`;
  } else {
    estimateText.textContent = '成体になる日時を算出できません。種類の育成時間または倍率設定を確認してください。';
  }
  const form = maturityDialog.querySelector('form');
  form.elements.namedItem('babyAgeAsOf').value = toLocalDateTimeValue(Date.now());
  form.elements.namedItem('babyAgePercent').value = (estimate.currentAge * 100).toFixed(1);
  form.querySelector('input[type="range"]').value = (estimate.currentAge * 100).toFixed(1);
  form.querySelector('.maturity-error').textContent = '';
  if (maturityDialog.open) maturityDialog.close();
  maturityDialog.showModal();
}

window.openMaturityDialog = openMaturityDialog;
window.addEventListener('focus', () => {
  if (typeof refreshCurrentView === 'function') refreshCurrentView();
});
if (typeof window.setInterval === 'function') {
  window.setInterval(() => {
    if (document.visibilityState === 'visible' && typeof refreshCurrentView === 'function') {
      refreshCurrentView();
    }
  }, 60000);
}
