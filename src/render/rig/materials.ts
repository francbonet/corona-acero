import type { Ramps } from './raster';

/**
 * Rampas de 4 tonos (oscuro → claro). Los paños y la piel usan ocres, pardos y grises cálidos.
 */
export const BASE_RAMPS: Ramps = {
  skin: ['#643338', '#a85b42', '#dd9262', '#ffd69a'],
  skinDark: ['#472735', '#783d35', '#b16844', '#e6a566'],
  hair: ['#251523', '#402127', '#753c24', '#b06835'],
  hairBlond: ['#6a4a1c', '#9a7a32', '#c8a24a', '#e0c070'],
  hairRed: ['#4a1c10', '#7a321a', '#a84e26', '#cc6e38'],
  hairGrey: ['#4a4640', '#7a756c', '#a8a296', '#d0cabe'],
  skinPale: ['#793e42', '#b76a53', '#e8a77d', '#ffe1b3'],
  felt: ['#24261c', '#383a2a', '#4e5238', '#686c4a'],
  berry: ['#4a1220', '#8a2434', '#c0394a', '#e8735f'],
  sheepCurl: ['#8a8274', '#b8b0a0', '#d8d2c2', '#ece6d6'],
  eye: ['#120d0a', '#120d0a', '#120d0a', '#2b1d14'],
  straw: ['#635337', '#927850', '#b29a6d', '#cdb488'],
  linen: ['#7a7060', '#b9b09c', '#d8d0bc', '#ece6d6'],
  wool: ['#8a8478', '#c8c0b0', '#e2dccc', '#f4f0e6'],
  undyed: ['#433439', '#826650', '#bea585', '#f4deb2'],
  oliveWool: ['#242b32', '#394935', '#748048', '#bbc173'],
  russetWool: ['#482434', '#823e3a', '#b9603f', '#e69559'],
  slateWool: ['#33383f', '#4b515d', '#6a7480', '#909a9e'],
  gambeson: ['#412d34', '#6f4a36', '#a97746', '#deb579'],
  brown: ['#3b2716', '#5c3d24', '#7a5232', '#9a6c42'],
  pants: ['#261d27', '#453138', '#694935', '#98714c'],
  leather: ['#351a23', '#6d3320', '#a35424', '#d89146'],
  boot: ['#19131d', '#321e23', '#523126', '#80452a'],
  wood: ['#4a2e16', '#7a5232', '#9a6c42', '#b98a58'],
  woodDark: ['#2b1d14', '#4a3018', '#5c3d24', '#74502e'],
  cutWood: ['#735133', '#ac8152', '#d2ab75', '#efd3a0'],
  stone: ['#474843', '#6a6b63', '#99998b', '#c4c3b4'],
  steel: ['#17213b', '#384768', '#859fbe', '#e2f6ff'],
  iron: ['#181b30', '#313651', '#505e78', '#94a6ba'],
  mail: ['#1a1c30', '#343953', '#586887', '#abbccc'],
  gold: ['#592a17', '#ae5a19', '#f5ae2e', '#ffec85'],
  string: ['#b9b09c', '#d8d0bc', '#ece6d6', '#ffffff'],
  monk: ['#3a2a1c', '#5c4430', '#7a5c40', '#96785a'],
  rope: ['#6a5a3a', '#9a8a5a', '#b8a878', '#d4c89a'],
  horse: ['#311925', '#692f25', '#a54e26', '#dc8947'],
  horseGrey: ['#343049', '#696986', '#b3baca', '#fff8df'],
  horseDark: ['#171628', '#37202b', '#633438', '#ad5840'],
  horseDun: ['#4c2827', '#87502d', '#c48c4c', '#f4c778'],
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
