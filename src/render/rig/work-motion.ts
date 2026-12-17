import { grip } from './attack-motion';
import type { HumanPose, Weapon } from './models';

export type Work = 'chop' | 'mine' | 'farm' | 'build' | 'forage' | 'carve';
export const WORK_FRAMES = 10;

// Las herramientas se mueven desde el mango. La segunda mano se desliza por él al descargar el golpe.
// Cada clave da altura y avance de la mano, ángulo del mango, inclinación, giro, flexión y cambio de peso.
type Stroke = readonly [y: number, z: number, angle: number, lean: number, twist: number, bob: number, shift: number];
const STROKES: Record<Exclude<Work, 'forage'>, { tool: Weapon; keys: readonly Stroke[] }> = {
  chop: {
    tool: 'axe',
    keys: [
      [3, 3, 40, 6, 8, 0, 0],
      [4.6, 2.6, 67, 1, 16, 0.1, -0.3],
      [7.7, 3.6, 86, -4, 25, 0.14, -0.6],
      [9.82, 3.35, 108, -7, 29, 0.1, -0.7],
      [8.3, 3.6, 78, -1, 19, 0, -0.35],
      [5.4, 3.65, 53, 10, 4, -0.35, 0.38],
      [3.1, 4.4, 13, 23, -10, -0.8, 0.95],
      [2.85, 4.25, 12, 24, -13, -0.9, 0.95],
      [2.7, 3.8, 15, 20, -8, -0.6, 0.6],
      [2.6, 3.3, 24, 13, -1, -0.3, 0.28],
    ],
  },
  mine: {
    tool: 'pick',
    keys: [
      [2.4, 3, 23, 24, 3, -0.5, 0.2],
      [4.6, 3.4, 52, 13, 7, -0.2, 0],
      [7.5, 3.2, 86, 2, 11, 0, -0.4],
      [10.1, 3.1, 113, -6, 12, 0.16, -0.57],
      [10, 3.3, 104, -5, 10, 0.16, -0.5],
      [6.2, 4, 60, 16, 4, -0.15, 0.15],
      [2.25, 4, -14, 47, -5, -1.32, 0.94],
      [2.16, 4, -13, 48, -5, -1.4, 0.94],
      [2, 3.7, -11, 45, -5, -1.2, 0.78],
      [2, 3.1, 2, 35, -1, -0.92, 0.45],
    ],
  },
  farm: {
    tool: 'hoe',
    keys: [
      [3.2, 2.3, 4, 27, 8, -0.36, -0.3],
      [3.7, 2.8, 11, 24, 7, -0.2, -0.15],
      [4, 3.65, 15, 24, 3, -0.2, 0.17],
      [3.3, 4, 5, 33, -2, -0.57, 0.64],
      [2.6, 3.95, -7, 42, -7, -1.14, 0.86],
      [2.4, 3.7, -11, 43, -8, -1.23, 0.77],
      [2.2, 3.35, -15, 42, -5, -1.16, 0.42],
      [2.1, 2.8, -18, 40, 0, -1.05, 0.05],
      [2.25, 2.3, -19, 37, 5, -0.9, -0.24],
      [2.55, 2.15, -10, 32, 8, -0.67, -0.32],
    ],
  },
  build: {
    tool: 'hammer',
    keys: [
      [4.2, 3.6, 48, 16, 3, -0.3, 0],
      [5.6, 3.4, 73, 12, 6, -0.1, -0.2],
      [7.3, 2.8, 94, 8, 9, 0, -0.35],
      [8.3, 3.25, 99, 7, 10, 0.06, -0.4],
      [6.2, 4.2, 69, 13, 4, -0.18, 0.1],
      [3.55, 5.2, 19, 24, -6, -0.71, 0.67],
      [3.51, 5.2, 18, 24, -6, -0.7, 0.67],
      [4.1, 4.95, 31, 21, -4, -0.58, 0.5],
      [3.65, 4.9, 22, 23, -5, -0.66, 0.6],
      [3.72, 4.2, 32, 20, -1, -0.51, 0.34],
    ],
  },
  carve: {
    tool: 'knife',
    keys: [
      [2.6, 3.2, 23, 45, 4, -2.7, 0.2],
      [3, 3.6, 25, 42, 3, -2.55, 0.4],
      [3.1, 4.3, 21, 44, -1, -2.6, 0.6],
      [2.8, 5, 14, 48, -5, -2.75, 0.8],
      [2.3, 5, 8, 51, -7, -2.9, 0.9],
      [2, 4.7, 5, 53, -6, -2.95, 0.89],
      [1.7, 4.25, 2, 54, -3, -3.1, 0.7],
      [1.5, 3.7, -1, 55, 0, -3.1, 0.45],
      [1.66, 3.2, 4, 53, 3, -3, 0.21],
      [2, 3, 12, 49, 5, -2.85, 0.15],
    ],
  },
};

export function workPose(anim: Work, f: number): HumanPose {
  if (anim === 'forage') {
    // De la rama a la cesta. El codo se recoge y la mano cruza el pecho al soltar las bayas.
    const reach = 0.5 - 0.5 * Math.cos(2 * Math.PI * f / WORK_FRAMES);
    return {
      weapon: 'basket', stance: -1.76, lean: 13 + 28 * reach, twist: 9 - 18 * reach,
      bob: -0.5 - 1.1 * reach, weightShift: reach - 0.2,
      armL: 12, elbowL: 75, grip: grip(-1.75 + 3.38 * reach, 4.1 - reach, 3.9 + 2.27 * reach, 0, 0),
    };
  }
  const { tool, keys } = STROKES[anim];
  const [y, z, angle, lean, twist, bob, shift] = keys[f];
  const both = tool === 'axe' || tool === 'pick' || tool === 'hoe';
  const slide = tool === 'hoe' ? 2.25 : 1.26 + 0.96 * Math.max(0, Math.sin(angle * Math.PI / 180));
  return {
    weapon: tool, stance: -2, lean, twist, bob, weightShift: shift,
    grip: grip(both ? 0.62 : 1.58, y, z, angle, -twist * 0.6 - 6, both ? slide : undefined),
    armL: anim === 'build' ? 56 - lean * 0.45 : 34, elbowL: anim === 'build' ? 21 : 18,
  };
}
