import { HALF_W } from '../iso';
import { type Vec3, add, normalize, pitch, scale } from './raster';

/** Distancia de un ciclo, en casillas. También gobierna la fase que avanza el render. */
export const GALLOP_STRIDE = 1.17;
const SUPPORT = 0.27;
const GROUND_TRAVEL = GALLOP_STRIDE * Math.SQRT2 * HALF_W * SUPPORT;

// Fracción del vuelo, alcance longitudinal (en largos de apoyo), altura (en largos de pata) y giro del casco.
// Las manos se pliegan bajo el pecho durante la suspensión y se estiran antes de aterrizar.
// Los posteriores se recogen debajo del vientre y empiezan el ciclo siguiente.
type SwingKey = readonly [time: number, reach: number, height: number, hoofAngle: number];
const FORE_SWING: readonly SwingKey[] = [
  [0, -0.5, 0, 30],
  [0.13, -0.63, 0.22, 72],
  [0.31, -0.37, 0.49, 88],
  [0.52, -0.02, 0.54, 72],
  [0.75, 0.56, 0.38, 33],
  [0.91, 0.68, 0.12, -10],
  [1, 0.5, 0, -5],
];
const HIND_SWING: readonly SwingKey[] = [
  [0, -0.5, 0, 34],
  [0.14, -0.74, 0.18, 68],
  [0.35, -0.52, 0.42, 59],
  [0.58, 0.14, 0.39, 38],
  [0.81, 0.67, 0.22, 13],
  [1, 0.5, 0, 0],
];

/** Interpola las poses conservando la tangente al atravesar una clave. */
function swingAt(keys: readonly SwingKey[], t: number): readonly [number, number, number] {
  const i = keys.findIndex((key) => key[0] >= t);
  const before = keys[Math.max(0, i - 2)];
  const from = keys[i - 1];
  const to = keys[i];
  const after = keys[Math.min(i + 1, keys.length - 1)];
  const span = to[0] - from[0];
  const u = (t - from[0]) / span;
  const blend = (axis: 1 | 2 | 3): number => {
    const tangentA = (to[axis] - before[axis]) * span / (to[0] - before[0]);
    const tangentB = (after[axis] - from[axis]) * span / (after[0] - from[0]);
    const smooth = u * u * (3 - 2 * u);
    return from[axis] + (to[axis] - from[axis]) * smooth
      + u * (1 - u) * ((1 - u) * tangentA - u * tangentB);
  };
  return [blend(1), Math.max(0, blend(2)), blend(3)];
}

export function gallopBody(phase: number): { bob: number; bodyPitch: number; headDown: number; muzzleTilt: number } {
  const wave = (peak: number) => Math.cos(2 * Math.PI * (phase - peak));
  // Se eleva al reunirse las patas en el aire y baja al recibir el peso sobre los anteriores.
  const bodyPitch = 5.3 * wave(0.58);
  return {
    bob: 0.43 + 0.73 * wave(0.84) + 0.24 * Math.cos(4 * Math.PI * (phase - 0.84)),
    bodyPitch,
    headDown: 5.1 + 4.5 * wave(0.39) - bodyPitch * 0.72,
    muzzleTilt: 2 * wave(0.56) - bodyPitch * 0.75,
  };
}

interface GallopLeg {
  readonly attachment: Vec3;
  readonly upperJoint: Vec3;
  readonly knee: Vec3;
  readonly fetlock: Vec3;
  readonly hoofTop: Vec3;
  readonly sole: Vec3;
  readonly hoofAxis: Vec3;
  readonly hoofHeight: number;
}

/** Articulación entre dos huesos de longitud fija en el plano longitudinal del caballo. */
function legJoint(root: Vec3, target: Vec3, upper: number, lower: number, forward: boolean): Vec3 {
  const span = add(target, scale(root, -1));
  const distance = Math.hypot(...span);
  const axis = normalize(span);
  const along = Math.max(-upper, Math.min(upper, (distance ** 2 + upper ** 2 - lower ** 2) / (2 * distance)));
  const bend: Vec3 = [0, axis[2], -axis[1]];
  const flex = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  return add(add(root, scale(axis, along)), scale(bend, forward ? flex : -flex));
}

export function gallopLeg(root: Vec3, ground: Vec3, phase: number, hind: boolean, lead: boolean, legLen: number): GallopLeg {
  // Galope a la izquierda: posterior derecho, posterior izquierdo, anterior derecho, anterior izquierdo.
  const footfall = (hind ? 0 : 0.28) + (lead ? 0.15 : 0);
  const cycle = (phase + 1 - footfall) % 1;
  // El casco compensa el desplazamiento del sprite mientras soporta peso.
  const planted = cycle <= SUPPORT;
  const supportProgress = cycle / SUPPORT;
  const easeOut = planted ? Math.max(0, (supportProgress - 0.76) / 0.24) ** 2 : 0;
  const [reach, height, hoofAngle] = planted
    ? [0.5 - supportProgress, 0, hind ? 34 * easeOut : -5 + 35 * easeOut]
    : swingAt(hind ? HIND_SWING : FORE_SWING, (cycle - SUPPORT) / (1 - SUPPORT));
  const forward = reach * GROUND_TRAVEL + (lead ? 0.55 : 0);
  const sole = add(ground, [0, height * legLen, forward]);
  const load = planted ? Math.sin(Math.PI * supportProgress) ** 2 : 0;
  return equineLeg(root, sole, hind, legLen, hoofAngle, load);
}

/** También en reposo y al atacar, el casco fija el extremo de la cadena y el cuerpo mueve la articulación superior. */
export function equineLeg(root: Vec3, sole: Vec3, hind: boolean, legLen: number, hoofAngle: number, load: number): GallopLeg {
  const hoofAxis = pitch([0, 1, 0], -hoofAngle);
  const hoofHeight = legLen * 0.112;
  const hoofTop = add(sole, scale(hoofAxis, hoofHeight));
  // La cuartilla cede hacia atrás al cargar peso y se recoge con el casco en vuelo.
  const pastern = pitch([0, 1, 0], -(19 + 27 * load + hoofAngle * 0.73));
  const fetlock = add(hoofTop, scale(pastern, legLen * 0.086));
  const proximalLength = legLen * (hind ? 0.37 : 0.25);
  const upperLength = legLen * (hind ? 0.47 : 0.44);
  const lowerLength = legLen * 0.45;
  const reachLimit = upperLength + lowerLength - 0.035;
  const extension = add(fetlock, scale(root, -1));
  // La escápula y la grupa acompañan al extremo de la zancada. El casco sigue en su sitio.
  const excess = Math.max(0, Math.hypot(...extension) - proximalLength - reachLimit);
  const attachment = add(root, scale(normalize(extension), excess));
  const reachAngle = Math.atan2(sole[2] - attachment[2], attachment[1] - sole[1]) * 180 / Math.PI;
  // El codo queda retrasado respecto al hombro y la babilla por delante de la cadera.
  const upperAngle = hind ? 23 + reachAngle * 0.69 : -15 + reachAngle * 0.91;
  const preferred = add(attachment, scale(pitch([0, -1, 0], -upperAngle), proximalLength));
  const upperJoint = Math.hypot(...add(fetlock, scale(preferred, -1))) > reachLimit
    ? legJoint(attachment, fetlock, proximalLength, reachLimit, hind)
    : preferred;
  const knee = legJoint(upperJoint, fetlock, upperLength, lowerLength, !hind);
  return { attachment, upperJoint, knee, fetlock, hoofTop, sole, hoofAxis, hoofHeight };
}
