import type { Ramps } from './raster';

/**
 * Rampas de 4 tonos (oscuro → claro). Los paños y la piel usan ocres, pardos y grises cálidos.
 */
export const BASE_RAMPS: Ramps = {
  skin: ['#68463d', '#a3745c', '#c89b7b', '#e2ba97'],
  skinDark: ['#483332', '#765045', '#a77458', '#c49572'],
  hair: ['#2b1d14', '#3b2716', '#5c3d24', '#7a5232'],
  hairBlond: ['#6a4a1c', '#9a7a32', '#c8a24a', '#e0c070'],
  hairRed: ['#4a1c10', '#7a321a', '#a84e26', '#cc6e38'],
  hairGrey: ['#4a4640', '#7a756c', '#a8a296', '#d0cabe'],
  skinPale: ['#79564c', '#ae8270', '#cea990', '#ebc8aa'],
  felt: ['#24261c', '#383a2a', '#4e5238', '#686c4a'],
  berry: ['#4a1220', '#8a2434', '#c0394a', '#e8735f'],
  sheepCurl: ['#8a8274', '#b8b0a0', '#d8d2c2', '#ece6d6'],
  eye: ['#120d0a', '#120d0a', '#120d0a', '#2b1d14'],
  straw: ['#635337', '#927850', '#b29a6d', '#cdb488'],
  linen: ['#7a7060', '#b9b09c', '#d8d0bc', '#ece6d6'],
  wool: ['#8a8478', '#c8c0b0', '#e2dccc', '#f4f0e6'],
  undyed: ['#474239', '#77705e', '#a29880', '#c6b99b'],
  oliveWool: ['#343b32', '#545b43', '#758061', '#a0a586'],
  russetWool: ['#483539', '#71504b', '#9d7062', '#c4987d'],
  slateWool: ['#33383f', '#4b515d', '#6a7480', '#909a9e'],
  gambeson: ['#463936', '#665546', '#938267', '#b8a78c'],
  brown: ['#3b2716', '#5c3d24', '#7a5232', '#9a6c42'],
  pants: ['#2e2418', '#4a3a26', '#5e4a32', '#76603e'],
  leather: ['#3b2412', '#6a4224', '#8a5a32', '#a87444'],
  boot: ['#1e140c', '#2b1d14', '#3b2716', '#4f3420'],
  wood: ['#4a2e16', '#7a5232', '#9a6c42', '#b98a58'],
  woodDark: ['#2b1d14', '#4a3018', '#5c3d24', '#74502e'],
  cutWood: ['#735133', '#ac8152', '#d2ab75', '#efd3a0'],
  stone: ['#474843', '#6a6b63', '#99998b', '#c4c3b4'],
  steel: ['#242638', '#50576e', '#97a5bc', '#e7f2fc'],
  iron: ['#24262c', '#3e424c', '#5a5f6c', '#7c8290'],
  mail: ['#272837', '#414558', '#686f7b', '#9cabb2'],
  gold: ['#6a4a12', '#a8782a', '#e3b23c', '#f6dc7a'],
  string: ['#b9b09c', '#d8d0bc', '#ece6d6', '#ffffff'],
  monk: ['#3a2a1c', '#5c4430', '#7a5c40', '#96785a'],
  rope: ['#6a5a3a', '#9a8a5a', '#b8a878', '#d4c89a'],
  horse: ['#3a2212', '#5c3a20', '#8a5a34', '#a8784a'],
  horseGrey: ['#3c3b46', '#787584', '#b9b8b2', '#f4f0e2'],
  horseDark: ['#1e1719', '#38252a', '#553537', '#805044'],
  horseDun: ['#5c4428', '#8e6e40', '#b8945c', '#d4b47c'],
  mane: ['#17131b', '#302430', '#453138', '#694839'],
  muzzle: ['#291f23', '#49383b', '#6b5050', '#977969'],
  hoof: ['#120d0a', '#1e140c', '#2b1d14', '#3b2716'],
  sheepWool: ['#9a9284', '#cfc8b8', '#ece6d6', '#fbf8f0'],
  sheepFace: ['#1a1714', '#2e2a26', '#46403a', '#5c554c'],
  wolf: ['#3a3a38', '#5e5e5a', '#8a8a84', '#b0b0a8'],
  deer: ['#5c3a1c', '#8a5a32', '#b07a48', '#cc9a62'],
  antler: ['#6a5a40', '#9a8a68', '#c8b890', '#e8dcb8'],
  boar: ['#24180f', '#3a2a20', '#5a4030', '#74543e'],
  tusk: ['#b9b09c', '#d8d0bc', '#ece6d6', '#ffffff'],
  hide: ['#4a3420', '#6e5034', '#8e6a46', '#ac8658'],
  smoke: ['#3a3836', '#5a5856', '#7a7876', '#9a9896'],
};

/** Rampa de equipo de 4 tonos a partir de los 3 de la paleta del jugador [oscuro, medio, claro]. */
export function teamRamp(team: readonly [string, string, string]): readonly [string, string, string, string] {
  return [shade(team[0], 0.6), team[0], team[1], team[2]];
}

/** Oscurece un color #rrggbb. */
export function shade(hex: string, k: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
    .toString(16)
    .padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

const playerRamps = new WeakMap<readonly [string, string, string], Ramps>();

/** Mezcla el tinte con la base del tejido para suavizar los colores en superficies amplias. */
function dyedWool(tint: string, wool: string): string {
  const c = Number.parseInt(tint.slice(1), 16);
  const w = Number.parseInt(wool.slice(1), 16);
  const rgb = [16, 8, 0].map((shift) => Math.round(((c >> shift) & 255) * 0.78 + ((w >> shift) & 255) * 0.22));
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Rampas completas de un jugador, con su color pleno y una variante de paño teñido. */
export function rampsFor(team: readonly [string, string, string]): Ramps {
  const cached = playerRamps.get(team);
  if (cached) return cached;
  const t = teamRamp(team);
  const wool = BASE_RAMPS.undyed;
  const ramps: Ramps = {
    ...BASE_RAMPS,
    team: t,
    teamDark: [shade(t[0], 0.8), t[0], t[1], t[2]],
    teamCloth: [dyedWool(t[0], wool[0]), dyedWool(t[1], wool[1]), dyedWool(t[2], wool[2]), dyedWool(t[3], wool[3])],
  };
  playerRamps.set(team, ramps);
  return ramps;
}
