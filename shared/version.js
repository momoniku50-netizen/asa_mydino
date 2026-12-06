(() => {
  const APP_VERSION = '1.1.10';
  const versionElement = document.getElementById('app-version');
  if (!versionElement) {
    throw new Error('App version display element was not found.');
  }
  versionElement.textContent = `v${APP_VERSION}`;
})();
