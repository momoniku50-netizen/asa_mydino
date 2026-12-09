const DIFFICULTY_ORDER = ['gamma', 'beta', 'alpha'];
const DIFFICULTY_LABELS = { gamma: 'ガンマ', beta: 'ベータ', alpha: 'アルファ' };
const maps = Array.isArray(window.MAP_MASTER) ? window.MAP_MASTER : [];
const bosses = Array.isArray(window.BOSS_MASTER) ? window.BOSS_MASTER : [];
const categories = window.TEK_ENGRAM_CATEGORY_MASTER?.categories || [];
const levelCapMaster = window.LEVEL_CAP_MASTER;
const survivorId = new URLSearchParams(window.location.search).get('id');
const survivorStatus = document.getElementById('survivor-status');
const detailElement = document.getElementById('survivor-detail');
const bossList = document.getElementById('boss-list');
const engramCategoriesElement = document.getElementById('engram-categories');
const engramSearchInput = document.getElementById('engram-search');
const engramFilterInput = document.getElementById('engram-filter');
const levelCapControls = document.getElementById('level-cap-controls');
const detailTabs = document.querySelectorAll('[data-detail-tab]');
const tribeInfo = document.getElementById('survivor-tribe-info');
const memoInput = document.getElementById('survivor-memo-input');
const bossDialog = document.getElementById('engram-boss-dialog');
let survivor = null;
let tribes = [];
let loadedSurvivors = [];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function setStatus(message, isError = false) {
  survivorStatus.textContent = message;
  survivorStatus.classList.toggle('is-error', isError);
}

function getMapName(mapId) {
  return maps.find(map => map.id === mapId)?.nameJa || `未登録のマップ (${mapId})`;
}

function getServerLocation(serverId) {
  const server = servers.find(item => item.id === serverId);
  return server ? `${getMapName(server.mapId)} / サーバー ${server.serverNumber}` : '転送中・行き先未設定';
}

let servers = [];

function renderBossList() {
  const orderedMaps = maps.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  bossList.innerHTML = orderedMaps.map(map => {
    const mapBosses = bosses.filter(boss => boss.mapId === map.id);
    if (!mapBosses.length) return '';
    const rows = mapBosses.map(boss => {
      const currentLevel = survivor.bossClearances[boss.id] || '';
      const options = DIFFICULTY_ORDER.map(level =>
        `<option value="${level}"${currentLevel === level ? ' selected' : ''}>${DIFFICULTY_LABELS[level]}</option>`
      ).join('');
      return `
        <div class="boss-row">
          <div class="boss-row-name">
            <span>${escapeHtml(boss.name)}</span>
            ${boss.isAscension ? '<small class="ascension-badge">レベル上限解放</small>' : ''}
          </div>
          <select data-boss-id="${escapeHtml(boss.id)}" aria-label="${escapeHtml(boss.name)}のクリア難易度">
            <option value=""${currentLevel ? '' : ' selected'}>未クリア</option>${options}
          </select>
        </div>`;
    }).join('');
    return `
      <details class="boss-map-group"${mapBosses.some(boss => survivor.bossClearances[boss.id]) ? ' open' : ''}>
        <summary><span>${escapeHtml(map.nameJa)}</span><small>${mapBosses.length}体</small></summary>
        <div class="boss-map-rows">${rows}</div>
      </details>`;
  }).join('');
}

function getUnlockedEngrams() {
  const unlocked = new Set();
  bosses.forEach(boss => {
    const clearedLevel = survivor.bossClearances[boss.id];
    const highestRank = DIFFICULTY_ORDER.indexOf(clearedLevel);
    if (highestRank < 0) return;
    DIFFICULTY_ORDER.slice(0, highestRank + 1).forEach(level => {
      (boss.unlockedEngrams[level] || []).forEach(name => {
        unlocked.add(name);
      });
    });
  });
  return unlocked;
}

function showUnlockingBosses(engramName) {
  const availableFrom = bosses.flatMap(boss =>
    DIFFICULTY_ORDER.filter(level => (boss.unlockedEngrams[level] || []).includes(engramName))
      .map(level => {
        const clearedRank = DIFFICULTY_ORDER.indexOf(survivor.bossClearances[boss.id]);
        const alreadyUnlocked = clearedRank >= DIFFICULTY_ORDER.indexOf(level);
        return {
          bossName: boss.name,
          mapName: getMapName(boss.mapId),
          difficultyId: level,
          difficulty: DIFFICULTY_LABELS[level],
          alreadyUnlocked
        };
      }));
  document.getElementById('engram-boss-name').textContent = engramName;
  document.getElementById('engram-boss-list').innerHTML = availableFrom.length
    ? availableFrom.map(item => `
      <div class="engram-boss-row">
        <span>${escapeHtml(item.mapName)} / ${escapeHtml(item.bossName)}</span>
        <strong class="difficulty-badge difficulty-${item.difficultyId}">${escapeHtml(item.difficulty)}</strong>
        <small class="${item.alreadyUnlocked ? 'is-unlocked' : ''}">${item.alreadyUnlocked ? '解放済み' : '未解放'}</small>
      </div>`).join('')
    : '<p class="survivor-list-empty">このエングラムを解放するボスは登録されていません。</p>';
  bossDialog.showModal();
}

function renderLevelCap() {
  const controls = levelCapMaster.bonuses.map(bonus => {
    const value = survivor.levelUnlocks[bonus.id];
    if (bonus.type === 'toggle') {
      return `
        <label class="level-unlock-item">
          <span>${escapeHtml(bonus.name)} <strong>+${bonus.bonus}</strong></span>
          <input type="checkbox" data-level-unlock="${escapeHtml(bonus.id)}"${value ? ' checked' : ''}>
        </label>`;
    }
    const options = ['<option value="0">未育成</option>'];
    for (let level = bonus.min; level <= bonus.max; level += 1) {
      options.push(`<option value="${level}"${value === level ? ' selected' : ''}>育成レベル ${level}（+${level}）</option>`);
    }
    return `
      <label class="level-unlock-item">
        <span>${escapeHtml(bonus.name)}</span>
        <select data-level-unlock="${escapeHtml(bonus.id)}">${options.join('')}</select>
      </label>`;
  }).join('');
  levelCapControls.innerHTML = controls;

  const breakdown = SurvivorLevelCap.getBonusBreakdown(survivor);
  document.getElementById('level-cap-breakdown').textContent =
    `基本 ${breakdown.baseLevel} + ボス ${breakdown.bossBonus} + 記録・ちびペット ${breakdown.unlockBonus} = 上限 ${breakdown.maximumLevel}`;
}

function renderSurvivorLevel() {
  document.getElementById('survivor-current-level').textContent = survivor.currentLevel;
  document.getElementById('survivor-maximum-level').textContent = SurvivorLevelCap.calculate(survivor);
}

function renderTribe() {
  tribeInfo.replaceChildren();
  const memberTribes = tribes.filter(item => survivor.tribeIds.includes(item.id));
  if (!memberTribes.length) {
    tribeInfo.textContent = '所属しているトライブはありません。';
    return;
  }
  const mapIds = [...new Set(memberTribes.map(tribe =>
    servers.find(server => server.id === tribe.serverId).mapId))];
  mapIds.sort((a, b) => {
    const orderA = maps.find(map => map.id === a)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
    const orderB = maps.find(map => map.id === b)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
    return orderA - orderB || getMapName(a).localeCompare(getMapName(b), 'ja');
  });

  mapIds.forEach(mapId => {
    const mapSection = document.createElement('section');
    mapSection.className = 'survivor-tribe-map';
    const mapHeading = document.createElement('h3');
    mapHeading.textContent = getMapName(mapId);
    mapSection.append(mapHeading);

    const serverList = document.createElement('div');
    serverList.className = 'survivor-tribe-server-list';
    const mapServers = servers.filter(server => server.mapId === mapId &&
      memberTribes.some(tribe => tribe.serverId === server.id));
    mapServers.sort((a, b) =>
      a.serverNumber.localeCompare(b.serverNumber, 'ja', { numeric: true }));

    mapServers.forEach(server => {
      const serverSection = document.createElement('section');
      serverSection.className = 'survivor-tribe-server';
      const serverHeading = document.createElement('h4');
      serverHeading.textContent = `サーバー ${server.serverNumber}`;
      serverSection.append(serverHeading);

      const tribeList = document.createElement('ul');
      tribeList.className = 'survivor-tribe-list';
      memberTribes.filter(tribe => tribe.serverId === server.id).forEach(tribe => {
        const tribeItem = document.createElement('li');
        tribeItem.textContent = tribe.name;
        tribeList.append(tribeItem);
      });
      serverSection.append(tribeList);
      serverList.append(serverSection);
    });

    mapSection.append(serverList);
    tribeInfo.append(mapSection);
  });
}

function updateDetailTab(activeTab) {
  detailTabs.forEach(button => {
    const selected = button.dataset.detailTab === activeTab;
    button.setAttribute('aria-selected', String(selected));
    button.classList.toggle('is-active', selected);
  });
  document.querySelectorAll('[id^="detail-panel-"]').forEach(panel => {
    panel.hidden = panel.id !== `detail-panel-${activeTab}`;
  });
}

function renderEngrams() {
  const unlocked = getUnlockedEngrams();
  const allItems = [...new Set(categories.flatMap(category => category.items))];
  document.getElementById('engram-count').textContent =
    `解放済み ${allItems.filter(item => unlocked.has(item)).length} / ${allItems.length}`;
  const query = engramSearchInput.value.trim().toLocaleLowerCase('ja');
  const filter = engramFilterInput.value;
  let visibleItemCount = 0;
  const html = categories.map(category => {
    const items = category.items.filter(name => {
      const isUnlocked = unlocked.has(name);
      if (filter === 'unlocked' && !isUnlocked) return false;
      if (filter === 'locked' && isUnlocked) return false;
      return !query || name.toLocaleLowerCase('ja').includes(query);
    });
    if (!items.length) return '';
    visibleItemCount += items.length;
    const categoryUnlocked = category.items.filter(item => unlocked.has(item)).length;
    const shouldOpen = Boolean(query) || filter !== 'all' || categoryUnlocked > 0;
    const itemHtml = items.map(name => {
      const isUnlocked = unlocked.has(name);
      return `
        <li>
          <button type="button" class="engram-item-button${isUnlocked ? ' is-unlocked' : ''}" data-engram-name="${escapeHtml(name)}">
            <span>${escapeHtml(name)}</span>
            <strong class="engram-state">${isUnlocked ? '解放済み' : '未解放'}</strong>
          </button>
        </li>`;
    }).join('');
    return `
      <details class="engram-category"${shouldOpen ? ' open' : ''}>
        <summary><span>${escapeHtml(category.name)}</span><small>${categoryUnlocked} / ${category.items.length}</small></summary>
        <ul>${itemHtml}</ul>
      </details>`;
  }).join('');
  engramCategoriesElement.innerHTML = visibleItemCount
    ? html
    : '<p class="survivor-list-empty">条件に一致するエングラムはありません。</p>';
}

function render() {
  document.getElementById('survivor-detail-name').textContent = survivor.name;
  document.title = `${survivor.name} - サバイバー詳細 - ASA`;
  document.getElementById('survivor-detail-location').textContent = getServerLocation(survivor.serverId);
  renderSurvivorLevel();
  renderTribe();
  memoInput.value = survivor.memo;
  detailElement.hidden = false;
  renderBossList();
  renderLevelCap();
  renderEngrams();
}

bossList.addEventListener('change', event => {
  const select = event.target.closest('[data-boss-id]');
  if (!select) return;
  const clearances = { ...survivor.bossClearances };
  if (select.value) clearances[select.dataset.bossId] = select.value;
  else delete clearances[select.dataset.bossId];
  const updated = { ...survivor, bossClearances: clearances };
  const updatedSurvivors = loadedSurvivors.map(item => item.id === survivor.id ? updated : item);
  try {
    SurvivorData.saveSurvivors(updatedSurvivors);
    survivor = updated;
    loadedSurvivors = updatedSurvivors;
    setStatus('ボス攻略状況を保存しました。');
    renderBossList();
    renderSurvivorLevel();
    renderLevelCap();
    renderEngrams();
  } catch (error) {
    setStatus(`ボス攻略状況を保存できませんでした: ${error.message}`, true);
    renderBossList();
  }
});

levelCapControls.addEventListener('change', event => {
  const input = event.target.closest('[data-level-unlock]');
  if (!input) return;
  const bonus = levelCapMaster.bonuses.find(item => item.id === input.dataset.levelUnlock);
  if (!bonus) return;
  const value = bonus.type === 'toggle' ? input.checked : Number(input.value);
  const levelUnlocks = { ...survivor.levelUnlocks, [bonus.id]: value };
  const updated = { ...survivor, levelUnlocks };
  const updatedSurvivors = loadedSurvivors.map(item => item.id === survivor.id ? updated : item);
  try {
    SurvivorData.saveSurvivors(updatedSurvivors);
    survivor = updated;
    loadedSurvivors = updatedSurvivors;
    setStatus('レベル上限解放状況を保存しました。');
    renderSurvivorLevel();
    renderLevelCap();
  } catch (error) {
    setStatus(`レベル上限解放状況を保存できませんでした: ${error.message}`, true);
    renderLevelCap();
  }
});

engramCategoriesElement.addEventListener('click', event => {
  const button = event.target.closest('[data-engram-name]');
  if (button) showUnlockingBosses(button.dataset.engramName);
});
engramSearchInput.addEventListener('input', renderEngrams);
engramFilterInput.addEventListener('change', renderEngrams);
document.getElementById('close-engram-boss-dialog').addEventListener('click', () => bossDialog.close());

detailTabs.forEach(button => {
  button.addEventListener('click', () => updateDetailTab(button.dataset.detailTab));
});

document.getElementById('save-survivor-memo-btn').addEventListener('click', () => {
  const updated = { ...survivor, memo: memoInput.value };
  const updatedSurvivors = loadedSurvivors.map(item => item.id === survivor.id ? updated : item);
  try {
    SurvivorData.saveSurvivors(updatedSurvivors);
    survivor = updated;
    loadedSurvivors = updatedSurvivors;
    setStatus('メモを保存しました。');
  } catch (error) {
    setStatus(`メモを保存できませんでした: ${error.message}`, true);
  }
});

updateDetailTab('bosses');
try {
  const data = SurvivorData.load();
  servers = data.servers;
  tribes = data.tribes;
  loadedSurvivors = data.survivors;
  survivor = loadedSurvivors.find(item => item.id === survivorId) || null;
  if (!survivor) {
    setStatus('サバイバーが見つかりません。管理画面から選択してください。', true);
  } else {
    render();
  }
} catch (error) {
  setStatus(`サバイバーデータを読み込めませんでした: ${error.message}`, true);
  console.error('サバイバーデータを読み込めませんでした。', error);
}
