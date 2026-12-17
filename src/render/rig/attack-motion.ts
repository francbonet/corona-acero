import type { HumanPose, Weapon } from './models';
import { add, normalize, pitch, scale, yaw } from './raster';

/** Una pose intermedia entre cada par de las siete claves de combate. */
export const ATTACK_FRAMES = 13;
export const ATTACK_IMPACT = 6;

/** Reproduce el golpe y la recuperación tras el impacto, y reserva el final del ciclo para anticipar el siguiente. */
export function attackFrame(elapsedMs: number, cycleMs: number, frames: number, impact: number, frameMs: number): number {
  const step = Math.min(frameMs, cycleMs / frames);
  const windupStart = cycleMs - impact * step;
  return elapsedMs >= windupStart
    ? Math.min(impact - 1, Math.floor((elapsedMs - windupStart) / step))
    : Math.min(frames - 1, impact + Math.floor(elapsedMs / step));
}

type Poses = readonly [HumanPose, HumanPose, HumanPose, HumanPose, HumanPose, HumanPose, HumanPose];

/** Altura sobre la cadera, inclinación y giro del arma, y posición de la segunda mano sobre el asta. */
export function grip(x: number, y: number, z: number, elevation: number, sweep: number, second?: number): NonNullable<HumanPose['grip']> {
  return { point: [x, y, z], axis: yaw(pitch([0, 0, 1], -elevation), sweep), second };
}

// Guardia, carga de peso, último instante de preparación, impacto, seguimiento, vuelta y guardia.
const SWORD: Poses = [
  { armR: 32, elbowR: 47, tool: 58, armL: 29, elbowL: 45, twist: 12, weightShift: -0.3 },
  { armR: 76, elbowR: 56, tool: 45, armROut: 44, armL: 40, elbowL: 42, twist: 34, weaponYaw: 68, lean: -4, weightShift: -0.58 },
  { armR: 81, elbowR: 25, tool: 10, armROut: 42, armL: 41, elbowL: 43, twist: 18, weaponYaw: 48, weightShift: 0.18 },
  { armR: 87, elbowR: 9, tool: 1, armROut: 16, armL: 39, elbowL: 47, twist: -8, lean: 13, weightShift: 0.86, bob: -0.35 },
  { armR: 60, elbowR: 25, tool: -14, armROut: -25, armL: 26, elbowL: 42, twist: -32, weaponYaw: -39, lean: 13, weightShift: 0.76, bob: -0.52 },
  { armR: 33, elbowR: 39, tool: 10, armL: 26, elbowL: 44, twist: -9, lean: 5, weightShift: 0.28 },
  { armR: 27, elbowR: 44, tool: 45, armL: 28, elbowL: 44, twist: 5 },
];

const GREAT_SWORD: Poses = [
  { grip: grip(1.05, 2.9, 2.9, 50, 5, -1), twist: 1, armL: 30, elbowL: 45 },
  { grip: grip(1.6, 6, 1.8, 77, 12, -1), twist: 15, lean: -5, weightShift: -0.5, armL: 25, elbowL: 41 },
  { grip: grip(0.55, 7.7, 0.85, 109, 16, -1), twist: 15, lean: -8, weightShift: -0.57, armL: 34, elbowL: 42 },
  { grip: grip(0.4, 4.9, 5.85, 17, 0, -1), twist: -4, lean: 14, weightShift: 0.85, bob: -0.45, armL: 36, elbowL: 49 },
  { grip: grip(-0.3, 2.65, 4.4, -26, -16, -1), twist: -15, lean: 17, weightShift: 0.9, bob: -0.6, armL: 32, elbowL: 42 },
  { grip: grip(-0.4, 1.9, 3.2, 12, -19, -1), twist: -8, lean: 8, weightShift: 0.35, armL: 34, elbowL: 38 },
  { grip: grip(0.9, 2.6, 2.75, 43, 4, -1), twist: 1, armL: 30, elbowL: 43 },
];

const KNIFE: Poses = [
  { armR: 22, elbowR: 69, tool: 23, armL: 24, elbowL: 58, twist: 9 },
  { armR: 3, elbowR: 81, tool: 33, armL: 36, elbowL: 51, twist: 19, weightShift: -0.42 },
  { armR: 37, elbowR: 60, tool: 15, armL: 30, elbowL: 50, twist: 11 },
  { armR: 67, elbowR: 24, tool: -3, armL: 26, elbowL: 49, twist: -12, lean: 18, weightShift: 0.9, bob: -0.44 },
  { armR: 56, elbowR: 43, tool: -12, armL: 21, elbowL: 54, twist: -10, lean: 15, weightShift: 0.65 },
  { armR: 16, elbowR: 66, tool: 9, armL: 24, elbowL: 55, twist: 5, lean: 4 },
  { armR: 22, elbowR: 61, tool: 19, armL: 21, elbowL: 56, twist: 6 },
];

const SPEAR: Poses = [
  { grip: grip(1.2, 2.05, 0.1, 15, -12, 3.75), twist: 9, weightShift: -0.12 },
  { grip: grip(1.15, 2.25, -1.1, 9, -9, 3.85), twist: 16, lean: -4, weightShift: -0.55 },
  { grip: grip(1.09, 2.42, 0.75, 5, -7, 3.65), twist: 7, weightShift: 0.25 },
  { grip: grip(0.9, 3.35, 3.15, 8, -8, 2.85), twist: 0, lean: 12, weightShift: 0.87, bob: -0.48 },
  { grip: grip(0.9, 3.04, 2.55, 8, -9, 3.15), twist: -3, lean: 9, weightShift: 0.7, bob: -0.25 },
  { grip: grip(1.1, 2.52, 1.1, 12, -10, 3.5), lean: 4, weightShift: 0.33 },
  { grip: grip(1.2, 2.1, 0.32, 16, -11, 3.75), twist: 7 },
];

const PIKE: Poses = [
  { grip: grip(1.25, 1.65, -0.45, 28, -10, 4.3), lean: 4 },
  { grip: grip(1.3, 1.65, -1.38, 21, -9, 4.5), twist: 10, weightShift: -0.56, bob: -0.2 },
  { grip: grip(1.2, 1.9, -0.2, 9, -9, 4.15), lean: 7, weightShift: 0.12, bob: -0.3 },
  { grip: grip(1.05, 2.62, 2.35, 9, -8, 3.9), lean: 14, weightShift: 0.75, bob: -0.65 },
  { grip: grip(1.12, 2.55, 1.95, 10, -9, 4.0), lean: 12, weightShift: 0.64, bob: -0.54 },
  { grip: grip(1.22, 1.85, 0.28, 16, -11, 4.23), lean: 7, weightShift: 0.17 },
  { grip: grip(1.25, 1.65, -0.22, 24, -10, 4.3), lean: 4 },
];

const HALBERD: Poses = [
  { grip: grip(1.2, 2.45, 1.7, 50, 10, 3.15), twist: 7 },
  { grip: grip(1.25, 3.55, 0.8, 91, 23, 3.25), twist: 18, lean: -5, weightShift: -0.45 },
  { grip: grip(1.0, 5.25, 1.1, 74, 19, 3.15), twist: 14, lean: -4, weightShift: -0.3 },
  { grip: grip(0.65, 3.7, 2.85, 12, -3, 3.15), lean: 15, weightShift: 0.73, bob: -0.5 },
  { grip: grip(0.44, 2.46, 2.65, -14, -17, 2.95), twist: -15, lean: 13, weightShift: 0.87, bob: -0.6 },
  { grip: grip(0.74, 2.02, 1.7, 16, -10, 3.0), twist: -6, lean: 6, weightShift: 0.31 },
  { grip: grip(1.05, 2.36, 1.6, 46, 7, 3.1), twist: 4 },
];

const LANCE: Poses = [
  { grip: grip(2.5, 3.6, 1.85, 43, 8), armL: 42, elbowL: 31 },
  { grip: grip(2.38, 3.5, 1.1, 26, 6), lean: 3, armL: 43, elbowL: 27 },
  { grip: grip(2.42, 4.12, 1.43, 18, 1), lean: 7, armL: 35, elbowL: 35 },
  { grip: grip(2.58, 4.34, 3.77, 15, 0), lean: 13, armL: 35, elbowL: 36, bob: -0.27 },
  { grip: grip(2.41, 3.92, 2.86, 13, 2), lean: 10, armL: 38, elbowL: 33 },
  { grip: grip(2.4, 3.65, 1.85, 28, 8), lean: 4, armL: 41, elbowL: 30 },
  { grip: grip(2.48, 3.6, 1.8, 39, 8), armL: 42, elbowL: 29 },
];

const MOUNTED_CUT: Poses = [
  { grip: grip(3.2, 4.3, 3.6, 54, 7), armL: 37, elbowL: 34, twist: 8 },
  { grip: grip(4.5, 7.8, 2.2, 87, 22), armL: 34, elbowL: 36, twist: 19, lean: -5 },
  { grip: grip(4.1, 9.1, 3.7, 62, 18), armL: 36, elbowL: 34, twist: 13 },
  { grip: grip(3.83, 7.24, 6.61, 11, 18), armL: 37, elbowL: 37, twist: -5, lean: 11, bob: -0.18 },
  { grip: grip(4.63, 3.68, 5.29, -23, 31), armL: 35, elbowL: 35, twist: -13, lean: 12 },
  { grip: grip(3.73, 2.86, 3.56, 12, 21), armL: 38, elbowL: 35, lean: 4 },
  { grip: grip(3.26, 4.23, 3.52, 48, 10), armL: 37, elbowL: 34, twist: 5 },
];

const MOUNTED_SPEAR: Poses = [
  { grip: grip(2.34, 3.45, 1.3, 39, 13), armL: 36, elbowL: 37 },
  { grip: grip(2.45, 5.2, 0.55, 44, 9), twist: 15, lean: -4, armL: 40, elbowL: 35 },
  { grip: grip(2.32, 5.27, 1.7, 12, 7), twist: 9, armL: 39, elbowL: 32 },
  { grip: grip(2.55, 4.92, 5.1, -3, 4), twist: -8, lean: 10, armL: 37, elbowL: 34 },
  { grip: grip(2.65, 4.15, 3.85, -8, 7), twist: -9, lean: 9, armL: 37, elbowL: 34 },
  { grip: grip(2.42, 3.65, 2.3, 22, 11), lean: 4, armL: 37, elbowL: 34 },
  { grip: grip(2.39, 3.45, 1.6, 34, 13), armL: 36, elbowL: 37 },
];

const BOW: Poses = [
  { aim: 0.38, bowPull: 0.05, twist: -7 },
  { aim: 0.73, bowPull: 0.44, twist: -12, weightShift: -0.21 },
  { aim: 1, bowPull: 1, twist: -14, weightShift: -0.18 },
  { aim: 1, twist: -14, weightShift: -0.18 },
  { aim: 0.84, twist: -11, lean: -2 },
  { aim: 0.49, twist: -5, lean: 2 },
  { aim: 0.22, twist: -5, lean: 2 },
];

const LONGBOW: Poses = [
  { aim: 0.37, bowPull: 0, twist: -11, weightShift: -0.35 },
  { aim: 0.91, bowPull: 0.36, twist: -16, lean: -5, weightShift: -0.3 },
  { aim: 1, bowPull: 1, twist: -20, lean: -3, weightShift: -0.14 },
  { aim: 1, twist: -17, lean: -3, weightShift: -0.1 },
  { aim: 0.95, twist: -17, lean: -4, weightShift: 0.04 },
  { aim: 0.61, twist: -12, lean: 1 },
  { aim: 0.28, twist: -10, lean: 1 },
];

const CROSSBOW: Poses = [
  { aim: 0.52, loaded: true, lean: 4 },
  { aim: 0.82, loaded: true, lean: 5, weightShift: 0.25 },
  { aim: 1, loaded: true, lean: 6, weightShift: 0.36 },
  { aim: 1, lean: 5, weightShift: 0.25 },
  { aim: 0.65, lean: 4, weightShift: 0.18 },
  { aim: 0.05, lean: 13, bob: -0.2 },
  { aim: 0.15, loaded: true, lean: 10, weightShift: -0.16 },
];

const ARQUEBUS: Poses = [
  { aim: 0.43, lean: 6, weightShift: -0.24 },
  { aim: 0.81, lean: 6, weightShift: 0.07 },
  { aim: 1, lean: 6, weightShift: 0.25 },
  { aim: 1, thrust: -0.9, lean: -11, weightShift: -0.56, bob: -0.18 },
  { aim: 0.86, thrust: -0.42, lean: -5, weightShift: -0.38 },
  { aim: 0.29, lean: 9, weightShift: 0.16 },
  { aim: 0.07, lean: 12, weightShift: 0.19 },
];

const JAVELIN: Poses = [
  { armR: 109, elbowR: 42, tool: -38, armL: 39, elbowL: 33, twist: 13 },
  { armR: 158, elbowR: 34, tool: -95, armROut: 19, armL: 46, elbowL: 27, twist: 22, lean: -9 },
  { armR: 147, elbowR: 27, tool: -76, armROut: 15, armL: 42, elbowL: 31, twist: 15, lean: -5 },
  { armR: 103, elbowR: 13, armROut: 14, armL: 40, elbowL: 34, twist: -10, lean: 11, weapon: 'none' },
  { armR: 59, elbowR: 19, armL: 38, elbowL: 34, twist: -19, lean: 13, weapon: 'none' },
  { armR: 29, elbowR: 52, armL: 38, elbowL: 32, twist: -6, lean: 3, weapon: 'none' },
  { armR: 49, elbowR: 35, tool: 30, armL: 39, elbowL: 32, twist: 4 },
];

const STAFF: Poses = [
  { armR: 35, elbowR: 35, armL: 24, elbowL: 28 },
  { armR: 56, elbowR: 39, armL: 48, elbowL: 27, lean: -3 },
  { armR: 87, elbowR: 40, armL: 59, elbowL: 34, lean: -4 },
  { armR: 101, elbowR: 29, armL: 70, elbowL: 33, lean: 3 },
  { armR: 93, elbowR: 25, armL: 62, elbowL: 37, lean: 5 },
  { armR: 72, elbowR: 31, armL: 43, elbowL: 29 },
  { armR: 39, elbowR: 35, armL: 25, elbowL: 27 },
];

const FOOT_ATTACKS: Partial<Record<Weapon, { poses: Poses; stance: number }>> = {
  sword: { poses: SWORD, stance: -1.9 },
  bigSword: { poses: GREAT_SWORD, stance: -2.05 },
  knife: { poses: KNIFE, stance: 1.75 },
  spear: { poses: SPEAR, stance: -2.10 },
  pike: { poses: PIKE, stance: -2.2 },
  halberd: { poses: HALBERD, stance: -2.03 },
  bow: { poses: BOW, stance: -1.55 },
  longbow: { poses: LONGBOW, stance: -1.95 },
  crossbow: { poses: CROSSBOW, stance: -1.64 },
  arquebus: { poses: ARQUEBUS, stance: -2.05 },
  staff: { poses: STAFF, stance: -0.7 },
};

const MOUNTED_ATTACKS: Partial<Record<Weapon, Poses>> = {
  spear: MOUNTED_SPEAR,
  sword: MOUNTED_CUT,
  bigSword: MOUNTED_CUT,
  lance: LANCE,
  javelin: JAVELIN,
};

/** Interpola articulaciones antes de construir el cuerpo. El proyectil sólo se suelta en la clave de impacto. */
function sample(poses: Poses, frame: number): HumanPose {
  const i = Math.floor(frame / 2);
  const a = poses[i];
  if (frame % 2 === 0) return a;
  const b = poses[i + 1];
  const pose = { ...a };
  for (const key of ['armR', 'armL', 'elbowR', 'elbowL', 'tool', 'twist', 'weaponYaw', 'lean', 'weightShift',
    'bob', 'aim', 'thrust', 'armLOut', 'armROut'] as const) {
    if (a[key] === undefined && b[key] === undefined) continue;
    const rest = key === 'armLOut' || key === 'armROut' ? 7 : 0;
    pose[key] = ((a[key] ?? rest) + (b[key] ?? rest)) / 2;
  }
  if (a.bowPull !== undefined && b.bowPull !== undefined) pose.bowPull = (a.bowPull + b.bowPull) / 2;
  if (a.grip && b.grip) {
    pose.grip = {
      point: scale(add(a.grip.point, b.grip.point), 0.5),
      axis: normalize(add(a.grip.axis, b.grip.axis)),
      second: a.grip.second !== undefined && b.grip.second !== undefined ? (a.grip.second + b.grip.second) / 2 : undefined,
    };
  }
  return pose;
}

export function attackPose(weapon: Weapon, frame: number, mounted = false, shielded = false): HumanPose {
  if (mounted) return sample(MOUNTED_ATTACKS[weapon] ?? MOUNTED_CUT, frame);
  if (weapon === 'none') return { ...sample(KNIFE, frame), weapon: 'knife', stance: 1.75 };
  const { poses, stance } = FOOT_ATTACKS[weapon] ?? FOOT_ATTACKS.sword!;
  const pose = sample(poses, frame);
  const hold = shielded && weapon === 'bigSword' && pose.grip ? { ...pose.grip, second: undefined } : pose.grip;
  return { ...pose, stance, grip: hold };
}

