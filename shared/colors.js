const ARK_COLORS = [
  { id: 1, name: "Red", hex: "#FF0000", lin: [1.0, 0.0, 0.0] }, { id: 2, name: "Blue", hex: "#0000FF", lin: [0.0, 0.0, 1.0] },
  { id: 3, name: "Green", hex: "#00FF00", lin: [0.0, 1.0, 0.0] }, { id: 4, name: "Yellow", hex: "#FFFF00", lin: [1.0, 1.0, 0.0] },
  { id: 5, name: "Cyan", hex: "#00FFFF", lin: [0.0, 1.0, 1.0] }, { id: 6, name: "Magenta", hex: "#FF00FF", lin: [1.0, 0.0, 1.0] },
  { id: 7, name: "Light Green", hex: "#C0FFBA", lin: [0.532, 1.0, 0.5] }, { id: 8, name: "Light Grey", hex: "#C8CACA", lin: [0.581, 0.6, 0.594] },
  { id: 9, name: "Light Brown", hex: "#786759", lin: [0.19, 0.137, 0.099] }, { id: 10, name: "Light Orange", hex: "#FFB46C", lin: [1.0, 0.462, 0.15] },
  { id: 11, name: "Light Yellow", hex: "#FFFA8A", lin: [1.0, 0.952, 0.26] }, { id: 12, name: "Light Red", hex: "#FF756C", lin: [1.0, 0.181, 0.15] },
  { id: 13, name: "Dark Grey", hex: "#7B7B7B", lin: [0.2, 0.2, 0.2] }, { id: 14, name: "Black", hex: "#3B3B3B", lin: [0.04, 0.04, 0.04] },
  { id: 15, name: "Brown", hex: "#593A2A", lin: [0.1, 0.039, 0.019] }, { id: 16, name: "Dark Green", hex: "#224900", lin: [0.012, 0.065, 0.0] },
  { id: 17, name: "Dark Red", hex: "#812118", lin: [0.225, 0.011, 0.006] }, { id: 18, name: "White", hex: "#FFFFFF", lin: [1.0, 1.0, 1.0] },
  { id: 19, name: "Dino Light Red", hex: "#FFA8A8", lin: [1.0, 0.4, 0.4] }, { id: 20, name: "Dino Dark Red", hex: "#592B2B", lin: [0.1, 0.02, 0.02] },
  { id: 21, name: "Dino Light Orange", hex: "#FFB694", lin: [1.0, 0.475, 0.3] }, { id: 22, name: "Dino Dark Orange", hex: "#88532F", lin: [0.25, 0.084, 0.025] },
  { id: 23, name: "Dino Light Yellow", hex: "#CACAA0", lin: [0.6, 0.6, 0.36] }, { id: 24, name: "Dino Dark Yellow", hex: "#94946C", lin: [0.3, 0.3, 0.15] },
  { id: 25, name: "Dino Light Green", hex: "#E0FFE0", lin: [0.75, 1.0, 0.75] }, { id: 26, name: "Dino Medium Green", hex: "#799479", lin: [0.195, 0.3, 0.195] },
  { id: 27, name: "Dino Dark Green", hex: "#224122", lin: [0.013, 0.05, 0.013] }, { id: 28, name: "Dino Light Blue", hex: "#D9E0FF", lin: [0.7, 0.75, 1.0] },
  { id: 29, name: "Dino Dark Blue", hex: "#394263", lin: [0.037, 0.052, 0.125] }, { id: 30, name: "Dino Light Purple", hex: "#E4D9FF", lin: [0.78, 0.7, 1.0] },
  { id: 31, name: "Dino Dark Purple", hex: "#403459", lin: [0.049, 0.03, 0.1] }, { id: 32, name: "Dino Light Brown", hex: "#FFE0BA", lin: [1.0, 0.75, 0.5] },
  { id: 33, name: "Dino Medium Brown", hex: "#948575", lin: [0.3, 0.24, 0.18] }, { id: 34, name: "Dino Dark Brown", hex: "#594E41", lin: [0.1, 0.075, 0.05] },
  { id: 35, name: "Dino Darker Grey", hex: "#595959", lin: [0.1, 0.1, 0.1] }, { id: 36, name: "Dino Albino", hex: "#FFFFFF", lin: [1.75, 1.75, 1.75] },
  { id: 37, name: "BigFoot0", hex: "#B79683", lin: [0.48, 0.31, 0.231] }, { id: 38, name: "BigFoot4", hex: "#EADAD5", lin: [0.825, 0.705, 0.668] },
  { id: 39, name: "BigFoot5", hex: "#D0A794", lin: [0.635, 0.393, 0.302] }, { id: 40, name: "WolfFur", hex: "#C3B39F", lin: [0.555, 0.459, 0.352] },
  { id: 41, name: "DarkWolfFur", hex: "#887666", lin: [0.25, 0.185, 0.134] }, { id: 42, name: "DragonBase0", hex: "#A0664B", lin: [0.36, 0.133, 0.067] },
  { id: 43, name: "DragonBase1", hex: "#CB7956", lin: [0.605, 0.193, 0.091] }, { id: 44, name: "DragonFire", hex: "#BC4F00", lin: [0.51, 0.077, 0.0] },
  { id: 45, name: "DragonGreen0", hex: "#79846C", lin: [0.193, 0.235, 0.15] }, { id: 46, name: "DragonGreen1", hex: "#909C79", lin: [0.286, 0.34, 0.192] },
  { id: 47, name: "DragonGreen2", hex: "#A5A48B", lin: [0.385, 0.375, 0.263] }, { id: 48, name: "DragonGreen3", hex: "#74939C", lin: [0.177, 0.296, 0.34] },
  { id: 49, name: "WyvernPurple0", hex: "#787496", lin: [0.191, 0.175, 0.31] }, { id: 50, name: "WyvernPurple1", hex: "#B0A2C0", lin: [0.442, 0.369, 0.535] },
  { id: 51, name: "WyvernBlue0", hex: "#6281A7", lin: [0.122, 0.224, 0.395] }, { id: 52, name: "WyvernBlue1", hex: "#485C75", lin: [0.063, 0.107, 0.18] },
  { id: 53, name: "Dino Medium Blue", hex: "#5FA4EA", lin: [0.116, 0.38, 0.825] }, { id: 54, name: "Dino Deep Blue", hex: "#4568D4", lin: [0.057, 0.139, 0.665] },
  { id: 55, name: "NearWhite", hex: "#EDEDED", lin: [0.85, 0.85, 0.85] }, { id: 56, name: "NearBlack", hex: "#515151", lin: [0.08, 0.08, 0.08] },
  { id: 57, name: "DarkTurquoise", hex: "#184546", lin: [0.006, 0.056, 0.058] }, { id: 58, name: "MediumTurquoise", hex: "#007060", lin: [0.0, 0.165, 0.117] },
  { id: 59, name: "Turquoise", hex: "#00C5AB", lin: [0.0, 0.565, 0.413] }, { id: 60, name: "GreenSlate", hex: "#40594C", lin: [0.048, 0.1, 0.07] },
  { id: 61, name: "Sage", hex: "#3E4F40", lin: [0.045, 0.076, 0.048] }, { id: 62, name: "DarkWarmGray", hex: "#3B3938", lin: [0.041, 0.037, 0.036] },
  { id: 63, name: "MediumWarmGray", hex: "#585554", lin: [0.098, 0.089, 0.086] }, { id: 64, name: "LightWarmGray", hex: "#9B9290", lin: [0.332, 0.292, 0.283] },
  { id: 65, name: "DarkCement", hex: "#525B56", lin: [0.082, 0.105, 0.093] }, { id: 66, name: "LightCement", hex: "#8AA196", lin: [0.258, 0.361, 0.309] },
  { id: 67, name: "LightPink", hex: "#E8B0FF", lin: [0.807, 0.44, 1.0] }, { id: 68, name: "DeepPink", hex: "#FF119A", lin: [1.0, 0.003, 0.328] },
  { id: 69, name: "DarkViolet", hex: "#730046", lin: [0.175, 0.0, 0.06] }, { id: 70, name: "DarkMagenta", hex: "#B70042", lin: [0.479, 0.0, 0.051] },
  { id: 71, name: "BurntSienna", hex: "#7E331E", lin: [0.212, 0.03, 0.009] }, { id: 72, name: "MediumAutumn", hex: "#A93000", lin: [0.402, 0.026, 0.0] },
  { id: 73, name: "Vermillion", hex: "#EF3100", lin: [0.863, 0.027, 0.0] }, { id: 74, name: "Coral", hex: "#FF5834", lin: [1.0, 0.098, 0.031] },
  { id: 75, name: "Orange", hex: "#FF7F00", lin: [1.0, 0.216, 0.0] }, { id: 76, name: "Peach", hex: "#FFA73A", lin: [1.0, 0.392, 0.04] },
  { id: 77, name: "LightAutumn", hex: "#AE7000", lin: [0.429, 0.165, 0.0] }, { id: 78, name: "Mustard", hex: "#949427", lin: [0.301, 0.301, 0.017] },
  { id: 79, name: "ActualBlack", hex: "#171717", lin: [0.005, 0.005, 0.005] }, { id: 80, name: "MidnightBlue", hex: "#191D36", lin: [0.006, 0.009, 0.033] },
  { id: 81, name: "DarkBlue", hex: "#152B3A", lin: [0.004, 0.02, 0.038] }, { id: 82, name: "BlackSands", hex: "#302531", lin: [0.026, 0.014, 0.027] },
  { id: 83, name: "LemonLime", hex: "#A8FF44", lin: [0.397, 1.0, 0.054] }, { id: 84, name: "Mint", hex: "#38E985", lin: [0.036, 0.815, 0.238] },
  { id: 85, name: "Jade", hex: "#008840", lin: [0.0, 0.25, 0.048] }, { id: 86, name: "PineGreen", hex: "#0F552E", lin: [0.002, 0.089, 0.023] },
  { id: 87, name: "SpruceGreen", hex: "#005B45", lin: [0.0, 0.105, 0.056] }, { id: 88, name: "LeafGreen", hex: "#5B9725", lin: [0.105, 0.314, 0.014] },
  { id: 89, name: "DarkLavender", hex: "#5E275F", lin: [0.112, 0.017, 0.114] }, { id: 90, name: "MediumLavender", hex: "#853587", lin: [0.238, 0.032, 0.246] },
  { id: 91, name: "Lavender", hex: "#BD77BE", lin: [0.515, 0.188, 0.521] }, { id: 92, name: "DarkTeal", hex: "#0E404A", lin: [0.002, 0.048, 0.067] },
  { id: 93, name: "MediumTeal", hex: "#105563", lin: [0.002, 0.089, 0.125] }, { id: 94, name: "Teal", hex: "#14849C", lin: [0.004, 0.235, 0.337] },
  { id: 95, name: "PowderBlue", hex: "#82A7FF", lin: [0.227, 0.392, 1.0] }, { id: 96, name: "Glacial", hex: "#ACEAFF", lin: [0.418, 0.823, 1.0] },
  { id: 97, name: "Cammo", hex: "#505118", lin: [0.078, 0.08, 0.006] }, { id: 98, name: "DryMoss", hex: "#766E3F", lin: [0.184, 0.159, 0.047] },
  { id: 99, name: "Custard", hex: "#C0BD5E", lin: [0.533, 0.515, 0.112] }, { id: 100, name: "Cream", hex: "#F4FFC0", lin: [0.905, 1.0, 0.533] }
];

function getAllArkColors() {
  let list = ARK_COLORS;
  if (typeof ARK_EXT_COLORS_1 !== 'undefined') list = list.concat(ARK_EXT_COLORS_1);
  if (typeof ARK_EXT_COLORS_2 !== 'undefined') list = list.concat(ARK_EXT_COLORS_2);
  return list;
}

function findClosestArkColor(r, g, b, rawR = 0, rawG = 0, rawB = 0, rawA = 0) {
  if (rawR === 0 && rawG === 0 && rawB === 0 && rawA >= 0.5) return { id: 0, name: "カラー無し", hex: "transparent", none: true };
  const targetList = rawA >= 0.5 ? getAllArkColors() : ARK_COLORS;
  let closest = targetList.at(0), minDist = Infinity;
  for (const c of targetList) {
    const [lr, lg, lb] = c.lin;
    const dist = Math.hypot(rawR - lr, rawG - lg, rawB - lb);
    const isSame = Math.abs(dist - minDist) <= 0.002;
    if (dist < minDist - 0.002 || (isSame && rawA >= 0.5 && c.id >= 128)) {
      minDist = dist; closest = c;
    }
  }
  return closest;
}

function getArkColorInfo(color) {
  if (Number.isInteger(color.id)) {
    if (color.id === 0) return { id: 0, name: "カラー無し", hex: "transparent", none: true };
    const colorById = getAllArkColors().find(c => c.id === color.id);
    if (colorById) return colorById;
  }
  return findClosestArkColor(color.r, color.g, color.b, color.rawR, color.rawG, color.rawB, color.rawA || 0);
}
