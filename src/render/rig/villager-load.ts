import { Resource } from '../../data/resources';
import { type Prim, type Vec3, add, box, disc, ell, grouped, roll, shaped, transformPrims, yaw } from './raster';

interface LoadModel {
  /** Punto de agarre derecho respecto al centro de la carga. */
  readonly grip: Vec3;
  readonly lean: number;
  readonly parts: readonly Prim[];
}

const logGrain: Prim['paint'] = (face, a, b) => {
  if (face === '+v' || face === '-v') return a * a + b * b < 0.27 ? 'wood+' : 'cutWood';
  return Math.abs(a + 0.28 + b * 0.19) < 0.15 ? 'wood' : undefined;
};

const wicker: Prim['paint'] = (face, a, b) => {
  if (face === '+v' || face === '-v') return 'leather';
  const row = Math.floor((b + 1) * 3);
  return (Math.floor((a + 1) * 5 + row * 0.5) + row) % 3 === 0 ? 'straw-' : undefined;
};

const plank: Prim['paint'] = (face, a, b) => {
  if (face === '+v') return 'woodDark';
  if (Math.abs(b + 0.15) < 0.14 || Math.abs(a) > 0.75) return 'woodDark';
  return undefined;
};

const LOADS: Readonly<Record<Resource, LoadModel>> = {
  [Resource.Wood]: {
    grip: [2.28, -0.75, 0.67],
    lean: 4,
    parts: [
      disc([0, -0.21, 0.34], 1.77, 6.7, [1, 0.1, 0.15], 'woodDark', logGrain),
      disc([0.27, 0.94, 0.66], 1.28, 5.85, [1, 0.1, 0.15], 'woodDark', logGrain),
      disc([-0.16, 0.47, -0.53], 1.54, 6.25, [1, 0.1, 0.15], 'woodDark', logGrain),
      disc([0.35, 0.2, 0.1], 2.67, 0.42, [1, 0.1, 0.15], 'rope', (face) => face === '+v' || face === '-v' ? 'woodDark' : undefined),
    ],
  },
  [Resource.Food]: {
    grip: [2.17, 0.52, 0.46],
    lean: 1.5,
    parts: [
      shaped(box([0, -0.42, 0], [4.85, 1.91, 3.14], 'straw', wicker), 'cyl', 0.73),
      shaped(box([0, 0.54, 0], [5.06, 0.43, 3.31], 'straw', () => 'straw+'), 'cyl'),
      ell([-0.78, 0.75, -0.33], [2.52, 1.6, 1.57], 'cutWood', (_face, a, b) => Math.abs(a + b * 0.31) < 0.18 ? 'linen' : undefined),
      ell([1.37, 0.85, -0.22], [1.32, 1.35, 1.26], 'berry'),
      ell([0.58, 0.76, 0.68], [1.53, 1.18, 1.43], 'berry'),
      ell([-0.69, 0.7, 0.77], [1.13, 1.03, 1.01], 'berry'),
    ],
  },
  [Resource.Stone]: {
    grip: [2.27, 0.12, 0.72],
    lean: 5.5,
    parts: [
      box([0, -0.48, 0], [4.96, 1.65, 3.2], 'wood', plank),
      shaped(box([-1.01, 0.59, 0.32], [2.39, 1.84, 1.93], 'stone'), 'rbox', 0.7),
      shaped(box([1.07, 0.61, 0.5], [1.8, 1.4, 1.74], 'stone'), 'rbox', 0.75),
      shaped(box([0.29, 0.88, -0.52], [2.08, 2.05, 1.75], 'stone'), 'rbox', 0.53),
    ],
  },
  [Resource.Gold]: {
    grip: [1.54, -0.37, 1.04],
    lean: 3,
    parts: [
      ell([0, -0.22, 0], [4.03, 3.18, 2.87], 'undyed', (face, a, b) =>
        (face === '+w' || face === '-w') && a > 0.14 && a < 0.38 && b < 0.5 ? 'undyed-' : undefined),
      shaped(box([0.21, 1.07, -0.12], [2.43, 0.92, 1.83], 'undyed'), 'cyl', 0.85),
      shaped(box([0.21, 1.44, -0.12], [2.57, 0.32, 1.97], 'rope'), 'cyl'),
      shaped(box([-0.28, 1.49, 0], [1.14, 1.12, 1.17], 'gold'), 'rbox', 0.64),
      shaped(box([0.62, 1.59, -0.32], [1.26, 1.46, 1.15], 'gold'), 'rbox', 0.74),
    ],
  },
};

/** Ambos brazos apuntan a la misma carga y siguen su balanceo. */
export function villagerLoad(resource: Resource, hipY: number, swing: number) {
  const { grip, lean, parts } = LOADS[resource];
  const origin: Vec3 = [swing * 0.12, hipY + 1.9, 3.27];
  const axis = (p: Vec3) => yaw(roll(p, swing * 3), swing * 2);
  const point = (p: Vec3) => add(origin, axis(p));
  return {
    lean,
    left: point([-grip[0], grip[1], grip[2]]),
    right: point(grip),
    parts: grouped(transformPrims(parts, point, axis), 'load'),
  };
}
