const selectedIniFolder = document.getElementById('selected-ini-folder');
const selectIniFolderButton = document.getElementById('select-ini-folder-btn');
const importSelectedIniButton = document.getElementById('import-selected-ini-btn');
const iniFolderInput = document.getElementById('ini-folder-input');
const iniSettingsStatus = document.getElementById('ini-settings-status');
let selectedIniFiles = [];
let selectedIniFolderName = '';

function setIniSettingsStatus(message) {
  iniSettingsStatus.textContent = message;
}

selectIniFolderButton.addEventListener('click', () => {
  iniFolderInput.value = '';
  iniFolderInput.click();
});

iniFolderInput.addEventListener('change', event => {
  const selectedFiles = Array.from(event.target.files || []);
  iniFolderInput.value = '';
  const firstRelativePath = selectedFiles[0] && selectedFiles[0].webkitRelativePath;
  const folderName = firstRelativePath ? firstRelativePath.split('/')[0] : '';
  selectedIniFiles = selectedFiles.filter(file => file.name.toLowerCase().endsWith('.ini'));
  selectedIniFolderName = folderName;
  selectedIniFolder.textContent = folderName || 'フォルダが選択されていません';
  importSelectedIniButton.disabled = selectedIniFiles.length === 0;

  if (!selectedIniFiles.length) {
    setIniSettingsStatus('選択フォルダ内に .ini ファイルが見つかりませんでした。');
    return;
  }
  setIniSettingsStatus(`フォルダ「${folderName || '選択フォルダ'}」から${selectedIniFiles.length}件の.iniファイルを選択しました。`);
});

importSelectedIniButton.addEventListener('click', () => {
  if (!selectedIniFiles.length) {
    setIniSettingsStatus('先にフォルダを選択してください。');
    return;
  }
  setIniSettingsStatus(`フォルダ「${selectedIniFolderName || '選択フォルダ'}」の${selectedIniFiles.length}件を取り込みます。`);
  handleFiles(selectedIniFiles, {
    skipDeleted: true,
    onComplete: ({ importedCount, skippedCount, invalidCount, readErrorCount }) => {
      const result = [`取り込み完了: ${importedCount}件`];
      if (skippedCount) result.push(`削除済みのため${skippedCount}件をスキップ`);
      if (invalidCount) result.push(`形式を読み取れず${invalidCount}件を無視`);
      if (readErrorCount) result.push(`読み込みエラー${readErrorCount}件`);
      setIniSettingsStatus(result.join(' / '));
    }
  });
});

document.getElementById('copy-path-btn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById('export-path').textContent);
    setIniSettingsStatus('参考パスをコピーしました。');
  } catch (error) {
    setIniSettingsStatus(`パスをコピーできませんでした: ${error.message}`);
  }
});
