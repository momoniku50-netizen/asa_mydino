function getStatValue(statsObj, keys) {
  for (const key of keys) {
    if (statsObj[key] !== undefined) return parseFloat(statsObj[key]);
  }
  return 0;
}

function linearToSrgb255(val) {
  const v = Math.max(0, Math.min(1, parseFloat(val)));
  const srgb = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.round(srgb * 255);
}

function arkColorRecordFromId(id) {
  if (id === 0) return { id: 0, r: 0, g: 0, b: 0, rawR: 0, rawG: 0, rawB: 0, rawA: 1 };
  const color = getAllArkColors().find(item => item.id === id);
  if (!color) return null;
  const [rawR, rawG, rawB] = color.lin;
  return {
    id, r: linearToSrgb255(rawR), g: linearToSrgb255(rawG), b: linearToSrgb255(rawB),
    rawR, rawG, rawB, rawA: id >= 128 ? 1 : 0
  };
}

function parseIni(text, fileName = '') {
  const data = {};
  let section = '';
  text.split(/\r?\n/).forEach(line => {
    line = line.trim();
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1);
      data[section] = {};
    } else if (line.includes('=') && section) {
      const idx = line.indexOf('=');
      data[section][line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  });

  const info = data['Dino Data'] || data['DinoData'];
  const stats = data['Max Character Status Values'] || data['MaxCharacterStatusValues'];
  const colors = data['Colorization'] || {};
  if (!info || !stats) return null;

  const hp = getStatValue(stats, ['体力', 'Health']);
  const stamina = getStatValue(stats, ['スタミナ', 'Stamina']);
  const oxygen = getStatValue(stats, ['酸素量', 'Oxygen']);
  const food = getStatValue(stats, ['食料', 'Food']);
  const weight = getStatValue(stats, ['重量', 'Weight']);
  const rawMelee = getStatValue(stats, ['近接攻撃力', 'Melee Damage', 'MeleeDamageMultiplier']);
  const meleePct = parseFloat(((1 + rawMelee) * 100).toFixed(1));

  const colorList = [];
  for (let i = 0; i <= 5; i++) {
    const cStr = colors['ColorSet[' + i + ']'];
    if (cStr) {
      const m = cStr.match(/R=([\d.]+),G=([\d.]+),B=([\d.]+)(?:,A=([\d.]+))?/);
      if (m) {
        const [, rStr, gStr, bStr, aStr] = m;
        const rawR = parseFloat(rStr), rawG = parseFloat(gStr), rawB = parseFloat(bStr);
        const rawA = aStr !== undefined ? parseFloat(aStr) : 0;
        colorList.push({ r: linearToSrgb255(rawR), g: linearToSrgb255(rawG), b: linearToSrgb255(rawB), rawR, rawG, rawB, rawA });
      }
    }
  }

  const mutM = parseInt(info.RandomMutationsMale || 0, 10);
  const mutF = parseInt(info.RandomMutationsFemale || 0, 10);
  const dinoClass = info.DinoClass || '';
  const entityId = dinoClass.slice(Math.max(dinoClass.lastIndexOf('.'), dinoClass.lastIndexOf('/')) + 1);
  const species = CREATURE_NAMES_BY_ENTITY_ID.get(entityId) || info.DinoNameTag || '不明';
  const importedAt = Date.now();
  const babyAge = Number.parseFloat(info.BabyAge);
  return {
    id: `${info.DinoID1}_${info.DinoID2}`, fileName, importedAt, name: info.TamedName || '(名前なし)', species, entityId: entityId || null,
    ...(Number.isFinite(babyAge) && babyAge >= 0 && babyAge <= 1
      ? { babyAge, babyAgeAsOf: importedAt }
      : {}),
    genderCode: info.bIsFemale === 'True' ? 'F' : 'M', gender: info.bIsFemale === 'True' ? 'メス ♀' : 'オス ♂',
    level: parseInt(info.CharacterLevel || 0, 10), hp, stamina, oxygen, food, weight, meleePct,
    mutMale: mutM, mutFemale: mutF, mutTotal: mutM + mutF, colors: colorList
  };
}
