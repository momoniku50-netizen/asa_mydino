const INI_AUTO_IMPORT_ENABLED_KEY = 'asa_mydino_ini_auto_import_enabled_v1';
const INI_AUTO_IMPORT_STATUS_KEY = 'asa_mydino_ini_auto_import_status_v1';
const INI_AUTO_IMPORT_FILE_SIGNATURES_KEY = 'asa_mydino_ini_auto_import_file_signatures_v1';
const INI_AUTO_IMPORT_INTERVAL_MS = 5000;
let iniAutoImportDirectoryHandle = null;
let iniAutoImportTimer = null;
let iniAutoImportGeneration = 0;
let iniAutoImportInProgress = false;

function reportIniAutoImportStatus(message) {
  if (localStorage.getItem(INI_AUTO_IMPORT_STATUS_KEY) !== message) {
    localStorage.setItem(INI_AUTO_IMPORT_STATUS_KEY, message);
  }
  const statusElement = document.getElementById('ini-settings-status');
  if (statusElement) statusElement.textContent = message;
}

function stopIniAutoImport() {
  iniAutoImportGeneration++;
  iniAutoImportDirectoryHandle = null;
  if (iniAutoImportTimer !== null) {
    clearInterval(iniAutoImportTimer);
    iniAutoImportTimer = null;
  }
}

function loadIniFileSignatures() {
  const stored = localStorage.getItem(INI_AUTO_IMPORT_FILE_SIGNATURES_KEY);
  if (!stored) return new Map();
  const parsed = JSON.parse(stored);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
    Object.values(parsed).some(value => typeof value !== 'string')) {
    throw new Error('INIファイルの取り込み履歴が不正です。');
  }
  return new Map(Object.entries(parsed));
}

async function collectIniFiles(directoryHandle, parentPath = '', files = []) {
  for await (const [name, handle] of directoryHandle.entries()) {
    const relativePath = parentPath ? `${parentPath}/${name}` : name;
    if (handle.kind === 'file' && name.toLowerCase().endsWith('.ini')) {
      files.push({ path: relativePath, handle });
    } else if (handle.kind === 'directory') {
      await collectIniFiles(handle, relativePath, files);
    }
  }
  return files;
}

async function scanIniDirectory(generation) {
  if (iniAutoImportInProgress || !iniAutoImportDirectoryHandle) return;
  iniAutoImportInProgress = true;
  try {
    const directoryHandle = iniAutoImportDirectoryHandle;
    const files = await collectIniFiles(directoryHandle);
    if (generation !== iniAutoImportGeneration) return;

    const signatures = loadIniFileSignatures();
    const currentPaths = new Set();
    let importedCount = 0;
    let invalidCount = 0;
    let dataChanged = false;

    for (const entry of files) {
      if (generation !== iniAutoImportGeneration) return;
      currentPaths.add(entry.path);
      const file = await entry.handle.getFile();
      if (generation !== iniAutoImportGeneration) return;
      const signature = `${file.lastModified}:${file.size}`;
      if (signatures.get(entry.path) === signature) continue;

      const parsed = parseIni(await file.text(), file.name);
      if (generation !== iniAutoImportGeneration) return;
      signatures.set(entry.path, signature);
      if (!parsed) {
        invalidCount++;
        continue;
      }
      upsertDinoRecord(parsed);
      importedCount++;
      dataChanged = true;
    }

    for (const path of signatures.keys()) {
      if (!currentPaths.has(path)) signatures.delete(path);
    }
    localStorage.setItem(INI_AUTO_IMPORT_FILE_SIGNATURES_KEY, JSON.stringify(Object.fromEntries(signatures)));

    if (dataChanged) {
      saveToStorage();
      ensureSelectedSpecies();
      renderSpeciesTabs();
      refreshCurrentView();
    }
    if (invalidCount > 0) {
      reportIniAutoImportStatus(`新規・更新された.iniのうち${invalidCount}件を解析できませんでした。`);
    } else if (importedCount > 0) {
      reportIniAutoImportStatus(`${importedCount}件の.iniファイルを自動で取り込みました。`);
    } else {
      reportIniAutoImportStatus(`フォルダを監視中です（.iniファイル: ${files.length}件）。`);
    }
  } catch (error) {
    if (generation === iniAutoImportGeneration) {
      stopIniAutoImport();
      reportIniAutoImportStatus(`INIフォルダの監視に失敗しました: ${error.message} 設定モーダルで確認してください。`);
    }
  } finally {
    iniAutoImportInProgress = false;
  }
}

async function configureIniAutoImport() {
  stopIniAutoImport();
  if (localStorage.getItem(INI_AUTO_IMPORT_ENABLED_KEY) !== 'true') {
    reportIniAutoImportStatus('自動取り込みは停止中です。');
    return;
  }

  const generation = iniAutoImportGeneration;
  try {
    iniAutoImportDirectoryHandle = await getConfiguredIniDirectoryHandle();
    if (generation !== iniAutoImportGeneration) return;
    if (!iniAutoImportDirectoryHandle) {
      reportIniAutoImportStatus('自動取り込みにはINI保存フォルダの設定が必要です。');
      return;
    }
    const permission = await iniAutoImportDirectoryHandle.queryPermission({ mode: 'read' });
    if (generation !== iniAutoImportGeneration) return;
    if (permission !== 'granted') {
      iniAutoImportDirectoryHandle = null;
      reportIniAutoImportStatus('フォルダの読み取り権限がありません。設定モーダルで自動取り込みを切り替えて許可してください。');
      return;
    }
    reportIniAutoImportStatus('INIフォルダを確認中です。');
    await scanIniDirectory(generation);
    if (generation !== iniAutoImportGeneration || !iniAutoImportDirectoryHandle) return;
    iniAutoImportTimer = setInterval(
      () => scanIniDirectory(generation),
      INI_AUTO_IMPORT_INTERVAL_MS
    );
  } catch (error) {
    if (generation === iniAutoImportGeneration) {
      stopIniAutoImport();
      reportIniAutoImportStatus(`INI保存フォルダ設定を読み込めませんでした: ${error.message}`);
    }
  }
}

window.addEventListener('storage', event => {
  if ([INI_AUTO_IMPORT_ENABLED_KEY, INI_AUTO_IMPORT_FILE_SIGNATURES_KEY].includes(event.key)) {
    configureIniAutoImport();
  }
});

configureIniAutoImport();
