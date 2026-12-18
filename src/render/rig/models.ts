import type { Resource } from '../../data/resources';
import { type Prim, type Vec3, add, box, cross, disc, ell, grouped, normalize, pitch, roll, scale, segment, shaped, transformPrims, yaw } from './raster';
import { equineLeg, gallopLeg } from './equine-gallop';
import { villagerLoad } from './villager-load';

/**
 * Modelos de las figuras: personas (con su ropa, casco, arma y escudo), caballos con jinete, animales y
 * máquinas de asedio, construidos con piezas en el espacio del modelo (x a la derecha de la figura,
 * y arriba, z hacia delante; 1 unidad = 1 píxel; los pies en el origen).
 */

export type Weapon =
  | 'none'
  | 'sword'
  | 'bigSword'
  | 'spear'
  | 'pike'
  | 'halberd'
  | 'lance'
  | 'bow'
  | 'longbow'
  | 'crossbow'
  | 'arquebus'
  | 'staff'
  | 'javelin'
  | 'axe'
  | 'pick'
  | 'hoe'
  | 'hammer'
  | 'knife'
  | 'basket';

export type Headgear =
  | 'hair'
  | 'cap'
  | 'coif'
  | 'kettle'
  | 'nasal'
  | 'great'
  | 'sallet'
  | 'openSallet'
  | 'hood'
  | 'turban'
  | 'kerchief'
  | 'chaperon'
  | 'linenCoif'
  | 'felt';

export type HairStyle = 'short' | 'long' | 'bun';

export interface HumanLook {
  /** Material del torso (la túnica, el sobreveste o el corpiño). */
  readonly tunic: string;
  readonly sleeves?: string;
  readonly legs?: string;
  readonly head: Headgear;
  /** Material del casco o el gorro (por defecto acero o tela según el tipo). */
  readonly headMat?: string;
  readonly weapon: Weapon;
  readonly shield?: 'round' | 'kite' | 'pavise' | 'adarga';
  /** Hábito hasta los pies (monje). */
  readonly robe?: boolean;
  /** Vestido hasta los pies (aldeanas). */
  readonly dress?: boolean;
  /** Faldón de la túnica por debajo del cinturón, hasta medio muslo. */
  readonly skirt?: boolean;
  /** Delantal (su material) sobre el vestido o el faldón. */
  readonly apron?: string;
  /** Cinturón de cuero. */
  readonly belt?: boolean;
  /** Bolsa colgada del cinturón. */
  readonly pouch?: boolean;
  /** Banda del color del jugador sobre una armadura de placas. */
  readonly sash?: boolean;
  /** Ribete teñido en el cuello y las bocamangas. */
  readonly trim?: boolean;
  /** Capa a la espalda (su material). */
  readonly cloak?: string;
  readonly hairMat?: string;
  readonly hair?: HairStyle;
  readonly beard?: boolean;
  /** Material de la piel (por defecto 'skin'). */
  readonly skin?: string;
}

export interface HumanPose {
  readonly step?: {
    readonly left: { z: number; lift: number; toe: number };
    readonly right: { z: number; lift: number; toe: number };
    readonly height: number;
    readonly sway: number;
    readonly swing: number;
  };
  readonly headTurn?: number;
  /** Movimiento de las telas por el aire (0 en reposo, 1 al galope). */
  readonly cloth?: number;
  readonly bob?: number;
  readonly legL?: number;
  readonly legR?: number;
  /** Brazos: 0 = colgando, 90 = hacia delante, 180 = arriba. */
  readonly armL?: number;
  readonly armR?: number;
  /** Abrir el brazo hacia fuera (grados). */
  readonly armLOut?: number;
  readonly armROut?: number;
  /** Codo: cuánto se dobla el antebrazo hacia delante (0 = brazo recto). */
  readonly elbowL?: number;
  readonly elbowR?: number;
  /** Ángulo del arma respecto al antebrazo (positivo = hacia delante). */
  readonly tool?: number;
  /**
   * Inclina el arma hacia el lado izquierdo de la figura (grados): una herramienta llevada en diagonal sobre el
   * pecho. Entonces su cabeza se pone de cara, para que se vea de frente.
   */
  readonly toolRoll?: number;
  readonly weaponYaw?: number;
  /** Desplazamiento por el eje del arma. */
  readonly thrust?: number;
  /** Inclinación del torso hacia delante. */
  readonly lean?: number;
  /** Giro del torso sobre los pies plantados. */
  readonly twist?: number;
  /** Posiciones longitudinales de los apoyos. Un número indica una postura simétrica, con el derecho en z = stance. */
  readonly stance?: number | { readonly left: number; readonly right: number };
  readonly weightShift?: number;
  /** Empuñadura respecto a la cadera y sitio de la mano libre a lo largo del arma. */
  readonly grip?: { readonly point: Vec3; readonly axis: Vec3; readonly second?: number };
  /** Caída al morir (0–90). */
  readonly fall?: number;
  /** Rodilla doblada al dar el paso (cuánto se acorta cada pierna). */
  readonly kneeL?: number;
  readonly kneeR?: number;
  /** Montado: piernas abiertas a los lados y cadera a la altura de la silla. */
  readonly seatY?: number;
  /** Arma distinta de la del aspecto (las herramientas de los aldeanos). */
  readonly weapon?: Weapon;
  readonly load?: Resource;
  /** Tensión del arco (0–1); sin valor, la flecha está fuera del arco. */
  readonly bowPull?: number;
  readonly loaded?: boolean;
  /** Cuánto sube el arma de tiro desde la posición de transporte (0–1). */
  readonly aim?: number;
}

/** Gira "hacia delante": de −y hacia +z (un brazo que cuelga y se levanta). */
export function fwd(v: Vec3, deg: number): Vec3 {
  return pitch(v, -deg);
}

const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];
const ARM = 7.1;
const ARM_UPPER = ARM * 0.52;
const ARM_FORE = ARM * 0.48 + 0.16;

/** Altura de la cadera de pie, largo del brazo y altura del centro de la cabeza sobre la cadera. */
const HIP = 10.1;
const THIGH = 5.1;
const SHIN = 4.85;
const HEAD_ABOVE_HIP = 10.2;
const HEAD: Vec3 = [2.91, 3.32, 3.08];
/** Altura de lo alto de la cabeza de una persona de pie (para encuadrar los retratos). */
export const HEAD_TOP = HIP + HEAD_ABOVE_HIP + HEAD[1] / 2;

/** Dirección de un miembro que cuelga, levantado `a` grados hacia delante y abierto `out` hacia su lado. */
function limb(a: number, out: number, side: number): Vec3 {
  return roll(fwd(DOWN, a), side * out);
}

/** Cilindro que se estrecha hacia la punta (brazos, piernas, cuellos). */
function cyl(from: Vec3, dir: Vec3, len: number, thick: number, depth: number, mat: string, taper: number, paint?: Prim['paint'], group?: string): Prim {
  return { ...shaped(segment(from, dir, len, thick, depth, mat, paint), 'cyl', taper), group };
}

/**
 * Trama en la malla, juntas en las placas y costuras longitudinales en el gambesón.
 */
function weave(mat: string, rows: number): Prim['paint'] {
  if (mat === 'mail') return (_f, a, b) => (((Math.floor((a + 1) * 2) + Math.floor((b + 1) * rows * 0.5)) & 3) === 1 ? 'mail+' : undefined);
  if (mat === 'steel') return (f, _a, b) => (f !== '+v' && f !== '-v' && b < -0.3 && b > -0.48 ? 'steel-' : undefined);
  if (mat === 'gambeson') return (f, a) => (f !== '+v' && f !== '-v' && Math.abs(((a + 1) * 2.5) % 1 - 0.5) < 0.14 ? 'gambeson-' : undefined);
  return undefined;
}

/** Junta dos dibujos: el primero manda donde pinta algo. */
function both(a: Prim['paint'], b: Prim['paint']): Prim['paint'] {
  if (!a) return b;
  if (!b) return a;
  return (face, x, y) => a(face, x, y) ?? b(face, x, y);
}

/** El borde de cuero separa la vuelta de la bota de la tela del pantalón. */
const bootPaint: Prim['paint'] = (face, _a, b) => {
  if (face === '-v' || b < 0.06) return 'boot';
  return b < 0.27 ? 'leather' : undefined;
};

/** La ceja y la nariz comparten la sombra. El pelo y la barba se leen como masas. */
function headPaint(skin: string, hair: string | null, beard: string | null, bareHead: boolean): Prim['paint'] {
  return (face, a, b) => {
    if (face === '+w') {
      const x = Math.abs(a);
      if (b > -0.14 && b < 0.19 && x > 0.18 && x < 0.92) return 'eye';
      if (b >= 0.19 && b < 0.34 && x > 0.18) return `${skin}-`;
      if (b < -0.37 && b > -0.56 && x < 0.48) return `${skin}-`;
      if (beard && b < -0.4) return beard;
      if (a > 0.1 && a < 0.36 && b > -0.38 && b < 0.08) return `${skin}-`;
      if (hair && b > (bareHead ? 0.53 + a * 0.23 : 0.7)) return hair;
      return undefined;
    }
    // En las caras ±u, a es la coordenada hacia delante y b la vertical.
    if (face === '+u' || face === '-u') {
      if (a > 0.61 && b < 0.22 && b > -0.12) return 'hair';
      if (beard && b < -0.3 && a > 0.15) return beard;
    }
    if (!hair) return undefined;
    if (face === '+v' || face === '-w') return hair;
    if ((face === '+u' || face === '-u') && (b > (bareHead ? 0.14 + a * 0.42 : 0.15) || a < -0.4)) return hair;
    return undefined;
  };
}

/** Pie: una bota que asoma hacia delante al final de la pierna. */
function foot(end: Vec3, toe: number): Prim {
  const boot = shaped(box(add(end, pitch([0, 0.43, 0.38], toe)), [1.48, 0.86, 2.38], 'boot',
    (face, _a, b) => face === '-v' || b < -0.38 ? 'hoof' : undefined), 'oval', 1.08);
  return { ...boot, v: pitch(boot.v, toe), w: pitch(boot.w, toe) };
}

/** Persona entera en una pose. */
export function human(look: HumanLook, pose: HumanPose = {}): Prim[] {
  const P: Prim[] = [];
  const seated = pose.seatY !== undefined;
  const stance = seated ? undefined : pose.stance;
  const weightShift = stance === undefined ? 0 : pose.weightShift ?? 0;
  const step = pose.step;
  const sway = step?.sway ?? 0;
  const hipY = (pose.seatY ?? step?.height ?? (stance === undefined ? HIP : 9.05)) + (pose.bob ?? 0);
  const legs = look.legs ?? 'pants';
  const skin = look.skin ?? 'skin';
  const gown = (look.robe || look.dress) && !seated;

  // Piernas, con muslo y espinilla. Montadas, el muslo va hacia delante sobre el caballo y la espinilla cuelga
  // por su costado; de pie, la que avanza dobla la rodilla y así el paso también se ve de frente.
  const legTex = weave(legs, 5);
  const armored = legs === 'steel' || legs === 'mail';
  const greave: Prim['paint'] = (face, a, b) => {
    if (b < -0.54 || face === '-v') return 'boot';
    if (face === '-w' || b > 0.64) return 'iron';
    if (face === '+w' && Math.abs(a) < 0.28) return 'steel+';
    return undefined;
  };
  const leg = (side: number, from: Vec3, thighDir: Vec3, shinDir: Vec3, toe = 0) => {
    const group = seated ? `riderLeg${side}` : `leg${side}`;
    const thigh = segment(add(from, scale(thighDir, -0.37)), thighDir, THIGH + 0.73, 2.38, 2.63, legs, legTex);
    const knee = add(from, scale(thighDir, THIGH - 0.2));
    const shin = segment(knee, shinDir, SHIN, 1.96, 2.07, armored ? 'steel' : legs, armored ? greave : bootPaint);
    P.push({ ...shaped(thigh, 'oval', 0.63), group }, { ...shaped(shin, 'oval', 0.55), group });
    if (armored) {
      P.push({ ...ell(add(knee, [side * 0.18, 0, 0.4]), [2.05, 2.07, 1.63], 'steel'), group });
    }
    P.push({ ...foot(add(knee, scale(shinDir, SHIN)), toe), group });
  };
  if (seated) {
    for (const side of [-1, 1]) leg(side, [side * 2.12, hipY + 0.6, 0.36], roll(fwd(DOWN, 56), side * 27), roll(fwd(DOWN, -21), side * 5));
  } else if (step || stance !== undefined) {
    for (const side of [-1, 1]) {
      const start: Vec3 = [side * 1.03 + sway, hipY, weightShift];
      const stride = side < 0 ? step?.left : step?.right;
      const z = typeof stance === 'number' ? side * stance : side < 0 ? stance?.left : stance?.right;
      const end: Vec3 = stride ? [side * 0.98, stride.lift, stride.z] : [side * 1.3, 0, z ?? 0];
      const span = add(end, scale(start, -1));
      const knee = bentJoint(start, normalize(span), Math.hypot(...span), THIGH - 0.2, SHIN, [side * 0.25, 0, 1]);
      leg(side, start, normalize(add(knee, scale(start, -1))), normalize(add(end, scale(knee, -1))), stride?.toe);
    }
    P.push({ ...ell([sway, hipY + 0.3, weightShift], [4, 2.3, 2.8], legs), group: 'hips' });
  } else {
    const legL = pose.legL ?? 0;
    const legR = pose.legR ?? 0;
    for (const [side, a, knee] of [
      [-1, legL, pose.kneeL ?? Math.max(0, legL) * 0.05],
      [1, legR, pose.kneeR ?? Math.max(0, legR) * 0.05],
    ] as const) {
      // `knee` (0–1,6) es cuánto se dobla la rodilla: la espinilla se va hacia atrás.
      const bend = knee * 24;
      leg(side, [side * 1.03, hipY, 0], limb(a, 0, side), limb(a - bend, 0, side));
    }
    // Cadera: une los muslos.
    P.push({ ...ell([0, hipY + 0.3, 0], [4, 2.3, 2.8], legs), group: 'hips' });
  }

  // Hábito o vestido hasta los pies: un cono que se abre hacia el bajo, con el delantal por delante.
  if (gown) {
    const top = hipY + 1.2;
    const bottom = (look.dress ? 0.9 : 0.6) + Math.abs(step?.swing ?? 0) * 0.68;
    const apron = look.apron;
    P.push({
      ...shaped(
        box([sway * 0.6, (top + bottom) / 2, weightShift * 0.55], [3.9, top - bottom, 3.35 + Math.abs(step?.swing ?? 0) * 1.68], look.tunic, (face, a, b) => {
          if (face === '+v' || face === '-v') return undefined;
          if (b < -0.83) return look.robe ? 'brown' : 'teamDark';
          if (apron && face === '+w' && Math.abs(a) < 0.67 && b > -0.74) return Math.abs(a - b * 0.22) < 0.16 ? `${apron}-` : apron;
          if (Math.abs(a + 0.35 - b * (0.18 + (step?.swing ?? 0) * 0.25)) < 0.15 || Math.abs(a - 0.72) < 0.13) return `${look.tunic}-`;
          return undefined;
        }),
        'oval',
        look.dress ? 1.92 : 1.62,
      ),
      group: 'torso',
    });
  }

  // El faldón acompaña a los muslos. Se abre sobre la zancada y sus pliegues
  // se desplazan con la pierna adelantada, incluso con el tronco inclinado.
  if (look.skirt && !gown && !seated) {
    const swing = step?.swing ?? 0;
    const apron = look.apron;
    const skirt = box([sway, hipY - 0.83, weightShift + 0.29], [4.23, 4.46, 3.75 + 1.76 * Math.abs(swing)], look.tunic, (face, a, b) => {
      if (face === '+v' || face === '-v') return undefined;
      if (apron && face === '+w' && Math.abs(a) < 0.5 && b > -0.85) return apron;
      if (b < -0.64) return look.trim ? 'teamCloth' : 'leather';
      if (face === '+w' && Math.abs(a + swing * 0.28) < 0.13 - 0.12 * b) return 'pants';
      return Math.abs(a - b * 0.32 - swing * 0.19) < 0.22 ? `${look.tunic}-` : undefined;
    });
    P.push({ ...shaped(skirt, 'oval', 1.43), group: 'torso' });
  }

  // El pecho sobresale sobre la cintura. El cinturón ciñe la unión con la cadera.
  const upper: Prim[] = [];
  const torsoPaint: Prim['paint'] = (face, a, b) => {
    if (face === '+v' || face === '-v') return undefined;
    if (look.sash && (face === '+w' || face === '-w') && Math.abs(a + b * 0.93) < 0.42) return 'team';
    if (look.tunic === 'teamCloth' && face === '+w') {
      if (b > 0.49 && Math.abs(a) < b - 0.27) return 'undyed';
      if (Math.abs(a) < 0.22) return 'teamDark';
    }
    if (look.tunic === 'steel' && b < -0.47) return 'iron';
    if (look.trim && b > 0.53 && Math.abs(a) < (face === '+w' ? 0.55 : 0.76)) return 'team';
    if (look.apron && look.dress && face === '+w' && Math.abs(a) < 0.5 && b < -0.2) return look.apron;
    return undefined;
  };
  const plate = look.tunic === 'steel';
  const chest = box([0, hipY + 4.46, 0.13], [plate ? 6.24 : 5.86, 6.95, plate ? 4.93 : 4.41],
    look.tunic, both(torsoPaint, weave(look.tunic, 7)));
  upper.push({ ...shaped(chest, 'oval', 0.61), group: 'torso' });
  upper.push({ ...shaped(box([0, hipY + 0.73, 0], [3.84, 3.28, 3.22], plate ? 'iron' : look.tunic,
    plate ? (_face, _a, b) => b < -0.51 ? 'steel' : undefined : undefined), 'oval', 1.25), group: 'torso' });
  if (look.belt || look.robe || plate || look.dress) {
    const belt = look.robe ? 'rope' : look.dress || plate ? 'team' : 'leather';
    upper.push(shaped(box([0, hipY + 1.53, 0.06], [4.63, look.robe ? 0.57 : 1.08, 3.91], belt,
      (face, a) => face === '+w' && Math.abs(a) < 0.33 && !look.robe ? 'gold' : undefined), 'cyl', 1.04));
  }
  if (look.sash && !seated) {
    // Los dos extremos de la banda caen sobre la cadera y se abren al correr.
    const breeze = pose.cloth ?? 0;
    for (const side of [-1, 1]) {
      upper.push(cyl([side * 1.92, hipY + 1.81, -0.18], [side * 0.18, -1, -0.32 - breeze],
        side < 0 ? 5.84 : 4.65, 1.38, 2.61, 'team', 0.72,
        (_face, _a, b) => b < -0.67 ? 'gold' : undefined, 'sash'));
    }
  }
  if (look.pouch) upper.push(shaped(box([1.85, hipY - 0.37, 1.36], [1.82, 2.08, 1.33], 'leather',
    (_f, a, b) => b > 0.15 ? 'leather+' : Math.abs(a) < 0.25 && b > -0.24 ? 'gold' : undefined), 'rbox'));
  if (look.weapon === 'none') {
    // Pañuelo de la corona, visible también por la espalda y cuando el aldeano va cargado.
    upper.push(shaped(box([0, hipY + 7.42, 0], [3.67, 1.48, 3.21], 'team'), 'oval', 1.41));
    upper.push(cyl([0, hipY + 7.42, 1.48], [0, -1, 0.31], 2.53, 3.57, 1.32, 'team', 0.08));
    upper.push(cyl([0.72, hipY + 7.27, -1.53], normalize([0.5, -1, -0.3 - (pose.cloth ?? 0)]),
      2.9, 1.45, 0.72, 'teamCloth', 0.48));
  }
  if (look.tunic === 'steel' || look.sleeves === 'mail') {
    upper.push(shaped(box([0, hipY + 7.36, 0], [4.1, 1.25, 3.54], 'mail', weave('mail', 2)), 'cyl', 1.22));
  }
  if (look.cloak) {
    const wind = pose.cloth ?? 0;
    const cape: Vec3 = [0, hipY + 7.42, -1.47];
    const axis = normalize([0, -1, -0.38 - wind * 0.87]);
    const folds: Prim['paint'] = (face, a, b) => {
      if (b < -0.78) return 'gold';
      if (face === '-w' && (Math.abs(a + 0.39 + 0.18 * b) < 0.16 || Math.abs(a - 0.55) < 0.17)) return `${look.cloak}-`;
      return undefined;
    };
    upper.push(cyl(cape, axis, 5.2, 5.34, 1.4, look.cloak, 1.16, undefined, 'cloak'));
    const hem = add(cape, scale(axis, 4.62));
    // Pliegues del vuelo con distinta longitud y un pequeño desfase en el borde libre.
    for (const fold of [-1, 0, 1]) {
      const flow = normalize([fold * 0.13 + sway * 0.55, -1 + wind * 0.15, -0.3 - wind * (0.78 - fold * 0.24)]);
      upper.push(cyl(add(hem, [fold * 1.77, 0, 0]), flow, (seated ? 5.2 : 4.62) - 0.76 * fold,
        2.8, 1.11, look.cloak, 0.96, folds, 'cloak'));
    }
  }
  if (look.weapon === 'bow' || look.weapon === 'longbow') upper.push(...arrowBag(hipY, look.weapon === 'longbow'));
  if (look.weapon === 'arquebus') upper.push(...bandolier(hipY));
  upper.push(cyl([0, hipY + 9.1, 0.31], [0, -1, -0.19], 2.25, 1.53, 1.62, skin, 1.24));
  // La mirada sigue al objetivo mientras los hombros giran y el tronco se inclina.
  const neck: Vec3 = [0, hipY + 7.7, 0];
  const nape: Vec3 = [0, hipY + 7.7, 0.37];
  const gaze = (v: Vec3) => yaw(pitch(v, -(pose.lean ?? 0) * 0.58), (pose.headTurn ?? 0) - (pose.twist ?? 0) * 0.84);
  upper.push(...transformPrims(headgear(look, hipY + HEAD_ABOVE_HIP, pose.cloth ?? 0),
    (p) => add(nape, gaze(add(p, scale(neck, -1)))), gaze));

  // Brazos (con el hombro redondeado) y manos.
  const shoulderY = hipY + 6.37;
  const sleeves = look.sleeves ?? look.tunic;
  const dirR = limb(pose.armR ?? 0, pose.armROut ?? 7, 1);
  const dirL = limb(pose.armL ?? 0, pose.armLOut ?? 7, -1);
  const shoulderR: Vec3 = [2.25, shoulderY, 0];
  const shoulderL: Vec3 = [-2.25, shoulderY, 0];
  const held = pose.weapon ?? look.weapon;
  const ranged = rangedGrip(held, hipY, pose);
  const load = pose.load === undefined ? undefined : villagerLoad(pose.load, hipY, step?.swing ?? 0);
  const grip = pose.grip;
  const right = load?.right ?? ranged?.right ?? (grip && add(grip.point, [0, hipY, 0]));
  const left = load?.left ?? ranged?.left ?? (grip?.second !== undefined && right ? add(right, scale(grip.axis, grip.second)) : undefined);
  const armR = right
    ? reachArm(shoulderR, right, [1, load ? -1 : (pose.bowPull ?? 0) > 0.6 ? 0.15 : -0.7, -0.35], sleeves, skin, 'armR', (load || grip) && look.trim)
    : arm(shoulderR, dirR, pose.elbowR ?? 0, sleeves, skin, 'armR', look.trim);
  const armL = left
    ? reachArm(shoulderL, left, [-0.55, -1, -0.3], sleeves, skin, 'armL', (load || grip) && look.trim)
    : arm(shoulderL, dirL, pose.elbowL ?? 0, sleeves, skin, 'armL', look.trim);
  const toolDir = grip?.axis ?? ranged?.axis ?? yaw(roll(fwd(armR.fore, pose.tool ?? 0), pose.toolRoll ?? 0), pose.weaponYaw ?? 0);
  upper.push(...armR.prims, ...armL.prims, ...(load?.parts ?? weapon(held, armR.hand, armL.hand, toolDir, pose)));
  if (look.shield && !(pose.fall && pose.fall >= 70)) {
    const pieces = shield(look.shield, armL.hand, hipY);
    upper.push(...(look.shield === 'pavise' ? pieces : transformPrims(pieces,
      (p) => add(armL.hand, yaw(add(p, scale(armL.hand, -1)), 33)),
      (v) => yaw(v, 33),
    )));
  }

  const lean = (pose.lean ?? 0) + (load?.lean ?? 0);
  const twist = pose.twist ?? 0;
  const pivot: Vec3 = [0, hipY, 0];
  const moveUpper = (v: Vec3) => pitch(yaw(v, twist), lean);
  const center: Vec3 = [sway, hipY, weightShift];
  P.push(...(lean || twist || weightShift || sway ? transformPrims(upper, (p) => add(center, moveUpper(add(p, scale(pivot, -1)))), moveUpper) : upper));

  const fall = pose.fall ?? 0;
  if (!fall) return P;
  // Cae de espaldas girando sobre los talones, y se desplaza para quedar tendida en el centro de su casilla.
  const heel: Vec3 = [0, 0, -1.6];
  const shift: Vec3 = [0, 0, (fall / 90) * 11];
  return transformPrims(P, (p) => add(add(heel, pitch(add(p, scale(heel, -1)), -fall)), shift), (v) => pitch(v, -fall));
}

/**
 * Brazo desde el hombro: recto (una pieza) o doblado por el codo (brazo y antebrazo). Devuelve dónde queda la
 * mano y hacia dónde apunta el antebrazo (de ahí sale el arma).
 */
function arm(shoulder: Vec3, dir: Vec3, elbow: number, sleeves: string, skin: string, group: string, trim?: boolean) {
  const joint = add(shoulder, scale(dir, ARM_UPPER));
  const fore = elbow ? fwd(dir, elbow) : dir;
  const hand = add(joint, scale(fore, ARM_FORE));
  return drawArm(shoulder, joint, hand, sleeves, skin, group, trim);
}

/** Sitúa la mano en el arma y dobla el codo hacia el exterior, conservando el largo del brazo. */
function reachArm(shoulder: Vec3, target: Vec3, bend: Vec3, sleeves: string, skin: string, group: string, trim?: boolean) {
  const reach = add(target, scale(shoulder, -1));
  const axis = normalize(reach);
  const distance = Math.min(Math.hypot(...reach), ARM_UPPER + ARM_FORE - 0.01);
  const joint = bentJoint(shoulder, axis, distance, ARM_UPPER, ARM_FORE, bend);
  const hand = add(shoulder, scale(axis, distance));
  return drawArm(shoulder, joint, hand, sleeves, skin, group, trim);
}

function bentJoint(root: Vec3, axis: Vec3, distance: number, upper: number, lower: number, bend: Vec3): Vec3 {
  const along = (distance ** 2 + upper ** 2 - lower ** 2) / (2 * distance);
  const outward = normalize(cross(axis, cross(bend, axis)));
  return add(add(root, scale(axis, along)), scale(outward, Math.sqrt(Math.max(0, upper ** 2 - along ** 2))));
}

function drawArm(shoulder: Vec3, joint: Vec3, hand: Vec3, sleeves: string, skin: string, group: string, trim?: boolean) {
  const dir = normalize(add(joint, scale(shoulder, -1)));
  const fore = normalize(add(hand, scale(joint, -1)));
  const tex = weave(sleeves, 3);
  const plate = sleeves === 'steel';
  const rolled = sleeves === 'undyed' || sleeves === 'oliveWool' || (sleeves === 'russetWool' && trim);
  const bracer: Prim['paint'] = (_face, _a, b) => {
    if (b < -0.57) return trim ? 'team' : plate ? 'gold' : 'boot';
    if (b < 0.26 && !plate && !rolled && sleeves !== 'monk') return 'leather';
    return undefined;
  };
  const shoulderPaint: Prim['paint'] = (face, _a, b) => {
    if (face === '+v') return undefined;
    if (plate) return b < -0.53 ? 'iron' : b < -0.19 ? 'gold' : undefined;
    return sleeves === 'mail' && b < -0.22 ? 'teamDark' : undefined;
  };
  const shoulderPiece = box(add(shoulder, scale(dir, 0.23)), plate ? [3.45, 3.18, 3.62] : [2.4, 2.45, 2.62],
    sleeves === 'mail' ? 'iron' : sleeves, shoulderPaint);
  const sleeve = segment(shoulder, dir, ARM_UPPER + 0.49, rolled ? 2.61 : 2.09, rolled ? 2.76 : 2.15, sleeves,
    rolled ? (_f, _a, b) => b < -0.42 ? 'linen' : undefined : tex);
  const forearm = segment(add(joint, scale(fore, -0.31)), fore, ARM_FORE + 0.35, 1.85, 1.97,
    rolled ? skin : sleeves, both(bracer, tex));
  return {
    prims: [
      { ...shaped(shoulderPiece, 'oval', plate ? 1.17 : 0.93), group },
      { ...shaped(sleeve, 'oval', 0.74), group },
      { ...shaped(forearm, 'oval', plate ? 0.79 : 0.55), group },
      { ...ell(hand, [1.34, 1.58, 1.44], plate ? 'iron' : skin), group },
    ],
    hand,
    fore,
  };
}

function arrowBag(hipY: number, longbow: boolean): Prim[] {
  const axis = normalize(longbow ? [0.07, 0.93, 0.36] : [0.29, 1, -0.22]);
  const base: Vec3 = longbow ? [2.91, hipY - 5.3, -0.92] : [0.98, hipY - 0.8, -2.04];
  const length = longbow ? 6.8 : 7.75;
  const mat = longbow ? 'undyed' : 'leather';
  const parts: Prim[] = [
    cyl(base, axis, length, longbow ? 1.73 : 1.82, 1.55, mat, 1.15,
      (face, _a, b) => face === '-v' ? 'woodDark' : b < -0.69 ? 'leather' : undefined, 'arrowBag'),
  ];
  const mouth = add(base, scale(axis, length - 0.5));
  for (const [x, z, height] of [[-0.44, 0.1, 2.45], [0.48, 0.22, 3.15], [0.04, -0.24, 2.81]] as const) {
    const root = add(mouth, [x, 0, z]);
    parts.push(cyl(root, axis, height, 0.32, 0.32, 'wood', 1, undefined, 'arrowBag'));
    parts.push(shaped(segment(add(root, scale(axis, height - 1.13)), axis, 1.05, 0.77, 0.36, 'linen'), 'rbox', 0.65));
  }
  if (!longbow) parts.push(cyl([-1.85, hipY + 6.52, 1.27], normalize([0.57, -1, 0]), 6.43, 0.72, 0.48, 'leather', 1));
  return parts;
}

function bandolier(hipY: number): Prim[] {
  const strap = normalize([0.72, -1, 0]);
  const top: Vec3 = [-1.96, hipY + 6.75, 1.29];
  const parts: Prim[] = [segment(top, strap, 6.9, 0.63, 0.45, 'leather')];
  for (const offset of [2.08, 3.42, 4.77]) {
    const tie = add(add(top, scale(strap, offset)), [0.19, 0, 0.36]);
    parts.push(cyl(tie, normalize([0.15, -1, 0.12]), 1.34, 0.73, 0.68, 'wood', 0.75,
      (_f, _a, b) => b > 0.47 ? 'rope' : undefined));
  }
  return parts;
}

interface RangedGrip {
  readonly left: Vec3;
  readonly right?: Vec3;
  readonly axis: Vec3;
}

/** Posiciones de las manos y dirección del arma, compartidas por su geometría y los brazos. */
function rangedGrip(kind: Weapon, hipY: number, pose: HumanPose): RangedGrip | undefined {
  const aim = pose.aim ?? 0;
  if (kind === 'bow' || kind === 'longbow') {
    const released = pose.bowPull === undefined && aim >= 0.8;
    const pull = pose.bowPull ?? (released ? 1 : 0);
    return {
      left: [-2.32 + 1.97 * aim, hipY + 3.75 + 3.66 * aim, 6.04 + 0.22 * aim],
      right: aim ? [-1.25 - 0.57 * pull, hipY + 2.55 + 5.2 * aim + 0.49 * pull, 2.1 + 2.23 * aim - 2.97 * pull - (released ? 0.82 : 0)] : undefined,
      axis: normalize([0.3 * (1 - aim) + (pose.twist ?? 0) * -0.015, 0, 1]),
    };
  }
  if (kind === 'arquebus') {
    const axis = normalize([0.78 * (1 - aim), 0.59 - 0.53 * aim, 1]);
    const grip: Vec3 = [-0.5 + 1.24 * aim, hipY + 2.85 + 4.42 * aim, 2.05 + 0.33 * aim];
    const right = add(grip, scale(axis, pose.thrust ?? 0));
    return { right, left: add(add(right, scale(axis, 3.9)), [0, -0.43, 0]), axis };
  }
  if (kind === 'crossbow') {
    const axis = normalize([0.16 * (1 - aim), -0.34 + 0.39 * aim, 1]);
    const right: Vec3 = [0.26, hipY + 3.3 + 3.7 * aim, 2.3 + 0.74 * aim];
    return { right, left: add(add(right, scale(axis, 2.75)), [-0.35, -0.28, 0]), axis };
  }
  return undefined;
}

/** Gorros, cascos y peinados sobre la cabeza (centrada en `y`). */
function headgear(look: HumanLook, y: number, cloth: number): Prim[] {
  const out: Prim[] = [];
  const hair = look.hairMat ?? 'hair';
  const skin = look.skin ?? 'skin';
  const covered = look.head === 'hood' || look.head === 'chaperon' || look.head === 'coif' || look.head === 'kerchief';
  if (look.head !== 'great') {
    out.push(shaped(box([0, y, 0], HEAD, skin, headPaint(skin, covered ? null : hair, look.beard ? hair : null, look.head === 'hair')), 'oval', 0.81));
  }
  if (look.head !== 'great' && look.head !== 'nasal' && look.head !== 'sallet') {
    out.push(ell([0, y - 0.29, 1.39], [0.66, 0.89, 0.85], skin));
    for (const side of [-1, 1]) {
      out.push(ell([side * 0.73, y + 0.07, 1.16], [0.62, 0.41, 0.37], 'eye'));
    }
    if (look.beard) out.push(shaped(box([0, y - 1.21, 0.76], [2.72, 1.86, 2.1], hair,
      (face, a) => face === '+w' && Math.abs(a) < 0.32 ? `${hair}-` : undefined), 'oval', 0.46));
  }
  if (look.head === 'hair') {
    out.push(ell([-0.16, y + 1.1, -0.22], [3.61, 2.05, 3.56], hair,
      (_face, a, b) => Math.abs(a + 0.43 + b * 0.48) < 0.28 ? `${hair}+` : undefined));
    out.push(shaped(box([0, y + 0.21, -0.92], [3.44, 2.76, 2.26], hair), 'oval', 0.76));
  }
  if (!covered && look.hair === 'long') {
    out.push(ell([0, y - 0.56, -1.05], [2.72, 2.7, 1.24], hair, (_f, a) => Math.abs(a - 0.26) < 0.13 ? `${hair}+` : undefined));
  }
  if (!covered && look.hair === 'bun') out.push(ell([0, y + 0.25, -1.64], [1.45, 1.35, 1.4], hair));
  const m = look.headMat;
  const brim = (dy: number, width: number, depth: number, mat: string) => shaped(box([0, y + dy, 0], [width, 0.46, depth], mat), 'cyl', 1.08);
  switch (look.head) {
    case 'felt':
      out.push(brim(1.34, 4.1, 3.68, m ?? 'felt'));
      out.push(shaped(box([0, y + 1.98, -0.14], [2.95, 1.67, 2.84], m ?? 'felt'), 'rbox', 1.26));
      out.push(segment([1.17, y + 1.74, -0.83], normalize([0.24, 0.66, -1]), 1.8, 0.53, 0.49, 'team'));
      break;
    case 'cap':
      out.push(shaped(box([0, y + 1.2, -0.24], [3.15, 1.9, 3.18], m ?? 'teamCloth', (f, _a, b) => f !== '+v' && b < -0.35 ? `${m ?? 'teamCloth'}-` : undefined), 'rbox', 0.88));
      break;
    case 'linenCoif':
      out.push(shaped(box([0, y + 0.61, -0.51], [3.08, 2.42, 2.84], m ?? 'linen'), 'rbox', 0.92));
      break;
    case 'kerchief':
      out.push(shaped(box([0, y + 0.41, -0.51], [3.12, 2.97, 3.02], m ?? 'linen'), 'rbox', 0.91));
      out.push(cyl([0, y - 0.43, -1.63], normalize([0, -1, -0.52]), 2.3, 1.45, 0.72, m ?? 'linen', 0.32));
      break;
    case 'coif': {
      const mat = m ?? 'mail';
      out.push(shaped(box([0, y + 0.35, -0.62], [3.2, 3.6, 2.95], mat, weave(mat, 4)), 'rbox', 0.94));
      out.push(shaped(box([0, y - 1.74, -0.21], [3.2, 1.05, 2.89], mat, weave(mat, 2)), 'cyl', 1.18));
      break;
    }
    case 'kettle':
      out.push(brim(0.94, 4.95, 4.32, m ?? 'steel'));
      out.push(ell([0, y + 1.44, -0.1], [3.2, 2.25, 3.25], m ?? 'steel'));
      break;
    case 'nasal':
      out.push(ell([0, y + 0.73, -0.18], [3.81, 3.53, 3.95], m ?? 'steel'));
      out.push(shaped(box([0, y + 0.65, 0], [3.98, 0.69, 4.07], 'iron'), 'cyl'));
      out.push(box([0, y + 0.16, 1.74], [0.59, 2.09, 0.52], 'gold'));
      break;
    case 'great':
      out.push(shaped(box([0, y - 0.02, -0.06], [3.82, 4.32, 3.96], m ?? 'steel', (face, a, b) => {
        if (face === '+v') return undefined;
        if (b > 0.47 && b < 0.72) return 'gold';
        if (b < -0.7) return 'iron';
        if (face === '+w' && b < -0.22 && Math.abs(a) > 0.32 && Math.abs(a) < 0.69) return 'iron';
        return undefined;
      }), 'oval', 0.91));
      out.push(shaped(box([0, y + 0.32, 1.57], [3.68, 0.77, 1.19], 'eye'), 'oval'));
      out.push(box([0, y - 0.04, 2.12], [0.51, 3.22, 0.37], 'gold'));
      break;
    case 'openSallet':
    case 'sallet':
      out.push(ell([0, y + 0.82, -0.47], [3.38, 3.05, 4.13], m ?? 'steel'));
      out.push(cyl([0, y + 0.38, -1.25], normalize([0, -0.34, -1]), 2.45, 3.05, 1.42, m ?? 'steel', 0.48));
      if (look.head === 'openSallet') {
        out.push(brim(0.99, 3.64, 3.95, m ?? 'steel'));
        break;
      }
      out.push(shaped(box([0, y - 0.11, 1.17], [3.48, 1.68, 2.04], m ?? 'steel',
        (face, _a, b) => face !== '+v' && b > 0.09 && b < 0.84 ? 'eye' : undefined), 'rbox', 0.76));
      if (look.tunic === 'steel') out.push(shaped(box([0, y - 1.5, 0.86], [2.58, 1.38, 1.52], m ?? 'steel'), 'rbox', 1.17));
      break;
    case 'hood':
    case 'chaperon': {
      // Capucha con esclavina sobre los hombros; la del chaperón, con la cola (liripipe) colgando a la espalda.
      const mat = m ?? (look.head === 'hood' ? 'monk' : 'brown');
      out.push(shaped(box([0, y + 0.32, -0.65], [3.43, 3.77, 3.02], mat), 'oval', 1.04));
      out.push(ell([0, y + 1.4, 0.18], [3.54, 1.77, 3.87], mat));
      out.push(shaped(box([0, y - 2.09, -0.2], [4.32, 1.75, 3.44], mat,
        (_face, _a, b) => b < -0.47 ? 'team' : undefined), 'oval', 1.43));
      if (look.head === 'chaperon') out.push(cyl([0, y + 0.76, -1.72], normalize([0, -1, -0.42 - cloth]), 5.65, 1.13, 0.92, mat, 0.42));
      break;
    }
    case 'turban':
      out.push(ell([0, y + 1.12, -0.14], [3.62, 2.12, 3.68], m ?? 'linen', (face, a, b) => {
        if (face === '+v' || face === '-v') return undefined;
        if (Math.abs(b + a * 0.29) < 0.16) return `${m ?? 'linen'}-`;
        return b < -0.42 && face === '-w' ? 'teamCloth' : undefined;
      }));
      break;
    default:
      break;
  }
  if (look.head === 'great' || (look.head === 'sallet' && look.weapon !== 'halberd')) {
    // Penacho con la punta rezagada por el viento.
    const tip = normalize([0, 0.78 - cloth * 0.9, -1]);
    const start: Vec3 = [0, y + 2.78, -0.34];
    out.push(ell([0, y + 2.21, -0.2], [1.32, 1.5, 1.42], 'gold'));
    out.push(cyl(start, tip, 3.26, 1.46, 1.88, 'team', 1.25, undefined, 'plume'));
    out.push(cyl(add(start, scale(tip, 2.87)), normalize([0, -0.6 + cloth * 0.51, -1]), 2.7,
      1.66, 2.1, 'team', 0.12, (_face, _a, b) => b < -0.17 ? 'linen' : undefined, 'plume'));
  }
  return out;
}

function weapon(kind: Weapon, hand: Vec3, handL: Vec3, dir: Vec3, pose: HumanPose): Prim[] {
  const d = normalize(dir);
  const t = pose.thrust ?? 0;
  const h = add(hand, scale(d, t));
  const back = (len: number) => add(h, scale(d, -len));
  // Hacia dónde salen las cabezas de las herramientas: en el plano del golpe o, si se lleva cruzada, de cara.
  const side = pose.toolRoll ? normalize(cross([0, 0, 1], d)) : fwd(d, 90);
  const head = (c: Vec3, len: number, thick: number, depth: number, mat: string) => segment(add(c, scale(side, -len / 2)), side, len, thick, depth, mat);
  switch (kind) {
    case 'sword':
    case 'bigSword':
    case 'knife': {
      const len = kind === 'bigSword' ? 9.84 : kind === 'knife' ? 3.2 : 8.24;
      const handle = kind === 'bigSword' ? 1.8 : 1.2;
      const guard = normalize(Math.abs(d[0]) < 0.98 ? cross(d, [1, 0, 0]) : [0, 1, 0]);
      const guardSpan = kind === 'knife' ? 1.35 : 3.12;
      return grouped([
        segment(back(handle), d, handle + 0.2, 0.9, 0.9, 'leather'),
        segment(add(add(h, scale(d, 0.5)), scale(guard, -guardSpan / 2)), guard, guardSpan, 0.75, 0.76, kind === 'bigSword' ? 'gold' : 'iron'),
        shaped(segment(add(h, scale(d, 0.8)), d, len, 0.72, 1.39, 'steel',
          (_f, a) => a > -0.12 ? 'steel+' : 'steel-'), 'rbox', 0.17),
      ], 'weapon');
    }
    case 'spear':
    case 'pike':
    case 'javelin':
    case 'lance': {
      const len = kind === 'pike' ? 22 : kind === 'lance' ? 20.5 : kind === 'javelin' ? 11 : 17;
      const tail = kind === 'javelin' ? 3 : kind === 'lance' ? 4 : kind === 'pike' ? 6.5 : 5;
      return grouped([
        cyl(back(tail), d, len, kind === 'lance' ? 1.66 : 0.86, kind === 'lance' ? 1.66 : 0.86, 'wood', kind === 'lance' ? 0.42 : 0.85,
          kind === 'lance' ? (_f, _a, b) => b < -0.77 ? 'gold' : b < 0.35 ? Math.floor(b * 6) % 2 ? 'linen' : 'team' : undefined : undefined),
        ...(kind === 'lance' ? [cyl(add(h, scale(d, 1.12)), d, 2.75, 2.71, 2.71, 'gold', 0.5)] : []),
        shaped(segment(add(back(tail), scale(d, len)), d, 2.62, 1.52, 0.96, 'steel'), 'rbox', 0.12),
      ], 'weapon');
    }
    case 'halberd': {
      const tip = add(back(5), scale(d, 16));
      const socket = add(tip, scale(d, -1.49));
      const edge = normalize(cross([1, 0, 0], d));
      return grouped([
        cyl(back(5), d, 16, 0.89, 0.89, 'wood', 1, (_face, _a, b) => b < -0.55 ? 'iron' : undefined),
        shaped(segment(socket, edge, 2.62, 0.86, 1.56, 'steel',
          (_face, _a, b) => b < -0.51 ? 'steel+' : undefined), 'rbox', 2.31),
        shaped(segment(socket, scale(edge, -1), 2.08, 1, 1.58, 'steel'), 'rbox', 0.14),
        shaped(segment(tip, d, 3.32, 1.32, 1.41, 'steel'), 'rbox', 0.1),
      ], 'weapon');
    }
    case 'bow':
    case 'longbow': {
      const aim = pose.aim ?? 0;
      const half = kind === 'longbow' ? 7.65 : 5.7;
      const mid = handL;
      const up = normalize([0.23 - 0.39 * (1 - aim), 1, -0.07 * (1 - aim)]);
      const curve = 3.16 - 0.79 * aim + 0.65 * (pose.bowPull ?? 0);
      const limbPoint = (length: number, bend: number) => add(add(mid, scale(up, half * length)), scale(d, -curve * bend));
      const top = limbPoint(1, 1);
      const bottom = limbPoint(-1, 1);
      const upper = limbPoint(0.55, 0.25);
      const lower = limbPoint(-0.55, 0.25);
      const upperTip = limbPoint(0.83, 0.57);
      const lowerTip = limbPoint(-0.83, 0.57);
      const nock = add(hand, [0, 0.36, 0.02]);
      const pull = pose.bowPull === undefined ? add(mid, scale(d, -curve)) : nock;
      const between = (from: Vec3, to: Vec3, width: number, material: string) => {
        const axis = add(to, scale(from, -1));
        return cyl(from, axis, Math.hypot(...axis) + 0.07, width, width, material, 0.81, undefined, 'bow');
      };
      const wood = kind === 'longbow' ? 'wood' : 'woodDark';
      const parts = [
        between(mid, upper, 1.12, wood),
        between(mid, lower, 1.12, wood),
        between(upper, upperTip, 0.9, wood),
        between(lower, lowerTip, 0.9, wood),
        between(upperTip, top, 0.72, wood),
        between(lowerTip, bottom, 0.72, wood),
        between(top, pull, 0.31, 'string'),
        between(pull, bottom, 0.31, 'string'),
      ];
      if (pose.bowPull !== undefined) {
        const tip = add(add(mid, scale(d, 1.82)), [0.04, 0.63, 0]);
        const arrowDir = normalize(add(tip, scale(nock, -1)));
        parts.push({ ...between(nock, tip, 0.46, 'wood'), group: 'arrow' }, cyl(tip, arrowDir, 0.79, 0.73, 0.51, 'iron', 0.28, undefined, 'arrow'));
      }
      return parts;
    }
    case 'crossbow': {
      const stock = add(h, [0, 0.48, 0]);
      const front = add(stock, scale(d, 4.75));
      const limbAxis = normalize([d[2], 0, -d[0]]);
      const tips = [-1, 1].map((s) => add(add(front, scale(limbAxis, s * 3.1)), scale(d, -0.66)));
      const nock = add(add(stock, [0, 0.35, 0]), scale(d, pose.loaded ? 1 : 4.05));
      const join = (from: Vec3, until: Vec3, width: number, mat: string) => {
        const axis = add(until, scale(from, -1));
        return segment(from, axis, Math.hypot(...axis), width, width, mat);
      };
      const pieces = grouped([
        shaped(segment(add(stock, scale(d, -2.05)), d, 7.15, 1.16, 1.3, 'wood'), 'rbox'),
        ...tips.flatMap((tip) => [join(front, tip, 0.78, 'iron'), join(tip, nock, 0.34, 'string')]),
      ], 'crossbow');
      if (pose.loaded) pieces.push({ ...segment(nock, d, 4.7, 0.35, 0.35, 'iron'), group: 'bolt' });
      return pieces;
    }
    case 'arquebus': {
      const grip = add(hand, [0, 0.31, 0]);
      const stock = add(add(grip, scale(d, -3.28)), [0, -0.62, 0]);
      const butt = add(grip, scale(stock, -1));
      const barrel = add(grip, [0, 0.82, 0]);
      return [
        { ...shaped(segment(stock, butt, Math.hypot(...butt) + 0.38, 1.2, 1.97, 'woodDark'), 'rbox', 0.66), group: 'arquebus' },
        { ...shaped(segment(add(grip, scale(d, -0.79)), d, 8.82, 1.21, 0.98, 'wood'), 'rbox', 0.69), group: 'arquebus' },
        cyl(barrel, d, 11.03, 1.01, 1.01, 'iron', 0.83,
          (face, _a, b) => face === '-v' ? 'hoof' : b < -0.89 ? 'steel' : undefined, 'arquebus'),
        { ...ell(add(add(grip, scale(d, 0.8)), [0.57, 0.43, 0]), [0.49, 0.63, 1.43], 'steel'), group: 'arquebus' },
      ];
    }
    case 'staff':
      return [cyl(add(h, [0, -6, 0]), UP, 14, 0.88, 0.88, 'wood', 0.93), cyl(add(h, [0, 7.5, 0]), normalize([0, 1, -0.5]), 1.7, 1.05, 0.95, 'woodDark', 0.67)];
    case 'axe':
      return grouped([cyl(back(1), d, 7.54, 0.98, 0.98, 'wood', 0.85),
        shaped(head(add(add(h, scale(d, 6.05)), scale(side, -0.72)), 3.48, 1.15, 2.95, 'steel'), 'rbox', 0.38)], 'tool');
    case 'pick': {
      const tip = add(h, scale(d, 5.45));
      return grouped([cyl(back(1), d, 6.96, 0.97, 0.97, 'wood', 0.91),
        ...[-1, 1].map((s) => cyl(tip, add(scale(side, s), scale(d, -0.21)), 3.06, 1.33, 1.35, 'iron', 0.19))], 'tool');
    }
    case 'hoe':
      return grouped([cyl(back(2), d, 8.85, 0.91, 0.91, 'wood', 0.84),
        head(add(add(h, scale(d, 6.68)), scale(side, -1.17)), 2.84, 2.3, 0.75, 'iron')], 'tool');
    case 'hammer':
      return grouped([segment(back(0.8), d, 5.4, 0.9, 0.9, 'wood'),
        head(add(h, scale(d, 4.54)), 2.88, 1.6, 1.7, 'iron')], 'tool');
    case 'basket': {
      // Cesta de mimbre colgada de la mano izquierda, con las bayas por encima.
      const c = add(handL, [0, -1.2, 0.5]);
      return [shaped(box(c, [3.98, 2.55, 3.48], 'straw', (face, _a, b) => face === '+v' ? 'berry' : b > 0.45 ? 'straw-' : undefined), 'cyl', 0.72),
        ell(add(c, [0.2, 1.21, 0]), [2.97, 1.31, 2.52], 'berry')];
    }
    default:
      return [];
  }
}

function shield(kind: NonNullable<HumanLook['shield']>, handL: Vec3, hipY: number): Prim[] {
  if (kind === 'pavise') {
    // El pavés va a la espalda.
    return [
      shaped(
        box([0, hipY + 2.4, -2.3], [5.6, 8, 0.9], 'teamCloth', (face, a, b) => {
          if (face !== '-w' && face !== '+w') return 'leather';
          if (Math.abs(a) < 0.22) return 'linen';
          return Math.abs(a) > 0.82 || Math.abs(b) > 0.82 ? 'woodDark' : undefined;
        }),
        'rbox',
        0.92,
      ),
    ];
  }
  const c = add(handL, [-1.1, 0.9, 0.4]);
  if (kind === 'round') {
    return [
      disc(c, 5.69, 0.8, [1, 0, 0], 'teamCloth', (face, a, b) => {
        if (face !== '+v' && face !== '-v') return 'iron';
        if (Math.max(Math.abs(a), Math.abs(b)) > 0.73) return 'iron';
        return Math.abs(a + b) < 0.21 ? 'linen' : 'team';
      }),
      ell(add(c, [-0.37, 0, 0]), [1.05, 1.82, 1.82], 'steel'),
    ];
  }
  if (kind === 'adarga') {
    // Los dos lóbulos de cuero se solapan y se estrechan hacia la base.
    return [-1, 1].map((side) => {
      const center = add(c, [0, 0, side * 0.89]);
      const part = shaped(box(center, [0.78, 4.38, 2.74], 'leather', (face, a, b) =>
        face === '-u' && Math.abs(a) < 0.33 && b > -0.22 && b < 0.32 ? 'teamCloth' : undefined), 'rbox', 0.68);
      return transformPrims([part], (p) => p, (v) => pitch(v, side * 17))[0];
    });
  }
  // Escudo de cometa con ribete de cuero y piezas pintadas.
  return [
    shaped(
      box(add(c, [0, -0.4, 0]), [0.94, 7.75, 5.94], 'team', (face, a, b) => {
        if (face !== '-u' && face !== '+u') return 'leather';
        if (Math.abs(a) > 0.79 || Math.abs(b) > 0.82) return 'gold';
        return Math.abs(a) < 0.17 || Math.abs(b - 0.27) < 0.13 ? 'linen' : undefined;
      }),
      'rbox',
      0.45,
    ),
  ];
}

// ── Cuadrúpedos ─────────────────────────────────────────────────────────

export interface BeastLook {
  readonly coat: string;
  readonly dark: string;
  /** Ancho, alto y largo del cuerpo; altura de las patas. */
  readonly body: Vec3;
  readonly legLen: number;
  readonly legThick: number;
  readonly neck: { readonly len: number; readonly angle: number; readonly thick: number };
  readonly head: Vec3;
  readonly headAngle: number;
  /** Cuánto se estrecha el hocico (1 = nada). */
  readonly muzzle?: number;
  /** Largo de las orejas (0 = sin orejas). */
  readonly ears?: number;
  readonly tail?: number;
  readonly tailThick?: number;
  /** Parte de la caña de la pata con el color oscuro (cascos, pezuñas, patas negras de la oveja). */
  readonly socks?: number;
  readonly extra?: 'antlers' | 'tusks' | 'wool' | 'mane';
  /** Gualdrapa del color del jugador (caballo de caballero pesado). */
  readonly barding?: boolean;
}

export interface BeastPose {
  /** Fase del paso (radianes) y amplitud en grados; 0 = quieto. */
  readonly gait?: number;
  readonly stride?: number;
  /** Fase de la marcha del caballo, de 0 a 1. */
  readonly walk?: number;
  /** Fase del galope de la caballería, de 0 a 1. */
  readonly gallop?: number;
  readonly bob?: number;
  readonly bodyPitch?: number;
  /** Desplazamiento del tronco sobre los apoyos y elevación de las patas delanteras al cargar. */
  readonly surge?: number;
  readonly rear?: number;
  readonly tailSwing?: number;
  /** Cabeza agachada (pastar, embestir), en grados. */
  readonly headDown?: number;
  /** Giro del hocico independiente del cuello. */
  readonly muzzleTilt?: number;
  /** Caída de lado al morir (0–90). */
  readonly fall?: number;
}

/** Piezas del animal y dónde quedan la boca y la cruz (para las riendas y la silla). */
interface BeastBuild {
  readonly prims: Prim[];
  readonly mouth: Vec3;
}

function bodyPoint(point: Vec3, bodyY: number, tilt: number, surge = 0): Vec3 {
  const pivot: Vec3 = [0, bodyY, 0];
  return add([0, bodyY, surge], pitch(add(point, scale(pivot, -1)), tilt));
}

/** Ruido fijo de 0 a 1 por celda (rizos de la lana). */
function cellNoise(x: number, y: number, s: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Al apoyar, el casco retrocede a velocidad constante. Al levantarlo, describe un arco hacia delante. */
function horseWalkLeg(look: BeastLook, root: Vec3, cycle: number, hind: boolean, group: string): Prim[] {
  const support = 2 / 3;
  const swing = Math.max(0, (cycle - support) / (1 - support));
  const travel = look.legLen * 0.96;
  const offset = cycle < support
    ? travel * (0.5 - cycle / support)
    : travel * (swing * swing * (3 - 2 * swing) - 0.5);
  const lift = look.legLen * (hind ? 0.21 : 0.24) * Math.sin(swing * Math.PI);
  const foot: Vec3 = [root[0], lift, root[2] + offset];
  const hoofDir = fwd(UP, 24 * Math.sin(swing * Math.PI * 2));
  const hoofHeight = look.legLen * 0.12;
  const fetlock = add(foot, scale(hoofDir, hoofHeight));
  const top = add(root, [0, 0, offset * 0.3]);
  // La pata delantera flexiona la rodilla hacia delante. Detrás, la babilla va hacia delante y el corvejón hacia atrás.
  const start = hind ? add(top, [0, -look.legLen * 0.23, look.legLen * 0.15]) : top;
  const upperLen = look.legLen * (hind ? 0.4 : 0.51);
  const lowerLen = look.legLen * (hind ? 0.43 : 0.52);
  const reach = add(fetlock, scale(start, -1));
  const distance = Math.hypot(...reach);
  const axis = normalize(reach);
  const along = (distance * distance + upperLen * upperLen - lowerLen * lowerLen) / (2 * distance);
  const flex = Math.sqrt(Math.max(0, upperLen * upperLen - along * along));
  const bend: Vec3 = hind ? [0, -axis[2], axis[1]] : [0, axis[2], -axis[1]];
  const joint = add(add(start, scale(axis, along)), scale(bend, flex));
  const t = look.legThick;
  const bone = (a: Vec3, b: Vec3, width: number, taper: number) => {
    const d = add(b, scale(a, -1));
    return cyl(a, d, Math.hypot(...d) + 0.12, width, width * 1.06, look.coat, taper, undefined, group);
  };
  const parts = [
    bone(start, joint, t * (hind ? 1.27 : 1.24), 0.77),
    bone(joint, fetlock, t * 0.88, 0.8),
    cyl(foot, hoofDir, hoofHeight + 0.1, t * 1.13, t * 1.34, look.dark, 0.79, undefined, group),
  ];
  if (hind) parts.unshift(bone(top, start, t * 1.55, 0.8));
  return parts;
}

function horseLeg(look: BeastLook, joints: ReturnType<typeof equineLeg>, hind: boolean, group: string): Prim[] {
  const { attachment, upperJoint, knee, fetlock, hoofTop, sole, hoofAxis, hoofHeight } = joints;
  const bone = (a: Vec3, b: Vec3, width: number, taper: number, paint?: Prim['paint']) => {
    const d = add(b, scale(a, -1));
    return cyl(a, d, Math.hypot(...d) + 0.15, width, width * 1.08, look.coat, taper, paint, group);
  };
  const t = look.legThick;
  const pastern = look.coat === 'horseGrey' ? 'iron' : hind ? 'linen' : 'mane';
  return [
    bone(attachment, upperJoint, t * (hind ? 2.19 : 1.95), 0.73),
    bone(upperJoint, knee, t * (hind ? 1.62 : 1.38), 0.55),
    { ...ell(knee, [t, t * 1.24, t * 1.18], look.coat), group },
    bone(knee, fetlock, t * 0.79, 0.82, (_face, _a, b) => b < -0.43 ? pastern : undefined),
    bone(fetlock, hoofTop, t * 0.91, 0.76, () => pastern),
    cyl(sole, hoofAxis, hoofHeight + 0.06, t * 1.12, t * 1.29, look.dark, 0.82, undefined, group),
  ];
}

/** Gualdrapa de gala. El petral cubre el pecho y el paño trasero se abre al galope. */
function caparison(w: number, h: number, len: number, y: number, gallop?: number): Prim[] {
  const wave = gallop === undefined ? 0 : 1 + 0.31 * Math.sin(2 * Math.PI * gallop);
  const paint: Prim['paint'] = (face, a, b) => {
    if (face === '+v') return 'teamDark';
    const edge = b - 0.29 * Math.abs(a);
    if (edge < -0.87 || Math.abs(a) > 0.91) return 'gold';
    if (edge < -0.69 || Math.abs(a) > 0.73) return 'teamDark';
    if (Math.abs(a) < 0.16 || Math.abs(b - 0.13) < 0.12) return 'linen';
    return a * b < 0 ? 'teamCloth' : undefined;
  };
  const back = segment([0, y + h * 0.57, -len * 0.29], [0, -1, -0.12 * wave],
    h + 2.46, w + 0.68, len * 0.51, 'team', paint);
  const chest = box([0, y - 0.22, len * 0.36], [w + 1.12, h * 1.34, len * 0.49], 'team', paint);
  const collar = box([0, y + h * 0.23, len * 0.41], [w + 0.92, h * 0.69, len * 0.44], 'steel',
    (face, _a, b) => face !== '+v' && b < -0.36 ? 'gold' : undefined);
  return grouped([shaped(back, 'oval', 1.14), shaped(chest, 'oval', 0.89), shaped(collar, 'oval', 1.04)], 'barding');
}

function buildBeast(look: BeastLook, pose: BeastPose): BeastBuild {
  const P: Prim[] = [];
  const grounded: Prim[] = [];
  const [w, hgt, len] = look.body;
  const bob = pose.bob ?? 0;
  const bodyY = look.legLen + hgt / 2 + bob;
  const tilt = pose.bodyPitch ?? 0;
  const coat = look.coat;
  const horse = look.extra === 'mane';
  const point = (p: Vec3) => bodyPoint(p, bodyY, tilt, pose.surge);

  // Cuerpo: un barril con el pecho y la grupa algo más altos (elipsoides que se solapan sin línea entre ellos).
  const part = (c: Vec3, s: Vec3): Prim => ({ ...ell(c, s, coat), group: 'body' });
  P.push(part([0, bodyY - hgt * 0.02, 0], [w * 0.94, hgt * 0.94, len * 0.92]));
  P.push(part([0, bodyY + hgt * 0.03, len * 0.27], [w, hgt, len * 0.52]));
  P.push(part([0, bodyY + hgt * 0.05, -len * 0.27], [w * 1.02, hgt, len * 0.52]));
  if (horse) {
    // Pecho musculoso y ancas redondeadas. Las patas nacen dentro del barril.
    P.push(part([0, bodyY - hgt * 0.02, len * 0.35], [w * 1.03, hgt * 1.18, len * 0.43]));
    P.push(part([0, bodyY, -len * 0.35], [w * 1.09, hgt * 1.14, len * 0.44]));
  }
  if (look.extra === 'wool') {
    // Vellón abultado con rizos.
    P.push({
      ...ell([0, bodyY + 0.3, -0.2], [w + 1, hgt + 0.9, len + 0.6], 'sheepWool', (face, a, b) =>
        cellNoise(Math.floor(a * 3.5), Math.floor(b * 3.5), face.charCodeAt(1) + face.charCodeAt(0)) < 0.3 ? 'sheepCurl' : undefined,
      ),
      group: 'body',
    });
  }
  if (look.barding) P.push(...caparison(w, hgt, len, bodyY, pose.gallop));

  // La fauna usa su ciclo propio. Los caballos llevan el galope montado o el paso del carro.
  const stride = pose.stride ?? 0;
  const g = pose.gait ?? 0;
  const t = look.legThick;
  const socks = look.socks ?? 0.14;
  const hoof: Prim['paint'] = (face, _a, b) => (face === '-v' || b < -1 + 2 * socks ? look.dark : undefined);
  const legs: [number, number, number][] = [
    [-1, 1, g],
    [1, 1, g + Math.PI],
    [-1, -1, g + Math.PI],
    [1, -1, g],
  ];
  legs.forEach(([sx, sz, ph], i) => {
    const top: Vec3 = [sx * (w / 2 - t * 0.55), look.legLen + bob + 0.4, sz * (len / 2 - t * 0.9)];
    const hind = sz < 0;
    const group = `leg${i}`;
    if (horse && pose.walk === undefined) {
      // En reposo la escápula sube hasta la cruz y los anteriores quedan casi rectos.
      const rise = pose.gallop === undefined ? look.legLen * (hind ? 0.41 : 0.3) : 1.47;
      const root = point([top[0], look.legLen + bob + rise, sz * len * 0.36]);
      const ground: Vec3 = [top[0], 0, top[2] + (hind ? 0.62 : 0.14)];
      const lift = hind ? 0 : (pose.rear ?? 0) * (sx < 0 ? 3.8 : 2.4);
      const sole = add(ground, [0, lift, sx * (hind ? 1.34 : 1.58) - 0.42 * lift]);
      const joints = pose.gallop === undefined
        ? equineLeg(root, sole, hind, look.legLen, 12 * lift, lift > 0 ? 0 : 0.48)
        : gallopLeg(root, ground, pose.gallop, hind, sx < 0, look.legLen);
      grounded.push(...horseLeg(look, joints, hind, group));
      return;
    }
    if (pose.walk !== undefined) {
      const footfall = (hind ? 0 : 0.25) + (sx > 0 ? 0.5 : 0);
      P.push(...horseWalkLeg(look, top, (pose.walk + 1 - footfall) % 1, hind, group));
      return;
    }
    const swing = stride * Math.sin(ph);
    const bend = stride ? Math.max(0, Math.cos(ph)) * 55 * (sz > 0 ? 1 : 0.7) : 0;
    // Muslo, caña y casco suman lo justo para que el casco apoye en el suelo.
    const upperLen = look.legLen * 0.5 + 0.4;
    const lowerLen = look.legLen * 0.5 - 0.6;
    // Las traseras hacen zigzag por el corvejón: el muslo hacia delante y la caña hacia atrás.
    const d1 = fwd(DOWN, swing + (hind ? 14 : 0));
    const d2 = fwd(DOWN, swing - bend - (hind ? 16 : 0));
    P.push(cyl(top, d1, upperLen, t * 1.3, t * 1.45, coat, 0.74, undefined, group));
    const joint = add(top, scale(d1, upperLen - 0.3));
    P.push(cyl(joint, d2, lowerLen, t * 0.95, t, coat, 0.88, hoof, group));
    // Casco (o pezuña): una pieza oscura al pie.
    P.push(cyl(add(joint, scale(d2, lowerLen - 0.2)), d2, 0.9, t * 1.15, t * 1.25, look.dark === 'hoof' ? 'hoof' : look.dark, 1.15, undefined, group));
  });

  // Cuello y cabeza. Los ángulos se miden desde la vertical hacia delante (+z): `fwd` con UP inclina hacia
  // atrás, de ahí el signo.
  const neckFrom: Vec3 = [0, bodyY + hgt * 0.22, len / 2 - (horse ? len * 0.15 : 0.4)];
  const neckDir = fwd(UP, -(look.neck.angle + (pose.headDown ?? 0)));
  const neck = cyl(neckFrom, neckDir, look.neck.len, look.neck.thick, look.neck.thick * (horse ? 1.62 : 1.35), coat, horse ? 0.61 : 0.78, undefined, 'head');
  P.push(neck);
  if (horse) {
    // Arco de la nuca: la crin sigue la curva y cada mechón ondea con un pequeño desfase.
    const { thick, len: reach } = look.neck;
    const arch = add(neckFrom, scale(neck.w, thick * 0.26));
    P.push({ ...shaped(segment(arch, neckDir, reach * 1.05, thick * 1.02, thick * 1.49, coat), 'ell', 0.82), group: 'head' });
    const crest = normalize(add(neckDir, scale(neck.w, -0.24)));
    const mane = add(neckFrom, scale(neck.w, thick * 0.94));
    P.push(cyl(mane, crest, reach, thick * 0.51, thick * 0.48, 'mane', 0.77, undefined, 'head'));
    for (const at of [0.32, 0.58, 0.84, 0.97]) {
      const tuft = add(mane, scale(crest, at * reach));
      const wind = pose.gallop === undefined ? 0 : 0.73 + 0.18 * Math.sin(2 * Math.PI * pose.gallop - 4 * at);
      P.push(cyl(tuft, normalize([-0.44, -1.31 + wind, -0.72 - wind]), thick * (0.73 + wind * 0.27),
        thick * 0.82, thick * 0.77, 'mane', 0.09, undefined, 'head'));
    }
    if (!look.barding) {
      // El petral corre desde la silla hasta el broche del pecho.
      const buckle: Vec3 = [0, bodyY + hgt * 0.05, len * 0.56];
      for (const side of [-1, 1]) {
        const start: Vec3 = [side * w * 0.46, bodyY + hgt * 0.39, len * 0.15];
        const joint: Vec3 = [side * w * 0.51, bodyY + hgt * 0.04, len * 0.39];
        const strap = add(joint, scale(start, -1));
        const front = add(buckle, scale(joint, -1));
        P.push(cyl(start, strap, Math.hypot(...strap), 0.63, 0.86, 'leather', 1, undefined, 'tack'));
        P.push(cyl(joint, front, Math.hypot(...front), 0.68, 0.86, 'leather', 1, undefined, 'tack'));
      }
      P.push(ell(buckle, [1.71, 1.87, 0.93], 'gold'));
    }
  }
  const neckEnd = add(neckFrom, scale(neckDir, look.neck.len));
  const headDir = fwd(UP, -(look.headAngle + (pose.muzzleTilt ?? pose.headDown ?? 0)));
  const headFrom = add(neckEnd, scale(headDir, -0.9));
  const headMat = look.extra === 'wool' ? 'sheepFace' : coat;
  const head: Prim = {
    ...shaped(
      segment(headFrom, headDir, look.head[2], look.head[0], look.head[1], headMat, (face, a, b) =>
        (face === '+u' || face === '-u') && b > 0.1 && b < 0.45 && a > 0.05 && a < 0.55 ? 'eye' : face === '-v' ? look.dark === 'hoof' ? 'horseDark' : look.dark : undefined,
      ),
      horse ? 'oval' : 'rbox',
      look.muzzle ?? 0.7,
    ),
    group: 'head',
  };
  P.push(head);
  const headTip = add(headFrom, scale(headDir, look.head[2]));
  if (horse) {
    const at = (t: number) => add(headFrom, scale(headDir, look.head[2] * t));
    const [width, height] = look.head;
    // Carrilleras, testera y muserola ajustadas al giro de la cabeza.
    P.push({ ...ell(at(0.26), [width * 1.11, height * 1.14, width * 1.34], coat), group: 'head' });
    P.push({ ...ell(at(0.96), [width * 0.81, height * 0.69, width * 0.86], 'muzzle'), group: 'head' });
    P.push(cyl(at(0.69), headDir, 0.74, width * 0.94, height * 0.97, look.barding ? 'gold' : 'leather', 0.96, undefined, 'bridle'));
    const brow = add(at(0.04), scale(head.w, height * 0.55));
    const bridge = normalize(add(headDir, scale(head.w, -0.14)));
    P.push(cyl(brow, bridge, look.head[2] * 0.69, look.barding ? width * 1.21 : width * 0.42, look.barding ? 1.31 : 0.71,
      look.barding ? 'steel' : 'linen', 0.47, look.barding ? (_face, a) => Math.abs(a) < 0.27 ? 'gold' : undefined : undefined, 'bridle'));
    for (const side of [-1, 1]) {
      const cheek = add(at(0.04), [side * width * 0.54, 0, 0]);
      const bit = add(at(0.8), [side * width * 0.38, 0, 0]);
      const strap = add(bit, scale(cheek, -1));
      P.push(cyl(cheek, strap, Math.hypot(...strap), 0.52, 0.49, 'leather', 1, undefined, 'bridle'));
      P.push({ ...ell(bit, [0.69, 0.71, 0.71], 'gold'), group: 'bridle' });
      const eye = add(add(at(0.31), [side * width * 0.51, 0, 0]), scale(head.w, height * 0.23));
      P.push({ ...ell(eye, [0.65, 0.83, 0.97], 'eye'), group: 'head' });
      const nostril = add(add(at(0.99), [side * width * 0.36, 0, 0]), scale(head.w, height * 0.16));
      P.push({ ...ell(nostril, [0.45, 0.61, 0.62], 'hoof'), group: 'head' });
    }
  }
  if (look.ears) {
    for (const s of [-1, 1]) {
      const base = add(add(headFrom, scale(headDir, 0.7)), add(scale(head.w, look.head[1] * 0.42), [s * look.head[0] * 0.3, 0, 0]));
      const ear = segment(base, normalize([s * 0.3, 1, horse ? 0.12 : -0.35]), look.ears, horse ? 1.17 : 0.7, horse ? 1 : 0.6, headMat);
      P.push({ ...(horse ? shaped(ear, 'oval', 0.19) : ear), group: 'head' });
    }
  }
  if (look.extra === 'antlers') {
    for (const s of [-1, 1]) {
      const base = add(add(headFrom, scale(headDir, 0.8)), add(scale(head.w, look.head[1] * 0.4), [s * 0.6, 0, 0]));
      P.push(segment(base, normalize([s * 0.6, 1, -0.3]), 3.2, 0.6, 0.6, 'antler'));
      P.push(segment(add(base, [s * 1.2, 2, -0.6]), normalize([s * 0.2, 0.6, 1]), 1.8, 0.6, 0.6, 'antler'));
    }
  }
  if (look.extra === 'tusks') for (const s of [-1, 1]) P.push(segment(add(headTip, [s * 0.9, -0.2, -0.8]), normalize([s * 0.3, 1, 0.6]), 1.6, 0.5, 0.5, 'tusk'));
  if (look.tail) {
    // La cola: arranca hacia arriba y atrás y cae; se balancea al andar.
    const sway = pose.tailSwing ?? (pose.gallop !== undefined
      ? Math.sin(2 * Math.PI * pose.gallop - 0.6) * 11
      : pose.walk === undefined ? (stride ? Math.sin(g) * 14 : 0) : Math.sin(2 * Math.PI * pose.walk - 0.6) * 20);
    const tailMat = horse ? 'mane' : look.dark;
    const thick = look.tailThick ?? 1;
    const root: Vec3 = [0, bodyY + hgt * 0.32, -len / 2 + 0.2];
    const rootDir = normalize([0, 0.5, -1]);
    const rootLen = Math.min(1.6, look.tail * 0.3);
    P.push({ ...cyl(root, rootDir, rootLen, thick * 0.8, thick * 0.8, tailMat, 0.9), group: 'tail' });
    const tailDir = pose.gallop === undefined
      ? normalize([0, -1, -0.45])
      : pitch(normalize([0, -1, -0.45]), 19 + 6 * Math.sin(2 * Math.PI * (pose.gallop - 0.63)));
    const tailBase = add(root, scale(rootDir, rootLen - 0.2));
    const first = roll(tailDir, sway);
    if (horse) {
      const wave = pose.gallop === undefined ? 0 : Math.sin(2 * Math.PI * pose.gallop - 1.2);
      const tip = roll(pitch(tailDir, -19 + 17 * wave), sway * 1.5);
      P.push(cyl(tailBase, first, look.tail * 0.58, thick, thick, tailMat, 1.14, undefined, 'tail'));
      P.push(cyl(add(tailBase, scale(first, look.tail * 0.5)), tip, look.tail * 0.67, thick * 1.14,
        thick * 1.26, tailMat, 0.26, undefined, 'tail'));
    } else P.push(cyl(tailBase, first, look.tail, thick, thick, tailMat, 0.55, undefined, 'tail'));
  }
  const mouth = add(headFrom, scale(headDir, look.head[2] * 0.8));
  if (!grounded.length) return { prims: P, mouth };
  return { prims: [...transformPrims(P, point, (v) => pitch(v, tilt)), ...grounded], mouth: point(mouth) };
}

export function beast(look: BeastLook, pose: BeastPose = {}): Prim[] {
  const P = buildBeast(look, pose).prims;
  const fall = pose.fall ?? 0;
  if (!fall) return P;
  return fallSideways(P, look.body[0], fall);
}

/** Tumba de lado (al morir) y recoloca para que quede tendido sobre su casilla. */
function fallSideways(P: Prim[], width: number, fall: number, offset = 7): Prim[] {
  const side: Vec3 = [width / 2, 0, 0];
  const shift: Vec3 = [-(fall / 90) * offset, 0, 0];
  return transformPrims(P, (p) => add(add(side, roll(add(p, scale(side, -1)), -fall)), shift), (v) => roll(v, -fall));
}

export const HORSE: BeastLook = {
  coat: 'horse',
  dark: 'hoof',
  body: [6.05, 7.18, 17.65],
  legLen: 9.98,
  legThick: 1.48,
  neck: { len: 10.37, angle: 36, thick: 3.73 },
  head: [2.86, 3.54, 6.49],
  headAngle: 137,
  muzzle: 0.57,
  ears: 1.94,
  tail: 8.52,
  tailThick: 2.22,
  socks: 0.1,
  extra: 'mane',
};

/** Jinete sobre su caballo, con la silla, la manta del color del jugador y las riendas. */
export function rider(look: HumanLook, horse: BeastLook, hp: HumanPose, bp: BeastPose): Prim[] {
  const b = buildBeast(horse, { ...bp, fall: 0 });
  const seat = horse.legLen + horse.body[1] + (bp.bob ?? 0) - 0.3;
  const z = -0.6;
  const tack: Prim[] = [{ ...shaped(box([0, seat - 0.1, z], [horse.body[0] * 0.75, 1.2, 3.4], 'leather'), 'rbox'), group: 'tack' }];
  if (!horse.barding) {
    tack.push({
      ...shaped(box([0, seat - 2.24, z - 0.37], [horse.body[0] + 1.21, 6.51, 8.45], 'team', (face, a, b) => {
        if (face === '+v' || b > 0.51) return 'leather';
        if (b < -0.71 || Math.abs(a) > 0.83) return 'gold';
        if (b < -0.47 || Math.abs(a) > 0.65) return 'teamDark';
        return Math.abs(a + 0.34) + Math.abs(b) < 0.3 ? 'linen' : undefined;
      }), 'rbox', 1.07),
      group: 'tack',
    });
  }
  const riderParts = human(look, { ...hp, seatY: seat, fall: 0 }).map((p) => ({ ...p, center: add(p.center, [0, 0, z]) }));
  const bodyY = horse.legLen + horse.body[1] / 2 + (bp.bob ?? 0);
  const tilt = bp.bodyPitch ?? 0;
  const point = (p: Vec3) => bodyPoint(p, bodyY, tilt, bp.surge);
  const reinsTo = point(riderParts.filter((p) => p.group === 'armL').at(-1)!.center);
  for (const boot of riderParts.filter((p) => p.mat === 'boot')) {
    const stirrup = add(boot.center, [0, -0.45, 0.21]);
    const strapFrom: Vec3 = [stirrup[0] * 0.75, seat - 0.45, z + 0.45];
    const strap = add(stirrup, scale(strapFrom, -1));
    tack.push(segment(strapFrom, strap, Math.hypot(...strap), 0.51, 0.51, 'leather'));
    tack.push(box(stirrup, [1.71, 0.47, 1.69], 'steel'));
  }
  const parts = [...b.prims, ...transformPrims([...tack, ...riderParts], point, (v) => pitch(v, tilt))];
  for (const side of [-1, 1]) {
    const bit = add(b.mouth, [side * horse.head[0] * 0.38, 0, 0]);
    const middle = add(scale(add(bit, reinsTo), 0.5), [side * 1.41, bp.gallop === undefined ? -1.11 : -0.43, 0]);
    for (const end of [bit, reinsTo]) {
      const dir = add(end, scale(middle, -1));
      parts.push(cyl(middle, dir, Math.hypot(...dir), 0.39, 0.39, 'leather', 1, undefined, 'reins'));
    }
  }
  const fall = bp.fall ?? 0;
  if (!fall) return parts;
  return fallSideways(parts, horse.body[0], fall, 10);
}

const ROWER: HumanLook = { tunic: 'teamCloth', sleeves: 'undyed', head: 'hair', weapon: 'none', hairMat: 'hairRed' };
const HELMSMAN: HumanLook = { tunic: 'oliveWool', sleeves: 'russetWool', head: 'hair', weapon: 'none', beard: true };

function sailor(look: HumanLook, pose: HumanPose, origin: Vec3, facing: number, group: string): Prim[] {
  const size = 0.38;
  const parts = transformPrims(human(look, { ...pose, seatY: 6.9 }), (p) => add(origin, scale(yaw(p, facing), size)), (v) => yaw(v, facing));
  return parts.map((p) => ({ ...p, half: scale(p.half, size), group: `${group}:${p.group ?? 'head'}` }));
}

/** Barca de madera con un remero a proa y un timonel a popa. */
export function smallBoat(phase: number, underway: boolean, sink: number, gear: 'sail' | 'baskets' | 'net'): Prim[] {
  const planks: Prim['paint'] = (face, _a, b) => face !== '+v' && b > 0.47 ? 'wood' : undefined;
  const P = [
    { ...ell([0, 0.98, 0], [6.9, 3.65, 16.4], 'woodDark', planks), group: 'hull' },
    { ...ell([0, 2.26, 0], [6.6, 1.15, 14.8], 'wood', (face) => face === '+v' ? 'leather' : undefined), group: 'hull' },
    cyl([0, 1.64, 5.85], normalize([0, 0.54, 1]), 2.62, 0.77, 0.99, 'wood', 0.72, undefined, 'hull'),
    cyl([0, 1.78, -6.2], normalize([0, 0.72, -1]), 2.24, 0.81, 0.94, 'wood', 0.75, undefined, 'hull'),
    box([0, 3.62, 3.86], [4.85, 0.45, 1.24], 'woodDark'),
    box([0, 3.62, -4.74], [4.13, 0.45, 1.24], 'woodDark'),
    shaped(box([-0.8, 1.58, -7.47], [0.61, 2.6, 1.19], 'woodDark'), 'rbox', 0.78),
  ];
  if (gear === 'sail') {
    P.push(cyl([0, 2.12, -0.75], UP, 11.55, 0.72, 0.73, 'woodDark', 0.77));
    const canvas = [
      segment([-3.9, 11.45, 0.05], normalize([1, 0.18, 0]), 7.7, 0.56, 0.56, 'woodDark'),
      shaped(box([0, 9.02, 0], [6.62, 5.35, 0.93], 'linen', (face, a, b) => {
        if (face !== '+w' && face !== '-w') return undefined;
        if (Math.abs(a) < 0.22) return 'teamCloth';
        return b < -0.7 ? 'linen-' : undefined;
      }), 'rbox', 0.81),
      box([0.88, 13.25, -0.72], [1.73, 0.59, 0.37], 'team'),
    ];
    P.push(...transformPrims(canvas, (p) => yaw(p, -47), (v) => yaw(v, -47)));
  } else {
    P.push(box([0, 3.85, -0.6], [3.7, 1.65, 2.6], 'leather'));
    P.push(box([0, 4.7, -0.6], [3.85, 0.35, 2.7], 'linen'));
    P.push(box([0, 3.15, 6.05], [2.4, 0.72, 1.05], 'teamCloth'));
    if (gear === 'net') {
      const lift = 1.8 + 0.9 * Math.sin(2 * Math.PI * phase);
      P.push(segment([1.25, 4.5, -2.35], normalize([1, -0.55, 0.18]), 4.2, 0.36, 0.36, 'linen'));
      P.push(ell([5.2, lift, -1.65], [2.5, 1.55, 2.1], 'linen', (face, a, b) => (
        face !== '+v' && (Math.floor(a * 5 + b * 4) + Math.floor(a * 5 - b * 4)) % 2 === 0 ? 'woodDark' : undefined
      )));
    }
  }
  const sweep = underway ? Math.sin(2 * Math.PI * phase) : 0;
  P.push(cyl([-0.8, 3.68, -7.44], normalize([0.13, 0.42, 1]), 3.25, 0.49, 0.51, 'wood', 0.8));
  for (const side of [-1, 1]) {
    const oar = normalize([side, -0.57 - 0.12 * sweep, -0.29 + 0.63 * sweep]);
    const pin: Vec3 = [side * 2.48, 3.28, 2.04];
    P.push(cyl(add(pin, scale(oar, -1.65)), oar, 6.49, 0.48, 0.49, 'wood', 0.83));
    P.push(shaped(segment(add(pin, scale(oar, 4.26)), oar, 1.38, 0.91, 0.68, 'leather'), 'rbox'));
  }
  if (sink < 1) {
    const rowing: HumanPose = { armL: 44 + 12 * sweep, armR: 44 + 12 * sweep, elbowL: 20, elbowR: 20, lean: 10 * sweep };
    P.push(...sailor(ROWER, rowing, [0.29, 1.27, 3.86], 180, 'rower'));
    P.push(...sailor(HELMSMAN, { armL: -18 + 5 * sweep, elbowL: 25, armR: 24, elbowR: 30, lean: 4 }, [-0.74, 1.27, -4.74], 0, 'helmsman'));
  }
  const angle = 3.4 * Math.sin(2 * Math.PI * phase) + sink * 13;
  return transformPrims(P, (p) => add(roll(p, angle), [0, -sink * 2.8, 0]), (v) => roll(v, angle));
}

// ── Asedio y carros ─────────────────────────────────────────────────────


function wheels(x: number, zs: readonly number[], r: number, mat = 'woodDark'): Prim[] {
  const out: Prim[] = [];
  for (const z of zs) for (const s of [-1, 1]) out.push(box([s * x, r, z], [1, r * 2, r * 2], mat, (_face, a, b) => (Math.abs(a) < 0.25 && Math.abs(b) < 0.25 ? 'iron' : undefined)));
  return out;
}

/** Ariete: caseta con tejado de pieles y un tronco con cabeza de hierro que sale por delante. */
export function ram(thrust: number, bob = 0): Prim[] {
  const y = bob;
  return [
    ...wheels(3.3, [-3.5, 3.5], 1.6),
    box([0, 3.6 + y, 0], [6, 2.4, 11], 'wood'),
    segment([-2.4, 4.6 + y, 0], normalize([1, 1.1, 0]), 4, 1, 11, 'hide'),
    segment([2.4, 4.6 + y, 0], normalize([-1, 1.1, 0]), 4, 1, 11, 'hide'),
    box([0, 7.6 + y, 0], [1.4, 1, 11.4], 'team'),
    segment([0, 3.6 + y, -2 + thrust], [0, 0, 1], 9, 1.8, 1.8, 'woodDark'),
    box([0, 3.6 + y, 7.4 + thrust], [2.4, 2.4, 1.6], 'iron'),
  ];
}

/** Trabuquete: `deploy` 0 = recogido en su carro, 1 = montado; `arm` gira el brazo al disparar. */
export function trebuchet(deploy: number, arm: number, bob = 0): Prim[] {
  if (deploy <= 0.01) {
    return [
      ...wheels(2.6, [-4, 4], 1.5),
      box([0, 3 + bob, 0], [4.6, 1.4, 11], 'wood'),
      box([0, 4.4 + bob, 0], [1.8, 1.8, 15], 'woodDark'),
      box([0, 5.6 + bob, -5], [3.2, 2.6, 3], 'iron'),
      box([0, 5.6 + bob, 4], [1.2, 1.2, 1.2], 'team'),
    ];
  }
  const h = 6 + 10 * deploy;
  const pivot: Vec3 = [0, h, 0];
  const armDir = fwd(UP, -50 + arm);
  return [
    box([0, 0.8, 0], [7, 1.4, 12], 'woodDark'),
    segment([-3, 1, -4], normalize([0.25, h, 4]), Math.hypot(h, 4), 1.2, 1.2, 'wood'),
    segment([-3, 1, 4], normalize([0.25, h, -4]), Math.hypot(h, 4), 1.2, 1.2, 'wood'),
    segment([3, 1, -4], normalize([-0.25, h, 4]), Math.hypot(h, 4), 1.2, 1.2, 'wood'),
    segment([3, 1, 4], normalize([-0.25, h, -4]), Math.hypot(h, 4), 1.2, 1.2, 'wood'),
    box(pivot, [7, 1, 1], 'iron'),
    segment(add(pivot, scale(armDir, -4 * deploy)), armDir, 4 + 12 * deploy, 1.2, 1.2, 'wood'),
    box(add(pivot, scale(armDir, -4.5 * deploy)), [3.4, 3, 3], 'iron'),
    box([0, 1.6, 6.4], [1.2, 1.2, 1.2], 'team'),
  ];
}

/** Bombarda: cañón de hierro sobre una cureña de madera. `recoil` lo echa hacia atrás al disparar. */
export function bombard(recoil: number, bob = 0): Prim[] {
  const z = -recoil;
  return [
    ...wheels(2.8, [-2.5 + z], 2.2),
    box([0, 2 + bob, z], [4, 2, 9], 'wood'),
    segment([0, 4.2 + bob, -3 + z], normalize([0, 0.12, 1]), 10, 3, 3, 'iron', (_face, _a, b) => (Math.abs(b - 0.2) < 0.12 || Math.abs(b + 0.5) < 0.12 ? 'woodDark' : undefined)),
    box([0, 2.4 + bob, -4.6 + z], [2, 1, 2], 'team'),
  ];
}

/** Carro de comercio tirado por un caballo pequeño. */
export function tradeCart(bp: BeastPose): Prim[] {
  const pony: BeastLook = { ...HORSE, body: [3.2, 3, 7], legLen: 4.4, head: [1.6, 2, 3.6], neck: { len: 3.8, angle: 38, thick: 1.8 },
    legThick: 1.4, headAngle: 144, muzzle: 0.62, ears: 1.53, tail: 6.64, tailThick: 1.99 };
  const horse = beast(pony, bp).map((p) => ({ ...p, center: add(p.center, [0, 0, 6]) as Vec3 }));
  const bob = bp.bob ?? 0;
  return [
    ...horse,
    segment([-1.6, 4 + bob, 1.5], [0, 0, 1], 5, 0.6, 0.6, 'wood'),
    segment([1.6, 4 + bob, 1.5], [0, 0, 1], 5, 0.6, 0.6, 'wood'),
    ...wheels(2.9, [-2.2], 2.1).map((p) => ({ ...p, center: add(p.center, [0, bob * 0, 0]) as Vec3 })),
    box([0, 3.4 + bob, -2.2], [5, 1.4, 6], 'wood'),
    box([-0.8, 5 + bob, -2.6], [2.6, 2, 2.8], 'linen'),
    box([1.2, 5 + bob, -1.4], [2, 1.8, 2.2], 'team'),
    box([0.6, 4.8 + bob, -4.2], [2.4, 1.6, 1.8], 'gold'),
  ];
}
