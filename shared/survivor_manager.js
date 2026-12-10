const maps = Array.isArray(window.MAP_MASTER) ? window.MAP_MASTER : [];
const serversElement = document.getElementById('server-groups');
const tribeGroupsElement = document.getElementById('tribe-groups');
const survivorRoster = document.getElementById('survivor-roster');
const survivorRosterArea = document.querySelector('.survivor-roster-area');
const survivorDirectory = document.getElementById('survivor-directory');
const survivorRosterTitle = document.getElementById('survivor-roster-title');
const survivorRosterDescription = document.getElementById('survivor-roster-description');
const survivorStatus = document.getElementById('survivor-status');
const survivorFormDialog = document.getElementById('survivor-form-dialog');
const survivorForm = document.getElementById('survivor-form');
const survivorFormTitle = document.getElementById('survivor-form-title');
const survivorFormError = document.getElementById('survivor-form-error');
const serverFormDialog = document.getElementById('server-form-dialog');
const serverForm = document.getElementById('server-form');
const serverFormError = document.getElementById('server-form-error');
const serverMemberDialog = document.getElementById('server-member-dialog');
const serverMemberForm = document.getElementById('server-member-form');
const serverMemberSelect = document.getElementById('server-member-survivor');
const serverMemberError = document.getElementById('server-member-error');
const survivorNameInput = document.getElementById('survivor-name');
const survivorCurrentLevelInput = document.getElementById('survivor-current-level');
const survivorMaxLevelLabel = document.getElementById('survivor-max-level');
const survivorServerInput = document.getElementById('survivor-server');
const survivorMemoInput = document.getElementById('survivor-memo');
const serverMapInput = document.getElementById('server-map');
const serverNumberInput = document.getElementById('server-number');
const tribeFormDialog = document.getElementById('tribe-form-dialog');
const tribeForm = document.getElementById('tribe-form');
const tribeFormTitle = document.getElementById('tribe-form-title');
const tribeFormError = document.getElementById('tribe-form-error');
const tribeServerInput = document.getElementById('tribe-server');
const tribeNameInput = document.getElementById('tribe-name');
const tribeMemberDialog = document.getElementById('tribe-member-dialog');
const tribeMemberForm = document.getElementById('tribe-member-form');
const tribeMemberSelect = document.getElementById('tribe-member-survivor');
const tribeMemberError = document.getElementById('tribe-member-error');
const survivorDeleteButton = document.getElementById('delete-survivor-btn');
const addSurvivorButton = document.getElementById('add-survivor-btn');
const addServerButton = document.getElementById('add-server-btn');
const addTribeButton = document.getElementById('add-tribe-btn');
const exportDataButton = document.getElementById('export-survivor-data-btn');
const importDataButton = document.getElementById('import-survivor-data-btn');
const importDataInput = document.getElementById('import-survivor-data-input');

let servers = [];
let survivors = [];
let tribes = [];
let editingSurvivorId = null;
let editingServerId = null;
let editingTribeId = null;
let draggedSurvivorId = null;
let addingMemberTribeId = null;
let addingMemberServerId = null;
let touchDragState = null;
let activeView = 'map';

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

function makeSurvivorCard(
  survivor,
  showLocation = true,
  tribeId = null,
  allowTransfer = false,
  allowDelete = false
) {
  const server = servers.find(item => item.id === survivor.serverId);
  const location = server
    ? `${getMapName(server.mapId)} / サーバー ${server.serverNumber}`
    : '転送中・行き先未設定';
  return `
    <article class="survivor-card" draggable="true" data-survivor-id="${escapeHtml(survivor.id)}">
      <strong class="survivor-card-name">${escapeHtml(survivor.name)}</strong>
      ${showLocation ? `<span class="survivor-card-location">${escapeHtml(location)}</span>` : ''}
      <div class="survivor-card-actions">
        <button type="button" data-action="edit" data-survivor-id="${escapeHtml(survivor.id)}">編集</button>
        ${allowTransfer ? `<button class="survivor-transfer-button" type="button" data-action="transfer" data-survivor-id="${escapeHtml(survivor.id)}">転送</button>` : ''}
        ${tribeId ? `<button type="button" data-action="remove-tribe-member" data-survivor-id="${escapeHtml(survivor.id)}" data-tribe-id="${escapeHtml(tribeId)}">脱退</button>` : ''}
        ${allowDelete ? `<button class="survivor-card-delete-button" type="button" data-action="delete-survivor" data-survivor-id="${escapeHtml(survivor.id)}">削除</button>` : ''}
        <a class="survivor-detail-link" href="survivor-details.html?id=${encodeURIComponent(survivor.id)}">詳細</a>
      </div>
    </article>`;
}

function renderSurvivorDirectory() {
  survivorDirectory.innerHTML = survivors.length
    ? survivors.map(survivor => makeSurvivorCard(survivor, true, null, false, true)).join('')
    : '<p class="survivor-list-empty">登録したサバイバーはありません。</p>';
}

function renderRoster() {
  const mapView = activeView === 'map';
  const rosterSurvivors = mapView
    ? survivors.filter(survivor => !survivor.serverId)
    : survivors;
  survivorRosterTitle.textContent = mapView ? '転送中・行先未設定' : '登録済みサバイバー';
  survivorRosterDescription.textContent = mapView
    ? 'サーバーに現在いないサバイバーです。サーバーへドラッグすると配置できます。サーバーからここへドラッグすると転送中になります。'
    : '登録済みのサバイバーです。トライブへ追加すると、ほかのトライブへの所属を維持したまま所属できます。';
  survivorRosterArea.toggleAttribute('data-drop-unassigned', mapView);
  survivorRoster.innerHTML = rosterSurvivors.length
    ? rosterSurvivors.map(survivor => makeSurvivorCard(survivor, false)).join('')
    : `<p class="survivor-list-empty">${mapView
      ? '転送中のサバイバーはいません。'
      : '登録したサバイバーはありません。'}</p>`;
}

function render() {
  renderRoster();
  renderSurvivorDirectory();
  const orderedMaps = maps.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const groups = orderedMaps.map(map => {
    const mapServers = servers.filter(server => server.mapId === map.id)
      .sort((a, b) => a.serverNumber.localeCompare(b.serverNumber, 'ja', { numeric: true }));
    if (!mapServers.length) return '';
    const serverCards = mapServers.map(server => {
      const residents = survivors.filter(survivor => survivor.serverId === server.id);
      return `
        <section class="server-card" data-drop-server-id="${escapeHtml(server.id)}">
          <div class="server-heading">
            <h3>サーバー ${escapeHtml(server.serverNumber)}</h3>
            <div class="server-heading-actions">
              <button class="server-add-member-button" type="button" data-action="add-server-member" data-server-id="${escapeHtml(server.id)}"${residents.length || !survivors.some(survivor => !survivor.serverId) ? ' disabled' : ''}>サバイバー追加</button>
              <button class="server-edit-button" type="button" data-action="edit-server" data-server-id="${escapeHtml(server.id)}" aria-label="${escapeHtml(map.nameJa)} サーバー ${escapeHtml(server.serverNumber)}を編集">編集</button>
              <button class="server-delete-button" type="button" data-action="delete-server" data-server-id="${escapeHtml(server.id)}" aria-label="${escapeHtml(map.nameJa)} サーバー ${escapeHtml(server.serverNumber)}を削除">削除</button>
            </div>
          </div>
          <div class="server-survivors">
            ${residents.length
              ? residents.map(survivor => makeSurvivorCard(survivor, false, null, true)).join('')
              : '<p class="server-empty">ここにサバイバーをドラッグ</p>'}
          </div>
        </section>`;
    }).join('');
    return `
      <section class="map-group">
        <h2>${escapeHtml(map.nameJa)}</h2>
        <div class="server-grid">${serverCards}</div>
      </section>`;
  }).join('');
  serversElement.innerHTML = groups || '<p class="survivor-empty">「サーバーを追加」からマップとサーバー番号を登録してください。</p>';

  const tribeGroups = orderedMaps.map(map => {
    const mapServers = servers.filter(server => server.mapId === map.id)
      .sort((a, b) => a.serverNumber.localeCompare(b.serverNumber, 'ja', { numeric: true }));
    if (!mapServers.length) return '';
    const serverCards = mapServers.map(server => {
      const serverTribes = tribes.filter(tribe => tribe.serverId === server.id);
      if (!serverTribes.length) return '';
      const tribeCards = serverTribes.map(tribe => {
        const members = survivors.filter(survivor => survivor.tribeIds.includes(tribe.id));
        const availableSurvivorCount = survivors.filter(survivor =>
          !survivor.tribeIds.includes(tribe.id)).length;
        return `
          <section class="tribe-card" data-drop-tribe-id="${escapeHtml(tribe.id)}">
            <div class="tribe-heading">
              <h4>${escapeHtml(tribe.name)}</h4>
              <div class="tribe-heading-actions">
                <button class="tribe-add-member-button" type="button" data-action="add-tribe-member" data-tribe-id="${escapeHtml(tribe.id)}"${availableSurvivorCount ? '' : ' disabled'}>＋ サバイバー追加</button>
                <button type="button" data-action="edit-tribe" data-tribe-id="${escapeHtml(tribe.id)}">編集</button>
                <button class="tribe-delete-button" type="button" data-action="delete-tribe" data-tribe-id="${escapeHtml(tribe.id)}">削除</button>
              </div>
            </div>
            <div class="tribe-members">
              ${members.length
                ? members.map(survivor => makeSurvivorCard(survivor, false, tribe.id)).join('')
                : '<p class="server-empty">サバイバーをここにドラッグ</p>'}
            </div>
          </section>`;
      }).join('');
      return `
        <section class="tribe-server">
          <h3>サーバー ${escapeHtml(server.serverNumber)}</h3>
          <div class="tribe-grid">${tribeCards}</div>
        </section>`;
    }).join('');
    if (!serverCards) return '';
    return `
      <section class="map-group">
        <h2>${escapeHtml(map.nameJa)}</h2>
        <div class="tribe-server-list">${serverCards}</div>
      </section>`;
  }).join('');
  tribeGroupsElement.innerHTML = tribeGroups ||
    '<p class="survivor-empty">トライブを追加すると、所属サバイバーをここで確認できます。</p>';
  updateActiveView();
}

function updateActiveView() {
  const mapView = activeView === 'map';
  const tribeView = activeView === 'tribe';
  const survivorView = activeView === 'survivors';
  document.getElementById('survivors-view').hidden = !survivorView;
  document.getElementById('map-view').hidden = !mapView;
  document.getElementById('tribe-view').hidden = !tribeView;
  survivorRosterArea.hidden = survivorView;
  document.getElementById('survivors-tab').setAttribute('aria-selected', String(survivorView));
  document.getElementById('map-tab').setAttribute('aria-selected', String(mapView));
  document.getElementById('tribe-tab').setAttribute('aria-selected', String(tribeView));
  document.getElementById('survivors-tab').classList.toggle('is-active', survivorView);
  document.getElementById('map-tab').classList.toggle('is-active', mapView);
  document.getElementById('tribe-tab').classList.toggle('is-active', tribeView);
  addServerButton.hidden = !mapView;
  addSurvivorButton.hidden = tribeView;
  addTribeButton.hidden = !tribeView;
  addTribeButton.disabled = !servers.length;
}

function populateServerOptions(selectedId = null, excludedSurvivorId = null) {
  const orderedMaps = maps.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const groups = orderedMaps.map(map => {
    const options = servers.filter(server => server.mapId === map.id &&
      (server.id === selectedId || !survivors.some(survivor =>
        survivor.id !== excludedSurvivorId && survivor.serverId === server.id)))
      .sort((a, b) => a.serverNumber.localeCompare(b.serverNumber, 'ja', { numeric: true }))
      .map(server => `<option value="${escapeHtml(server.id)}">サーバー ${escapeHtml(server.serverNumber)}</option>`)
      .join('');
    return options ? `<optgroup label="${escapeHtml(map.nameJa)}">${options}</optgroup>` : '';
  }).join('');
  survivorServerInput.innerHTML = `<option value="">転送中・行き先未設定</option>${groups}`;
  survivorServerInput.value = selectedId || '';
}

function populateTribeServerOptions(selectedServerId = null) {
  const options = maps.slice().sort((a, b) => a.sortOrder - b.sortOrder).flatMap(map =>
    servers.filter(server => server.mapId === map.id)
      .sort((a, b) => a.serverNumber.localeCompare(b.serverNumber, 'ja', { numeric: true }))
      .map(server => `<option value="${escapeHtml(server.id)}">${escapeHtml(map.nameJa)} / サーバー ${escapeHtml(server.serverNumber)}</option>`)
  ).join('');
  tribeServerInput.innerHTML = options;
  tribeServerInput.value = selectedServerId || tribeServerInput.options[0]?.value || '';
}

function openSurvivorForm(survivor = null) {
  editingSurvivorId = survivor?.id || null;
  survivorForm.reset();
  survivorFormError.textContent = '';
  survivorFormTitle.textContent = survivor ? 'サバイバー情報を編集' : 'サバイバーを登録';
  survivorNameInput.value = survivor?.name || '';
  survivorCurrentLevelInput.value = survivor?.currentLevel ?? 1;
  survivorMemoInput.value = survivor?.memo || '';
  const levelState = survivor || {
    bossClearances: {},
    levelUnlocks: SurvivorLevelCap.getDefaultUnlocks()
  };
  survivorMaxLevelLabel.textContent = `上限レベル: ${SurvivorLevelCap.calculate(levelState)}`;
  populateServerOptions(survivor?.serverId || null, survivor?.id || null);
  survivorDeleteButton.hidden = !survivor;
  survivorFormDialog.showModal();
  survivorNameInput.focus();
}

function openServerForm(server = null) {
  editingServerId = server?.id || null;
  serverForm.reset();
  serverFormError.textContent = '';
  document.getElementById('server-form-title').textContent = server ? 'サーバー番号を編集' : 'サーバーを追加';
  document.getElementById('server-form-submit-btn').textContent = server ? '保存' : '追加';
  serverMapInput.disabled = Boolean(server);
  serverMapInput.value = server?.mapId || maps[0]?.id || '';
  serverNumberInput.value = server?.serverNumber || '';
  serverFormDialog.showModal();
  serverNumberInput.focus();
}

function openTribeForm(tribe = null) {
  editingTribeId = tribe?.id || null;
  tribeForm.reset();
  tribeFormError.textContent = '';
  tribeFormTitle.textContent = tribe ? 'トライブ名を編集' : 'トライブ追加';
  document.getElementById('tribe-form-submit-btn').textContent = tribe ? '保存' : '追加';
  populateTribeServerOptions(tribe?.serverId || null);
  tribeServerInput.disabled = Boolean(tribe);
  tribeNameInput.value = tribe?.name || '';
  tribeFormDialog.showModal();
  tribeNameInput.focus();
}

function openTribeMemberDialog(tribeId) {
  const tribe = tribes.find(item => item.id === tribeId);
  if (!tribe) return;
  addingMemberTribeId = tribe.id;
  tribeMemberForm.reset();
  tribeMemberError.textContent = '';
  document.getElementById('tribe-member-title').textContent = `「${tribe.name}」にサバイバー追加`;
  const availableSurvivors = survivors.filter(survivor =>
    !survivor.tribeIds.includes(tribe.id));
  tribeMemberSelect.innerHTML = availableSurvivors.map(survivor => {
    const server = servers.find(item => item.id === survivor.serverId);
    const location = server
      ? `${getMapName(server.mapId)} / サーバー ${server.serverNumber}`
      : '転送中・行先未設定';
    return `<option value="${escapeHtml(survivor.id)}">${escapeHtml(survivor.name)}（${escapeHtml(location)}）</option>`;
  }).join('');
  const submitButton = document.getElementById('tribe-member-submit-btn');
  submitButton.disabled = !availableSurvivors.length;
  if (!availableSurvivors.length) {
    tribeMemberError.textContent = '追加できるサバイバーはいません。';
  }
  tribeMemberDialog.showModal();
  if (availableSurvivors.length) tribeMemberSelect.focus();
}

function openServerMemberDialog(serverId) {
  const server = servers.find(item => item.id === serverId);
  if (!server) return;
  addingMemberServerId = server.id;
  serverMemberForm.reset();
  serverMemberError.textContent = '';
  document.getElementById('server-member-title').textContent =
    `${getMapName(server.mapId)} / サーバー ${server.serverNumber}に追加`;
  const availableSurvivors = survivors.filter(survivor => !survivor.serverId);
  serverMemberSelect.innerHTML = availableSurvivors.map(survivor =>
    `<option value="${escapeHtml(survivor.id)}">${escapeHtml(survivor.name)}</option>`
  ).join('');
  const submitButton = document.getElementById('server-member-submit-btn');
  submitButton.disabled = !availableSurvivors.length ||
    survivors.some(survivor => survivor.serverId === server.id);
  if (!availableSurvivors.length) {
    serverMemberError.textContent = '転送中エリアに追加できるサバイバーはいません。';
  } else if (submitButton.disabled) {
    serverMemberError.textContent = 'このサーバーにはすでにサバイバーがいます。';
  }
  serverMemberDialog.showModal();
  if (availableSurvivors.length && !submitButton.disabled) serverMemberSelect.focus();
}

function setSurvivorLocation(survivorId, serverId) {
  const movingSurvivor = survivors.find(survivor => survivor.id === survivorId);
  if (!movingSurvivor) return false;
  if (serverId && !servers.some(server => server.id === serverId)) return false;
  if (serverId && survivors.some(survivor =>
    survivor.id !== survivorId && survivor.serverId === serverId)) {
    setStatus('このサーバーにはすでにサバイバーがいます。先に転送中にしてください。', true);
    return false;
  }
  const updated = survivors.map(survivor =>
    survivor.id === survivorId ? { ...survivor, serverId: serverId || null } : survivor);
  try {
    SurvivorData.saveSurvivors(updated);
    survivors = updated;
    render();
    setStatus(serverId ? 'サバイバーを移動しました。' : 'サバイバーを転送中にしました。');
    return true;
  } catch (error) {
    setStatus(`サバイバーの場所を保存できませんでした: ${error.message}`, true);
    return false;
  }
}

function deleteServer(serverId) {
  const server = servers.find(item => item.id === serverId);
  if (!server) return;
  const mapName = getMapName(server.mapId);
  const serverTribeIds = new Set(
    tribes.filter(tribe => tribe.serverId === serverId).map(tribe => tribe.id)
  );
  const affectedSurvivorCount = survivors.filter(survivor =>
    survivor.serverId === serverId ||
    survivor.tribeIds.some(tribeId => serverTribeIds.has(tribeId))).length;
  const residentCount = survivors.filter(survivor => survivor.serverId === serverId).length;
  const deletedTribeCount = serverTribeIds.size;
  const message = [
    `${mapName} / サーバー ${server.serverNumber}を削除しますか？`,
    '',
    `このサーバーのトライブ ${deletedTribeCount}件と、その所属情報を削除します。`,
    `このサーバーにいるサバイバー ${residentCount}人の現在地を未設定にします。`,
    `サバイバー ${affectedSurvivorCount}人の登録情報は残します。`
  ].join('\n');
  if (!window.confirm(message)) return;

  try {
    const data = SurvivorData.deleteServer(serverId);
    servers = data.servers;
    tribes = data.tribes;
    survivors = data.survivors;
    render();
    setStatus(`サーバーを削除しました（トライブ ${data.deletedTribeCount}件、影響したサバイバー ${data.affectedSurvivorCount}人）。`);
  } catch (error) {
    setStatus(`サーバーを削除できませんでした: ${error.message}`, true);
  }
}

function deleteTribe(tribeId) {
  const tribe = tribes.find(item => item.id === tribeId);
  if (!tribe) return;
  const server = servers.find(item => item.id === tribe.serverId);
  const memberCount = survivors.filter(survivor => survivor.tribeIds.includes(tribeId)).length;
  const location = server
    ? `${getMapName(server.mapId)} / サーバー ${server.serverNumber}`
    : 'サーバー情報なし';
  if (!window.confirm(
    `${location}のトライブ「${tribe.name}」を削除しますか？\n\n所属しているサバイバー ${memberCount}人の登録情報は残し、このトライブへの所属だけを解除します。`
  )) return;

  try {
    const data = SurvivorData.deleteTribe(tribeId);
    tribes = data.tribes;
    survivors = data.survivors;
    render();
    setStatus(`トライブを削除しました（所属を解除したサバイバー ${data.affectedSurvivorCount}人）。`);
  } catch (error) {
    setStatus(`トライブを削除できませんでした: ${error.message}`, true);
  }
}

function setSurvivorTribe(survivorId, tribeId, shouldBelong = true) {
  const current = survivors.find(survivor => survivor.id === survivorId);
  if (!current || !tribes.some(tribe => tribe.id === tribeId)) return;
  const currentTribeIds = current.tribeIds;
  if (currentTribeIds.includes(tribeId) === shouldBelong) return;
  const tribeIds = shouldBelong
    ? [...currentTribeIds, tribeId]
    : currentTribeIds.filter(id => id !== tribeId);
  const updated = survivors.map(survivor =>
    survivor.id === survivorId ? { ...survivor, tribeIds } : survivor);
  try {
    SurvivorData.saveSurvivors(updated);
    survivors = updated;
    render();
    setStatus(shouldBelong ? 'トライブに所属させました。' : 'トライブ所属を解除しました。');
  } catch (error) {
    setStatus(`トライブ所属を保存できませんでした: ${error.message}`, true);
  }
}

function loadData() {
  try {
    const data = SurvivorData.load();
    servers = data.servers;
    survivors = data.survivors;
    tribes = data.tribes;
    render();
  } catch (error) {
    setStatus(`サバイバーデータを読み込めませんでした: ${error.message}`, true);
    console.error('サバイバーデータを読み込めませんでした。', error);
    addSurvivorButton.disabled = true;
    addServerButton.disabled = true;
    addTribeButton.disabled = true;
  }
}

function deleteSurvivor(survivorId, fromEditDialog = false) {
  const survivor = survivors.find(item => item.id === survivorId);
  if (!survivor || !window.confirm(`「${survivor.name}」を削除しますか？`)) return;
  const updated = survivors.filter(item => item.id !== survivor.id);
  try {
    SurvivorData.saveSurvivors(updated);
    survivors = updated;
    if (fromEditDialog && survivorFormDialog.open) survivorFormDialog.close();
    setStatus('サバイバーを削除しました。');
    render();
  } catch (error) {
    const message = `サバイバーデータを保存できませんでした: ${error.message}`;
    if (fromEditDialog) survivorFormError.textContent = message;
    else setStatus(message, true);
  }
}

addSurvivorButton.addEventListener('click', () => openSurvivorForm());
addServerButton.addEventListener('click', () => {
  openServerForm();
});
addTribeButton.addEventListener('click', () => openTribeForm());
exportDataButton.addEventListener('click', () => {
  try {
    const backup = SurvivorData.exportBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `asa-survivor-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus('サバイバーデータを書き出しました。');
  } catch (error) {
    setStatus(`サバイバーデータを書き出せませんでした: ${error.message}`, true);
  }
});
importDataButton.addEventListener('click', () => importDataInput.click());
importDataInput.addEventListener('change', () => {
  const file = importDataInput.files[0];
  importDataInput.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const counts = SurvivorData.importBackup(JSON.parse(reader.result));
      const data = SurvivorData.load();
      servers = data.servers;
      survivors = data.survivors;
      tribes = data.tribes;
      render();
      setStatus(`データを読み込みました（既存データにマージ: サーバー ${counts.servers}件、トライブ ${counts.tribes}件、サバイバー ${counts.survivors}件）。`);
    } catch (error) {
      setStatus(`サバイバーデータを読み込めませんでした: ${error.message}`, true);
    }
  };
  reader.onerror = () => setStatus('バックアップファイルを読み込めませんでした。', true);
  reader.readAsText(file);
});
document.getElementById('cancel-survivor-form-btn').addEventListener('click', () => survivorFormDialog.close());
document.getElementById('close-survivor-form-btn').addEventListener('click', () => survivorFormDialog.close());
document.getElementById('cancel-server-form-btn').addEventListener('click', () => serverFormDialog.close());
document.getElementById('close-server-form-btn').addEventListener('click', () => serverFormDialog.close());
document.getElementById('cancel-server-member-btn').addEventListener('click', () => serverMemberDialog.close());
document.getElementById('close-server-member-btn').addEventListener('click', () => serverMemberDialog.close());
document.getElementById('cancel-tribe-form-btn').addEventListener('click', () => tribeFormDialog.close());
document.getElementById('close-tribe-form-btn').addEventListener('click', () => tribeFormDialog.close());
document.getElementById('cancel-tribe-member-btn').addEventListener('click', () => tribeMemberDialog.close());
document.getElementById('close-tribe-member-btn').addEventListener('click', () => tribeMemberDialog.close());

document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => {
    activeView = button.dataset.view;
    render();
  });
});

survivorForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = survivorNameInput.value.trim();
  if (!name) {
    survivorFormError.textContent = 'サバイバー名を入力してください。';
    survivorNameInput.focus();
    return;
  }
  const currentLevel = survivorCurrentLevelInput.valueAsNumber;
  if (!Number.isInteger(currentLevel) || currentLevel < 1) {
    survivorFormError.textContent = '現在レベルを正しく入力してください。';
    survivorCurrentLevelInput.focus();
    return;
  }
  const current = survivors.find(survivor => survivor.id === editingSurvivorId);
  const survivor = {
    id: current?.id || SurvivorData.makeId(),
    name,
    currentLevel,
    serverId: survivorServerInput.value || null,
    tribeIds: current?.tribeIds || [],
    memo: survivorMemoInput.value,
    bossClearances: current?.bossClearances || {},
    levelUnlocks: current?.levelUnlocks || SurvivorLevelCap.getDefaultUnlocks()
  };
  const updated = current
    ? survivors.map(item => item.id === current.id ? survivor : item)
    : [...survivors, survivor];
  try {
    SurvivorData.saveSurvivors(updated);
    survivors = updated;
    survivorFormDialog.close();
    setStatus(current ? 'サバイバー情報を更新しました。' : 'サバイバーを登録しました。');
    render();
  } catch (error) {
    survivorFormError.textContent = `サバイバーデータを保存できませんでした: ${error.message}`;
  }
});

survivorDeleteButton.addEventListener('click', () => {
  deleteSurvivor(editingSurvivorId, true);
});

serverForm.addEventListener('submit', event => {
  event.preventDefault();
  const current = servers.find(server => server.id === editingServerId);
  if (editingServerId && !current) {
    serverFormError.textContent = '編集するサーバーが見つかりません。';
    return;
  }
  const mapId = current?.mapId || serverMapInput.value;
  const serverNumber = serverNumberInput.value.trim();
  if (!/^\d+$/.test(serverNumber)) {
    serverFormError.textContent = 'サーバー番号は数字で入力してください。';
    serverNumberInput.focus();
    return;
  }
  if (servers.some(server => server.id !== editingServerId && server.mapId === mapId &&
    server.serverNumber.trim().toLocaleLowerCase('ja') === serverNumber.toLocaleLowerCase('ja'))) {
    serverFormError.textContent = 'このマップには同じサーバー番号が登録されています。';
    serverNumberInput.focus();
    return;
  }
  const updated = current
    ? servers.map(server => server.id === current.id ? { ...server, serverNumber } : server)
    : [...servers, { id: SurvivorData.makeId(), mapId, serverNumber }];
  try {
    SurvivorData.saveServers(updated);
    servers = updated;
    serverFormDialog.close();
    serverMapInput.disabled = false;
    editingServerId = null;
    setStatus(current ? 'サーバー番号を更新しました。' : 'サーバーを追加しました。');
    render();
  } catch (error) {
    serverFormError.textContent = `サーバーを保存できませんでした: ${error.message}`;
  }
});

tribeForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = tribeNameInput.value.trim();
  if (!name) {
    tribeFormError.textContent = 'トライブ名を入力してください。';
    tribeNameInput.focus();
    return;
  }
  const current = tribes.find(tribe => tribe.id === editingTribeId);
  const tribe = {
    id: current?.id || SurvivorData.makeId(),
    name,
    serverId: current?.serverId || tribeServerInput.value
  };
  const updated = current
    ? tribes.map(item => item.id === current.id ? tribe : item)
    : [...tribes, tribe];
  try {
    SurvivorData.saveTribes(updated);
    tribes = updated;
    tribeFormDialog.close();
    setStatus(current ? 'トライブ名を更新しました。' : 'トライブを追加しました。');
    render();
  } catch (error) {
    tribeFormError.textContent = `トライブを保存できませんでした: ${error.message}`;
  }
});

tribeMemberForm.addEventListener('submit', event => {
  event.preventDefault();
  const tribe = tribes.find(item => item.id === addingMemberTribeId);
  const selectedSurvivor = survivors.find(item => item.id === tribeMemberSelect.value);
  if (!tribe || !selectedSurvivor || selectedSurvivor.tribeIds.includes(tribe.id)) {
    tribeMemberError.textContent = '追加するサバイバーを選択してください。';
    return;
  }
  const updated = survivors.map(survivor =>
    survivor.id === selectedSurvivor.id
      ? { ...survivor, tribeIds: [...survivor.tribeIds, tribe.id] }
      : survivor);
  try {
    SurvivorData.saveSurvivors(updated);
    survivors = updated;
    tribeMemberDialog.close();
    setStatus(`「${selectedSurvivor.name}」を「${tribe.name}」に追加しました。`);
    render();
  } catch (error) {
    tribeMemberError.textContent = `サバイバーを追加できませんでした: ${error.message}`;
  }
});

serverMemberForm.addEventListener('submit', event => {
  event.preventDefault();
  const server = servers.find(item => item.id === addingMemberServerId);
  const selectedSurvivor = survivors.find(item => item.id === serverMemberSelect.value);
  if (!server || !selectedSurvivor || selectedSurvivor.serverId) {
    serverMemberError.textContent = '転送中エリアのサバイバーを選択してください。';
    return;
  }
  if (setSurvivorLocation(selectedSurvivor.id, server.id)) {
    serverMemberDialog.close();
  } else {
    serverMemberError.textContent = 'サバイバーをサーバーに追加できませんでした。';
  }
});

document.addEventListener('click', event => {
  const deleteSurvivorButton = event.target.closest('[data-action="delete-survivor"]');
  if (deleteSurvivorButton) {
    deleteSurvivor(deleteSurvivorButton.dataset.survivorId);
    return;
  }
  const transferButton = event.target.closest('[data-action="transfer"]');
  if (transferButton) {
    setSurvivorLocation(transferButton.dataset.survivorId, null);
    return;
  }
  const addServerMemberButton = event.target.closest('[data-action="add-server-member"]');
  if (addServerMemberButton) {
    openServerMemberDialog(addServerMemberButton.dataset.serverId);
    return;
  }
  const deleteServerButton = event.target.closest('[data-action="delete-server"]');
  if (deleteServerButton) {
    deleteServer(deleteServerButton.dataset.serverId);
    return;
  }
  const editServerButton = event.target.closest('[data-action="edit-server"]');
  if (editServerButton) {
    const server = servers.find(item => item.id === editServerButton.dataset.serverId);
    if (server) openServerForm(server);
    return;
  }
  const removeTribeMemberButton = event.target.closest('[data-action="remove-tribe-member"]');
  if (removeTribeMemberButton) {
    setSurvivorTribe(
      removeTribeMemberButton.dataset.survivorId,
      removeTribeMemberButton.dataset.tribeId,
      false
    );
    return;
  }
  const addTribeMemberButton = event.target.closest('[data-action="add-tribe-member"]');
  if (addTribeMemberButton) {
    openTribeMemberDialog(addTribeMemberButton.dataset.tribeId);
    return;
  }
  const editTribeButton = event.target.closest('[data-action="edit-tribe"]');
  if (editTribeButton) {
    const tribe = tribes.find(item => item.id === editTribeButton.dataset.tribeId);
    if (tribe) openTribeForm(tribe);
    return;
  }
  const deleteTribeButton = event.target.closest('[data-action="delete-tribe"]');
  if (deleteTribeButton) {
    deleteTribe(deleteTribeButton.dataset.tribeId);
    return;
  }
  const editButton = event.target.closest('[data-action="edit"]');
  if (!editButton) return;
  const survivor = survivors.find(item => item.id === editButton.dataset.survivorId);
  if (survivor) openSurvivorForm(survivor);
});

function getDropTargetAtPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  return element?.closest('[data-drop-tribe-id], [data-drop-server-id], [data-drop-unassigned]') || null;
}

function dropSurvivorOnTarget(survivorId, target) {
  if (!target) return;
  if (target.dataset.dropTribeId) {
    setSurvivorTribe(survivorId, target.dataset.dropTribeId);
  } else if (target.hasAttribute('data-drop-unassigned')) {
    setSurvivorLocation(survivorId, null);
  } else if (target.dataset.dropServerId) {
    setSurvivorLocation(survivorId, target.dataset.dropServerId);
  }
}

function clearTouchDrag() {
  if (!touchDragState) return;
  clearTimeout(touchDragState.timer);
  touchDragState.card.classList.remove('is-touch-dragging');
  touchDragState.card.draggable = touchDragState.draggable;
  touchDragState.dropTarget?.classList.remove('is-drop-target');
  touchDragState.preview?.remove();
  cancelAnimationFrame(touchDragState.autoScrollFrame);
  touchDragState = null;
}

function updateTouchDropTarget(state) {
  const target = getDropTargetAtPoint(state.clientX, state.clientY);
  if (target === state.dropTarget) return;
  state.dropTarget?.classList.remove('is-drop-target');
  state.dropTarget = target;
  state.dropTarget?.classList.add('is-drop-target');
}

function autoScrollDuringTouch(state, timestamp) {
  if (touchDragState !== state || !state.active) return;
  if (timestamp - state.lastAutoScrollAt >= 40) {
    const target = document.elementFromPoint(state.clientX, state.clientY) || state.card;
    const verticalScrolled = scrollClosestOverflow(
      target,
      'y',
      state.clientX,
      state.clientY
    );
    const delta = getEdgeScrollDelta(state.clientY, 0, window.innerHeight);
    if (delta && !verticalScrolled) {
      const step = Math.max(1, Math.ceil(Math.abs(delta) * 0.6));
      window.scrollBy(0, Math.sign(delta) * step);
    }
    updateTouchDropTarget(state);
    state.lastAutoScrollAt = timestamp;
  }
  state.autoScrollFrame = requestAnimationFrame(time => autoScrollDuringTouch(state, time));
}

document.addEventListener('touchstart', event => {
  if (touchDragState || activeView === 'survivors') return;
  const card = event.target.closest('.survivor-card');
  if (!card || event.target.closest('button, a')) return;
  const touch = event.changedTouches[0];
  if (!touch) return;
  const rect = card.getBoundingClientRect();
  const state = {
    card,
    identifier: touch.identifier,
    startX: touch.clientX,
    startY: touch.clientY,
    offsetX: touch.clientX - rect.left,
    offsetY: touch.clientY - rect.top,
    clientX: touch.clientX,
    clientY: touch.clientY,
    draggable: card.draggable,
    active: false,
    timer: null,
    preview: null,
    dropTarget: null,
    autoScrollFrame: null,
    lastAutoScrollAt: 0
  };
  card.draggable = false;
  state.timer = setTimeout(() => {
    if (touchDragState !== state) return;
    state.active = true;
    state.card.classList.add('is-touch-dragging');
    state.preview = state.card.cloneNode(true);
    state.preview.classList.add('survivor-touch-preview');
    state.preview.removeAttribute('draggable');
    state.preview.style.width = `${rect.width}px`;
    state.preview.style.left = `${state.startX - state.offsetX}px`;
    state.preview.style.top = `${state.startY - state.offsetY}px`;
    document.body.appendChild(state.preview);
    state.autoScrollFrame = requestAnimationFrame(time => autoScrollDuringTouch(state, time));
  }, 450);
  touchDragState = state;
}, { passive: true });

document.addEventListener('touchmove', event => {
  const state = touchDragState;
  if (!state) return;
  const touch = Array.from(event.changedTouches)
    .find(item => item.identifier === state.identifier);
  if (!touch) return;
  if (!state.active) {
    if (Math.hypot(touch.clientX - state.startX, touch.clientY - state.startY) > 10) {
      clearTouchDrag();
    }
    return;
  }

  event.preventDefault();
  state.clientX = touch.clientX;
  state.clientY = touch.clientY;
  state.preview.style.left = `${touch.clientX - state.offsetX}px`;
  state.preview.style.top = `${touch.clientY - state.offsetY}px`;
  updateTouchDropTarget(state);
}, { passive: false });

document.addEventListener('touchend', event => {
  const state = touchDragState;
  if (!state) return;
  const touch = Array.from(event.changedTouches)
    .find(item => item.identifier === state.identifier);
  if (!touch) return;
  if (state.active) {
    event.preventDefault();
    const target = getDropTargetAtPoint(touch.clientX, touch.clientY);
    dropSurvivorOnTarget(state.card.dataset.survivorId, target);
  }
  clearTouchDrag();
}, { passive: false });

document.addEventListener('touchcancel', clearTouchDrag);
document.addEventListener('contextmenu', event => {
  if (touchDragState?.active) event.preventDefault();
});

document.addEventListener('dragstart', event => {
  if (touchDragState) {
    event.preventDefault();
    return;
  }
  const card = event.target.closest('.survivor-card');
  if (!card) return;
  draggedSurvivorId = card.dataset.survivorId;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', draggedSurvivorId);
  card.classList.add('is-dragging');
});
document.addEventListener('dragend', event => {
  event.target.closest('.survivor-card')?.classList.remove('is-dragging');
  draggedSurvivorId = null;
  document.querySelectorAll('.is-drop-target').forEach(element => element.classList.remove('is-drop-target'));
});

function getEdgeScrollDelta(position, start, end) {
  const edgeSize = 56;
  const maxStep = 20;
  if (position < start + edgeSize) return -Math.ceil((start + edgeSize - position) / edgeSize * maxStep);
  if (position > end - edgeSize) return Math.ceil((position - (end - edgeSize)) / edgeSize * maxStep);
  return 0;
}

function scrollClosestOverflow(target, axis, pointerX, pointerY) {
  let element = target instanceof Element ? target : null;
  while (element && element !== document.body && element !== document.documentElement) {
    const style = window.getComputedStyle(element);
    const overflow = axis === 'x' ? style.overflowX : style.overflowY;
    const scrollProperty = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    const rect = element.getBoundingClientRect();
    const pointerInBounds = axis === 'x'
      ? pointerY >= rect.top && pointerY <= rect.bottom
      : pointerX >= rect.left && pointerX <= rect.right;
    const delta = axis === 'x'
      ? getEdgeScrollDelta(pointerX, rect.left, rect.right)
      : getEdgeScrollDelta(pointerY, rect.top, rect.bottom);
    const maxScroll = axis === 'x'
      ? element.scrollWidth - element.clientWidth
      : element.scrollHeight - element.clientHeight;
    if (pointerInBounds && delta && (overflow === 'auto' || overflow === 'scroll') && maxScroll > 0) {
      const current = element[scrollProperty];
      const next = Math.max(0, Math.min(maxScroll, current + delta));
      if (next !== current) {
        element[scrollProperty] = next;
        return true;
      }
    }
    element = element.parentElement;
  }
  return false;
}

function autoScrollDuringDrag(event) {
  if (!draggedSurvivorId) return;
  const target = document.elementFromPoint(event.clientX, event.clientY) || event.target;
  const horizontalScrolled = scrollClosestOverflow(target, 'x', event.clientX, event.clientY);
  const verticalScrolled = scrollClosestOverflow(target, 'y', event.clientX, event.clientY);
  const horizontalDelta = getEdgeScrollDelta(event.clientX, 0, window.innerWidth);
  const verticalDelta = getEdgeScrollDelta(event.clientY, 0, window.innerHeight);
  if (horizontalDelta && !horizontalScrolled) {
    window.scrollBy(horizontalDelta, 0);
  }
  if (verticalDelta && !verticalScrolled) {
    window.scrollBy(0, verticalDelta);
  }
}

document.addEventListener('dragover', event => {
  autoScrollDuringDrag(event);
  const target = event.target.closest('[data-drop-tribe-id], [data-drop-server-id], [data-drop-unassigned]');
  if (!target) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  target.classList.add('is-drop-target');
});
document.addEventListener('dragleave', event => {
  const target = event.target.closest('[data-drop-tribe-id], [data-drop-server-id], [data-drop-unassigned]');
  if (target && !target.contains(event.relatedTarget)) target.classList.remove('is-drop-target');
});
document.addEventListener('drop', event => {
  const target = event.target.closest('[data-drop-tribe-id], [data-drop-server-id], [data-drop-unassigned]');
  if (!target) return;
  event.preventDefault();
  const survivorId = event.dataTransfer.getData('text/plain') || draggedSurvivorId;
  if (survivorId) dropSurvivorOnTarget(survivorId, target);
  target.classList.remove('is-drop-target');
});

if (!maps.length) {
  setStatus('マップのマスターデータを読み込めませんでした。', true);
  addSurvivorButton.disabled = true;
  addServerButton.disabled = true;
  addTribeButton.disabled = true;
} else {
  serverMapInput.innerHTML = maps.slice().sort((a, b) => a.sortOrder - b.sortOrder)
    .map(map => `<option value="${escapeHtml(map.id)}">${escapeHtml(map.nameJa)}</option>`).join('');
  loadData();
}
