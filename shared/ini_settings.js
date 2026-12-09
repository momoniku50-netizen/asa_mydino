const INI_SETTINGS_AUTO_IMPORT_ENABLED_KEY = 'asa_mydino_ini_auto_import_enabled_v1';
const INI_SETTINGS_AUTO_IMPORT_STATUS_KEY = 'asa_mydino_ini_auto_import_status_v1';
const INI_SETTINGS_AUTO_IMPORT_FILE_SIGNATURES_KEY = 'asa_mydino_ini_auto_import_file_signatures_v1';
const LEGACY_INI_SETTINGS_AUTO_IMPORT_LAST_FILE_KEY = 'asa_mydino_ini_auto_import_last_file_v1';
const autoImportCheckbox = document.getElementById('auto-import-enabled');
const selectedIniFolder = document.getElementById('selected-ini-folder');
const selectIniFolderButton = document.getElementById('select-ini-folder-btn');
const clearIniFolderButton = document.getElementById('clear-ini-folder-btn');
const iniSettingsStatus = document.getElementById('ini-settings-status');
let configuredIniDirectoryHandle = null;

function setIniSettingsStatus(message) {
  iniSettingsStatus.textContent = message;
  localStorage.setItem(INI_SETTINGS_AUTO_IMPORT_STATUS_KEY, message);
}

function notifyIniSettingsChanged() {
  configureIniAutoImport();
}

function updateSelectedIniFolder(handle) {
  configuredIniDirectoryHandle = handle;
  selectedIniFolder.textContent = handle ? handle.name : 'フォルダが選択されていません';
  clearIniFolderButton.disabled = !handle;
  autoImportCheckbox.disabled = !handle;
}

async function loadIniSettings() {
  try {
    updateSelectedIniFolder(await getConfiguredIniDirectoryHandle());
    autoImportCheckbox.checked = localStorage.getItem(INI_SETTINGS_AUTO_IMPORT_ENABLED_KEY) === 'true';
    iniSettingsStatus.textContent = localStorage.getItem(INI_SETTINGS_AUTO_IMPORT_STATUS_KEY) || '';
  } catch (error) {
    setIniSettingsStatus(`設定を読み込めませんでした: ${error.message}`);
  }
  if (!window.showDirectoryPicker) {
    selectIniFolderButton.disabled = true;
    setIniSettingsStatus('このブラウザーではフォルダ監視に対応していません。ChromeまたはEdgeをご利用ください。');
  }
}

selectIniFolderButton.addEventListener('click', async () => {
  if (!window.showDirectoryPicker) {
    setIniSettingsStatus('このブラウザーではフォルダ監視に対応していません。');
    return;
  }
  try {
    const handle = await window.showDirectoryPicker({ mode: 'read' });
    await saveConfiguredIniDirectoryHandle(handle);
    localStorage.removeItem(INI_SETTINGS_AUTO_IMPORT_FILE_SIGNATURES_KEY);
    localStorage.removeItem(LEGACY_INI_SETTINGS_AUTO_IMPORT_LAST_FILE_KEY);
    updateSelectedIniFolder(handle);
    setIniSettingsStatus(`${handle.name} を監視フォルダに設定しました。`);
    notifyIniSettingsChanged();
  } catch (error) {
    if (error.name !== 'AbortError') {
      setIniSettingsStatus(`INI保存フォルダを設定できませんでした: ${error.message}`);
    }
  }
});

autoImportCheckbox.addEventListener('change', async () => {
  if (!configuredIniDirectoryHandle) {
    autoImportCheckbox.checked = false;
    setIniSettingsStatus('先に自分の .ini 保存フォルダを設定してください。');
    return;
  }
  if (autoImportCheckbox.checked) {
    try {
      const permission = await configuredIniDirectoryHandle.requestPermission({ mode: 'read' });
      if (permission !== 'granted') {
        autoImportCheckbox.checked = false;
        setIniSettingsStatus('フォルダの読み取りが許可されませんでした。');
        return;
      }
    } catch (error) {
      autoImportCheckbox.checked = false;
      setIniSettingsStatus(`フォルダの読み取り権限を確認できませんでした: ${error.message}`);
      return;
    }
  }
  localStorage.setItem(INI_SETTINGS_AUTO_IMPORT_ENABLED_KEY, String(autoImportCheckbox.checked));
  setIniSettingsStatus(autoImportCheckbox.checked ? '自動取り込みを有効にしました。' : '自動取り込みを停止しました。');
  notifyIniSettingsChanged();
});

clearIniFolderButton.addEventListener('click', async () => {
  try {
    await removeConfiguredIniDirectoryHandle();
    localStorage.setItem(INI_SETTINGS_AUTO_IMPORT_ENABLED_KEY, 'false');
    localStorage.removeItem(INI_SETTINGS_AUTO_IMPORT_FILE_SIGNATURES_KEY);
    localStorage.removeItem(LEGACY_INI_SETTINGS_AUTO_IMPORT_LAST_FILE_KEY);
    autoImportCheckbox.checked = false;
    updateSelectedIniFolder(null);
    setIniSettingsStatus('INI保存フォルダ設定を解除しました。');
    notifyIniSettingsChanged();
  } catch (error) {
    setIniSettingsStatus(`INI保存フォルダ設定を解除できませんでした: ${error.message}`);
  }
});

document.getElementById('copy-path-btn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById('export-path').textContent);
    setIniSettingsStatus('参考パスをコピーしました。');
  } catch (error) {
    setIniSettingsStatus(`パスをコピーできませんでした: ${error.message}`);
  }
});

window.addEventListener('storage', event => {
  if (event.key === INI_SETTINGS_AUTO_IMPORT_STATUS_KEY) {
    iniSettingsStatus.textContent = event.newValue || '';
  }
});

loadIniSettings();
