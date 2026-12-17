import { HALF_W } from '../iso';
import type { HumanPose } from './models';

/** Longitud de dos pasos en casillas. La usa también el reloj de marcha del render. */
export const FOOT_STRIDE = 0.64;
export const FOOT_FRAMES = 16;
const TRAVEL = FOOT_STRIDE * Math.SQRT2 * HALF_W;
const SUPPORT = 0.56;

/** Desde el apoyo del talón hasta el despegue, la suela compensa exactamente el avance en el mundo. */
function step(phase: number) {
  const z = TRAVEL * (SUPPORT / 2 - phase);
  if (phase <= SUPPORT) return { z, lift: 0, toe: 0 };
  const t = (phase - SUPPORT) / (1 - SUPPORT);
  const arc = Math.sin(Math.PI * t);
  return {
    z: z + TRAVEL * t * t * (3 - 2 * t),
    lift: arc * (1.55 + 0.5 * Math.cos(Math.PI * t)),
    toe: arc * (11 + 24 * Math.cos(Math.PI * t)),
  };
}

export function walkPose(frame: number, base: HumanPose, swingL: number, swingR: number, loaded: boolean): HumanPose {
  const phase = frame / FOOT_FRAMES;
  const beat = phase * Math.PI * 2;
  const swing = Math.cos(beat - 0.16);
  const support = Math.sin(beat - 0.16);
  const left = step(phase);
  const right = step((phase + 0.5) % 1);
  // Baja al recibir el peso. Al cruzarse las piernas la cadera pasa sobre el pie de apoyo.
  const height = 8.67 + (loaded ? 0.56 : 0.84) * support ** 2;
  return {
    ...base,
    step: { left, right, height, sway: -0.34 * support, swing },
    twist: (base.twist ?? 0) - (loaded ? 3 : 7) * swing,
    lean: (base.lean ?? 0) + 4 + 1.4 * Math.sin(beat * 2 - 0.6),
    armL: (base.armL ?? 0) - swingL * swing,
    armR: (base.armR ?? 0) + swingR * swing,
    elbowL: (base.elbowL ?? 14) + swingL * 0.56 * Math.max(0, -swing),
    elbowR: (base.elbowR ?? 14) + swingR * 0.56 * Math.max(0, swing),
    cloth: 0.48 + 0.17 * Math.sin(beat * 2 - 0.9),
  };
}
