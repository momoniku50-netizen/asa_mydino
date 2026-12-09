const INI_FILE_HANDLE_DB_NAME = 'asa-mydino-ini-file-handles';
const INI_FILE_HANDLE_STORE_NAME = 'handles';
const INI_DIRECTORY_HANDLE_KEY = 'personal-ini-directory';
const LEGACY_INI_FILE_HANDLE_KEY = 'personal-ini';

function openIniFileHandleDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(INI_FILE_HANDLE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(INI_FILE_HANDLE_STORE_NAME)) {
        request.result.createObjectStore(INI_FILE_HANDLE_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error || new Error('INI設定用のデータベースを開けませんでした。'));
    request.onblocked = () => reject(new Error('INI設定用のデータベースが別の画面で使用中です。'));
  });
}

function getConfiguredIniDirectoryHandle() {
  return openIniFileHandleDatabase().then(database => new Promise((resolve, reject) => {
    const transaction = database.transaction(INI_FILE_HANDLE_STORE_NAME, 'readonly');
    let handle;
    transaction.objectStore(INI_FILE_HANDLE_STORE_NAME).get(INI_DIRECTORY_HANDLE_KEY).onsuccess = event => {
      handle = event.target.result;
    };
    transaction.oncomplete = () => {
      database.close();
      resolve(handle || null);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('設定済みのINI保存フォルダを読み込めませんでした。'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('設定済みのINI保存フォルダの読み込みが中断されました。'));
    };
  }));
}

function saveConfiguredIniDirectoryHandle(handle) {
  return openIniFileHandleDatabase().then(database => new Promise((resolve, reject) => {
    const transaction = database.transaction(INI_FILE_HANDLE_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(INI_FILE_HANDLE_STORE_NAME);
    store.put(handle, INI_DIRECTORY_HANDLE_KEY);
    store.delete(LEGACY_INI_FILE_HANDLE_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('INI保存フォルダ設定を保存できませんでした。'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('INI保存フォルダ設定の保存が中断されました。'));
    };
  }));
}

function removeConfiguredIniDirectoryHandle() {
  return openIniFileHandleDatabase().then(database => new Promise((resolve, reject) => {
    const transaction = database.transaction(INI_FILE_HANDLE_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(INI_FILE_HANDLE_STORE_NAME);
    store.delete(INI_DIRECTORY_HANDLE_KEY);
    store.delete(LEGACY_INI_FILE_HANDLE_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error || new Error('INI保存フォルダ設定を解除できませんでした。'));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error || new Error('INI保存フォルダ設定の解除が中断されました。'));
    };
  }));
}
