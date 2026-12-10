(() => {
  const SURVIVOR_STORAGE_KEY = 'asa_survivor_manager_data_v1';
  const SERVER_STORAGE_KEY = 'asa_survivor_manager_servers_v1';
  const TRIBE_STORAGE_KEY = 'asa_survivor_manager_tribes_v1';
  const BACKUP_FORMAT = 'asa-survivor-manager';
  const BACKUP_VERSION = 1;
  const DIFFICULTIES = ['gamma', 'beta', 'alpha'];
  const levelBonuses = window.LEVEL_CAP_MASTER?.bonuses || [];

  function makeId() {
    return globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function readArray(key, label) {
    const saved = localStorage.getItem(key);
    if (saved === null) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error(`${label}の形式が正しくありません。`);
    return parsed;
  }

  function normalizeServerNumber(value) {
    return value.trim().toLocaleLowerCase('ja');
  }

  function validateServers(servers) {
    const ids = new Set();
    const numbers = new Set();
    servers.forEach(server => {
      if (!server || typeof server.id !== 'string' || typeof server.mapId !== 'string' ||
          typeof server.serverNumber !== 'string' || !server.serverNumber.trim()) {
        throw new Error('サーバーデータの形式が正しくありません。');
      }
      const number = normalizeServerNumber(server.serverNumber);
      const locationKey = `${server.mapId}\u0000${number}`;
      if (ids.has(server.id) || numbers.has(locationKey)) {
        throw new Error('サーバーIDまたはサーバー番号が重複しています。');
      }
      ids.add(server.id);
      numbers.add(locationKey);
    });
  }

  function validateSurvivors(survivors) {
    const ids = new Set();
    survivors.forEach(survivor => {
      if (!survivor || typeof survivor.id !== 'string' || !survivor.id ||
          typeof survivor.name !== 'string' || !survivor.name.trim() || survivor.name.length > 60 ||
          !survivor.bossClearances || typeof survivor.bossClearances !== 'object' ||
          Array.isArray(survivor.bossClearances) ||
          Object.values(survivor.bossClearances).some(level => !DIFFICULTIES.includes(level)) ||
          ids.has(survivor.id)) {
        throw new Error('サバイバーデータの形式が正しくありません。');
      }
      ids.add(survivor.id);
      if (survivor.serverId !== undefined && survivor.serverId !== null &&
          typeof survivor.serverId !== 'string') {
        throw new Error('サバイバーの場所データの形式が正しくありません。');
      }
      if (survivor.serverId === undefined &&
          (typeof survivor.mapId !== 'string' || typeof survivor.serverName !== 'string')) {
        throw new Error('サバイバーの場所データの形式が正しくありません。');
      }
      if (survivor.currentLevel !== undefined &&
          (!Number.isInteger(survivor.currentLevel) || survivor.currentLevel < 1)) {
        throw new Error('サバイバーの現在レベルが正しくありません。');
      }
      if (survivor.tribeIds !== undefined &&
          (!Array.isArray(survivor.tribeIds) ||
            survivor.tribeIds.some(id => typeof id !== 'string') ||
            new Set(survivor.tribeIds).size !== survivor.tribeIds.length)) {
        throw new Error('サバイバーのトライブ情報が正しくありません。');
      }
      if (survivor.tribeId !== undefined && survivor.tribeId !== null &&
          typeof survivor.tribeId !== 'string') {
        throw new Error('サバイバーのトライブ情報が正しくありません。');
      }
      if (survivor.memo !== undefined &&
          (typeof survivor.memo !== 'string' || survivor.memo.length > 10000)) {
        throw new Error('サバイバーのメモは10000文字以内で入力してください。');
      }
      if (survivor.levelUnlocks !== undefined) {
        if (!survivor.levelUnlocks || typeof survivor.levelUnlocks !== 'object' ||
            Array.isArray(survivor.levelUnlocks)) {
          throw new Error('レベル上限解放データの形式が正しくありません。');
        }
        if (survivor.levelUnlocks.bobRecords !== undefined &&
            typeof survivor.levelUnlocks.bobRecords !== 'boolean') {
          throw new Error('レベル上限解放データの値が正しくありません。');
        }
        levelBonuses.forEach(bonus => {
          const value = survivor.levelUnlocks[bonus.id];
          if (value === undefined) return;
          const validValue = bonus.type === 'toggle'
            ? typeof value === 'boolean'
            : Number.isInteger(value) && value >= 0 && value <= bonus.max;
          if (!validValue) throw new Error('レベル上限解放データの値が正しくありません。');
        });
      }
    });
  }

  function validateTribes(tribes, servers) {
    const ids = new Set();
    tribes.forEach(tribe => {
      if (!tribe || typeof tribe.id !== 'string' || typeof tribe.name !== 'string' ||
          !tribe.name.trim() || tribe.name.length > 60 || typeof tribe.serverId !== 'string' ||
          !servers.some(server => server.id === tribe.serverId) || ids.has(tribe.id)) {
        throw new Error('トライブデータの形式が正しくありません。');
      }
      ids.add(tribe.id);
    });
  }

  function validateServerOccupancy(survivors) {
    const occupiedServerIds = new Set();
    survivors.forEach(survivor => {
      if (!survivor.serverId) return;
      if (occupiedServerIds.has(survivor.serverId)) {
        throw new Error('1つのサーバーに複数のサバイバーは設定できません。');
      }
      occupiedServerIds.add(survivor.serverId);
    });
  }

  function validateReferences(survivors, servers, tribes) {
    survivors.forEach(survivor => {
      if (survivor.serverId && !servers.some(server => server.id === survivor.serverId)) {
        throw new Error('サバイバーの所属サーバーが見つかりません。');
      }
      getTribeIds(survivor).forEach(tribeId => {
        if (!tribes.some(tribe => tribe.id === tribeId)) {
          throw new Error('所属先のトライブが見つかりません。');
        }
      });
    });
  }

  function getTribeIds(survivor) {
    if (Array.isArray(survivor.tribeIds)) return survivor.tribeIds;
    return survivor.tribeId ? [survivor.tribeId] : [];
  }

  function getDefaultLevelUnlocks() {
    return levelBonuses.reduce((unlocks, bonus) => {
      unlocks[bonus.id] = bonus.type === 'toggle' ? false : 0;
      return unlocks;
    }, {});
  }

  function load() {
    const servers = readArray(SERVER_STORAGE_KEY, 'サーバーデータ');
    const survivors = readArray(SURVIVOR_STORAGE_KEY, 'サバイバーデータ');
    const tribes = readArray(TRIBE_STORAGE_KEY, 'トライブデータ');
    validateServers(servers);
    validateSurvivors(survivors);
    validateTribes(tribes, servers);

    let migrated = false;
    const legacyServers = new Map();
    const usedServerNumbers = new Set(servers.map(server =>
      `${server.mapId}\u0000${normalizeServerNumber(server.serverNumber)}`));
    const migratedSurvivors = survivors.map(survivor => {
      if (survivor.serverId !== undefined) return survivor;
      migrated = true;
      const { mapId, serverName: legacyServerName, ...survivorData } = survivor;
      const serverName = legacyServerName.trim();
      if (!serverName) return { ...survivorData, serverId: null };

      const legacyKey = `${mapId}\u0000${serverName}`;
      if (!legacyServers.has(legacyKey)) {
        let serverNumber = serverName;
        let suffix = 1;
        while (usedServerNumbers.has(`${mapId}\u0000${normalizeServerNumber(serverNumber)}`)) {
          suffix += 1;
          serverNumber = `${serverName} (${mapId})${suffix > 2 ? ` ${suffix - 1}` : ''}`;
        }
        usedServerNumbers.add(`${mapId}\u0000${normalizeServerNumber(serverNumber)}`);
        legacyServers.set(legacyKey, {
          id: makeId(),
          mapId,
          serverNumber
        });
      }
      return { ...survivorData, serverId: legacyServers.get(legacyKey).id };
    });

    const migratedServers = [...servers, ...legacyServers.values()];
    validateServers(migratedServers);
    const occupiedServerIds = new Set();
    const normalizedSurvivors = migratedSurvivors.map(survivor => {
      let serverId = survivor.serverId || null;
      if (serverId && !migratedServers.some(server => server.id === serverId)) {
        serverId = null;
        migrated = true;
      }
      if (serverId && occupiedServerIds.has(serverId)) {
        serverId = null;
        migrated = true;
      } else if (serverId) {
        occupiedServerIds.add(serverId);
      }
      const tribeIds = getTribeIds(survivor)
        .filter(tribeId => tribes.some(tribe => tribe.id === tribeId));
      if (tribeIds.length !== getTribeIds(survivor).length ||
          survivor.tribeIds === undefined || survivor.tribeId !== undefined) {
        migrated = true;
      }
      if (survivor.currentLevel === undefined || survivor.levelUnlocks === undefined ||
          survivor.memo === undefined) {
        migrated = true;
      }
      const survivorData = { ...survivor };
      delete survivorData.tribeId;
      const levelUnlocks = { ...getDefaultLevelUnlocks(), ...survivor.levelUnlocks };
      if (survivor.levelUnlocks?.bobRecords !== undefined) {
        [
          'bobRecordsScorchedEarth',
          'bobRecordsAberration',
          'bobRecordsExtinction'
        ].forEach(id => {
          if (survivor.levelUnlocks[id] === undefined) {
            levelUnlocks[id] = survivor.levelUnlocks.bobRecords;
          }
        });
        delete levelUnlocks.bobRecords;
        migrated = true;
      }
      return {
        ...survivorData,
        serverId,
        tribeIds,
        memo: survivor.memo ?? '',
        currentLevel: survivor.currentLevel ?? 1,
        levelUnlocks
      };
    });
    validateSurvivors(normalizedSurvivors);
    validateServerOccupancy(normalizedSurvivors);
    validateReferences(normalizedSurvivors, migratedServers, tribes);
    if (migrated) {
      localStorage.setItem(SERVER_STORAGE_KEY, JSON.stringify(migratedServers));
      localStorage.setItem(SURVIVOR_STORAGE_KEY, JSON.stringify(normalizedSurvivors));
    }
    return { servers: migratedServers, survivors: normalizedSurvivors, tribes };
  }

  function saveSurvivors(survivors) {
    validateSurvivors(survivors);
    validateServerOccupancy(survivors);
    const tribes = readArray(TRIBE_STORAGE_KEY, 'トライブデータ');
    const servers = readArray(SERVER_STORAGE_KEY, 'サーバーデータ');
    validateReferences(survivors, servers, tribes);
    localStorage.setItem(SURVIVOR_STORAGE_KEY, JSON.stringify(survivors));
  }

  function saveServers(servers) {
    validateServers(servers);
    localStorage.setItem(SERVER_STORAGE_KEY, JSON.stringify(servers));
  }

  function saveTribes(tribes) {
    const servers = readArray(SERVER_STORAGE_KEY, 'サーバーデータ');
    validateServers(servers);
    validateTribes(tribes, servers);
    const survivors = readArray(SURVIVOR_STORAGE_KEY, 'サバイバーデータ');
    validateReferences(survivors, servers, tribes);
    localStorage.setItem(TRIBE_STORAGE_KEY, JSON.stringify(tribes));
  }

  function deleteServer(serverId) {
    const current = load();
    const server = current.servers.find(item => item.id === serverId);
    if (!server) throw new Error('削除するサーバーが見つかりません。');

    const deletedTribeIds = new Set(
      current.tribes.filter(tribe => tribe.serverId === serverId).map(tribe => tribe.id)
    );
    const affectedSurvivors = current.survivors.filter(survivor =>
      survivor.serverId === serverId ||
      survivor.tribeIds.some(tribeId => deletedTribeIds.has(tribeId)));
    const updated = {
      servers: current.servers.filter(item => item.id !== serverId),
      tribes: current.tribes.filter(tribe => tribe.serverId !== serverId),
      survivors: current.survivors.map(survivor => ({
        ...survivor,
        serverId: survivor.serverId === serverId ? null : survivor.serverId,
        tribeIds: survivor.tribeIds.filter(tribeId => !deletedTribeIds.has(tribeId))
      }))
    };
    validateServers(updated.servers);
    validateTribes(updated.tribes, updated.servers);
    validateSurvivors(updated.survivors);
    validateServerOccupancy(updated.survivors);
    validateReferences(updated.survivors, updated.servers, updated.tribes);
    writeAll(updated);
    return {
      ...updated,
      deletedTribeCount: deletedTribeIds.size,
      affectedSurvivorCount: affectedSurvivors.length
    };
  }

  function deleteTribe(tribeId) {
    const current = load();
    const tribe = current.tribes.find(item => item.id === tribeId);
    if (!tribe) throw new Error('削除するトライブが見つかりません。');

    const affectedSurvivors = current.survivors.filter(survivor =>
      survivor.tribeIds.includes(tribeId));
    const updated = {
      servers: current.servers,
      tribes: current.tribes.filter(item => item.id !== tribeId),
      survivors: current.survivors.map(survivor => ({
        ...survivor,
        tribeIds: survivor.tribeIds.filter(id => id !== tribeId)
      }))
    };
    validateServers(updated.servers);
    validateTribes(updated.tribes, updated.servers);
    validateSurvivors(updated.survivors);
    validateServerOccupancy(updated.survivors);
    validateReferences(updated.survivors, updated.servers, updated.tribes);
    writeAll(updated);
    return { ...updated, affectedSurvivorCount: affectedSurvivors.length };
  }

  function mergeById(existing, incoming) {
    const merged = existing.slice();
    incoming.forEach(record => {
      const index = merged.findIndex(item => item.id === record.id);
      if (index < 0) merged.push(record);
      else merged[index] = record;
    });
    return merged;
  }

  function writeAll(data) {
    const entries = [
      [SERVER_STORAGE_KEY, JSON.stringify(data.servers)],
      [TRIBE_STORAGE_KEY, JSON.stringify(data.tribes)],
      [SURVIVOR_STORAGE_KEY, JSON.stringify(data.survivors)]
    ];
    const previous = entries.map(([key]) => [key, localStorage.getItem(key)]);
    try {
      entries.forEach(([key, value]) => localStorage.setItem(key, value));
    } catch (error) {
      try {
        previous.forEach(([key, value]) => {
          if (value === null) localStorage.removeItem(key);
          else localStorage.setItem(key, value);
        });
      } catch (rollbackError) {
        throw new Error(`データを保存できませんでした: ${error.message}（復元にも失敗しました: ${rollbackError.message}）`);
      }
      throw new Error(`データを保存できませんでした: ${error.message}`);
    }
  }

  function exportBackup() {
    const data = load();
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      servers: data.servers,
      tribes: data.tribes,
      survivors: data.survivors
    };
  }

  function importBackup(backup) {
    if (!backup || typeof backup !== 'object' || Array.isArray(backup) ||
        backup.format !== BACKUP_FORMAT || backup.version !== BACKUP_VERSION ||
        !Array.isArray(backup.servers) || !Array.isArray(backup.tribes) ||
        !Array.isArray(backup.survivors)) {
      throw new Error('このバックアップ形式に対応していないか、データが不正です。');
    }
    validateServers(backup.servers);
    validateTribes(backup.tribes, backup.servers);
    validateSurvivors(backup.survivors);
    validateServerOccupancy(backup.survivors);
    validateReferences(backup.survivors, backup.servers, backup.tribes);

    const current = load();
    const merged = {
      servers: mergeById(current.servers, backup.servers),
      tribes: mergeById(current.tribes, backup.tribes),
      survivors: mergeById(current.survivors, backup.survivors)
    };
    validateServers(merged.servers);
    validateTribes(merged.tribes, merged.servers);
    validateSurvivors(merged.survivors);
    validateServerOccupancy(merged.survivors);
    validateReferences(merged.survivors, merged.servers, merged.tribes);
    writeAll(merged);

    return {
      servers: backup.servers.length,
      tribes: backup.tribes.length,
      survivors: backup.survivors.length
    };
  }

  window.SurvivorData = {
    load,
    saveSurvivors,
    saveServers,
    saveTribes,
    deleteServer,
    deleteTribe,
    exportBackup,
    importBackup,
    makeId
  };
})();
