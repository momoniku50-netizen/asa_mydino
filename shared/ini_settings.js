const iniSettingsStatus = document.getElementById('ini-settings-status');

function setIniSettingsStatus(message) {
  iniSettingsStatus.textContent = message;
}

document.getElementById('copy-path-btn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById('export-path').textContent);
    setIniSettingsStatus('参考パスをコピーしました。');
  } catch (error) {
    setIniSettingsStatus(`パスをコピーできませんでした: ${error.message}`);
  }
});
