(() => {
  const master = window.LEVEL_CAP_MASTER;
  const bosses = Array.isArray(window.BOSS_MASTER) ? window.BOSS_MASTER : [];
  if (!master || !Array.isArray(master.bonuses)) {
    throw new Error('レベル上限マスターを読み込めませんでした。');
  }

  function getDefaultUnlocks() {
    return master.bonuses.reduce((unlocks, bonus) => {
      unlocks[bonus.id] = bonus.type === 'toggle' ? false : 0;
      return unlocks;
    }, {});
  }

  function getBossBonus(bossClearances = {}) {
    const groups = new Map();
    bosses.forEach(boss => {
      if (!boss.ascensionLevels) return;
      const clearedLevel = bossClearances[boss.id];
      const bonus = boss.ascensionLevels[clearedLevel] || 0;
      const group = boss.ascensionGroup || boss.id;
      const groupBonus = groups.get(group) || {
        bonuses: [],
        rule: boss.ascensionGroupBonusRule || 'min'
      };
      groupBonus.bonuses.push(bonus);
      if (boss.ascensionGroupBonusRule) {
        groupBonus.rule = boss.ascensionGroupBonusRule;
      }
      groups.set(group, groupBonus);
    });
    // Shared ascension groups default to requiring every member unless configured otherwise.
    return [...groups.values()].reduce((total, group) =>
      total + (group.rule === 'max'
        ? Math.max(...group.bonuses)
        : Math.min(...group.bonuses)), 0);
  }

  function getUnlockBonus(levelUnlocks = {}) {
    return master.bonuses.reduce((total, bonus) => {
      const value = levelUnlocks[bonus.id];
      if (bonus.type === 'toggle') return total + (value ? bonus.bonus : 0);
      return total + (Number.isInteger(value) ? value : 0);
    }, 0);
  }

  function calculate(survivor) {
    return master.baseLevel +
      getBossBonus(survivor.bossClearances) +
      getUnlockBonus(survivor.levelUnlocks);
  }

  function getBonusBreakdown(survivor) {
    return {
      baseLevel: master.baseLevel,
      bossBonus: getBossBonus(survivor.bossClearances),
      unlockBonus: getUnlockBonus(survivor.levelUnlocks),
      maximumLevel: calculate(survivor)
    };
  }

  window.SurvivorLevelCap = {
    getDefaultUnlocks,
    getBonusBreakdown,
    calculate
  };
})();
