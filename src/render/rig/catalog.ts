import type { Resource } from '../../data/resources';
import { UnitType } from '../../data/units';
import { ATTACK_FRAMES, ATTACK_IMPACT, attackPose, grip } from './attack-motion';
import { FOOT_FRAMES, FOOT_STRIDE, walkPose } from './foot-motion';
import { GALLOP_STRIDE, gallopBody } from './equine-gallop';
import { type Work, WORK_FRAMES, workPose } from './work-motion';
import type { Prim } from './raster';
import {
  type BeastLook,
  type BeastPose,
  HORSE,
  type HumanLook,
  type HumanPose,
  type Weapon,
  beast,
  bombard,
  human,
  ram,
  rider,
  smallBoat,
  tradeCart,
  trebuchet,
} from './models';

/**
 * Catálogo de unidades: aspecto de cada tipo y sus animaciones (docs/arte.md §4). Cada animación es una lista
 * de poses; el generador de texturas la pinta en las 5 direcciones.
 */

export type AnimName = 'idle' | 'walk' | 'attack' | 'die' | Work | 'deploy' | 'ready';

export interface AnimSpec {
  readonly name: AnimName;
  readonly frames: number;
  /** Duración de cada fotograma (las de ataque se ajustan a la cadencia de la unidad). */
  readonly frameMs: number;
  /** Fotograma de contacto de la herramienta o de impacto/disparo durante el ataque. */
  readonly impactFrame?: number;
}

/** Oficios de los aldeanos: cada uno lleva su herramienta al andar y en reposo. */
export const Job = { None: 0, Wood: 1, Mine: 2, Farm: 3, Forage: 4, Build: 5 } as const;
export type Job = (typeof Job)[keyof typeof Job];
export const JOB_NAMES: readonly string[] = ['Sin oficio', 'Leñador', 'Minero', 'Granjero', 'Recolector', 'Constructor'];

export interface UnitModel {
  /** Lado de la celda de cada fotograma y punto de los pies dentro de ella. */
  readonly cell: number;
  readonly originX: number;
  readonly originY: number;
  readonly anims: readonly AnimSpec[];
  /** Anillo de selección grande (caballería, asedio). */
  readonly bigRing: boolean;
  /**
   * Giro (grados) de las vistas de frente y de espaldas: los cuadrúpedos vistos justo de frente se quedan
   * en una columna, así que se giran un poco para que se les vea el costado.
   */
  readonly turn?: number;
  /** Aspectos distintos de la misma unidad (aldeanos y aldeanas), con su nombre. */
  readonly looks?: readonly string[];
  /** Lleva la herramienta de su oficio al andar y en reposo (aldeanos). */
  readonly jobs?: boolean;
  /**
   * Casillas que avanza en un ciclo entero de la animación de andar: el ciclo va con la distancia recorrida, no
   * con el reloj, para que los pies no patinen.
   */
  readonly stride?: number;
  pose(anim: AnimName, frame: number, look?: number, job?: Job, load?: Resource): Prim[];
}

/** Escala una figura entera desde los pies (animales más grandes sin rehacer sus medidas). */
function scaled(prims: Prim[], k: number): Prim[] {
  return prims.map((p) => ({ ...p, center: [p.center[0] * k, p.center[1] * k, p.center[2] * k] as const, half: [p.half[0] * k, p.half[1] * k, p.half[2] * k] as const }));
}

// Celda con margen para las armas levantadas, las lanzas y los cuerpos tendidos.
const SMALL = { cell: 40, originX: 20, originY: 35 } as const;
const FOOT = { cell: 48, originX: 24, originY: 39 } as const;
const LARGE = { cell: 48, originX: 24, originY: 42 } as const;

/** Fotogramas de un ciclo de andar (dos pasos). */
export const WALK_FRAMES = 8;

const ATTACK_ANIM: AnimSpec = { name: 'attack', frames: 7, frameMs: 92, impactFrame: 3 };
const IDLE_FRAMES = 8;
// Un paso atrás, fallan las rodillas y los brazos se abren al llegar al suelo.
const FALL: readonly HumanPose[] = [
  { stance: -1.12, lean: -5, armR: 18, armL: 22, elbowR: 32, elbowL: 40 },
  { stance: -1.87, bob: -1.54, weightShift: -0.83, lean: -12, twist: 16, armR: 42, armL: 31, armROut: 32, elbowL: 31 },
  { fall: 39, bob: -2.05, legL: 47, kneeL: 3.46, legR: 42, kneeR: 3.2, armR: 54, armL: 29, armROut: 60, armLOut: 34, twist: 11 },
  { fall: 72, bob: -1.36, legL: 40, kneeL: 3.25, legR: 22, kneeR: 1.48, armR: 35, armL: 20, armROut: 66, armLOut: 45, twist: 6 },
  { fall: 90, bob: -0.58, legL: 26, kneeL: 2.16, legR: 5, kneeR: 0.41, armR: 4, armL: 6, armROut: 54, armLOut: 36, headTurn: -25 },
];

const HUMAN_ANIMS: readonly AnimSpec[] = [
  { name: 'idle', frames: IDLE_FRAMES, frameMs: 315 },
  { name: 'walk', frames: FOOT_FRAMES, frameMs: 42 },
  { name: 'attack', frames: ATTACK_FRAMES, frameMs: 54, impactFrame: ATTACK_IMPACT },
  { name: 'die', frames: FALL.length, frameMs: 100 },
];
const VILLAGER_ANIMS: readonly AnimSpec[] = [
  ...HUMAN_ANIMS,
  { name: 'chop', frames: WORK_FRAMES, frameMs: 88, impactFrame: 6 },
  { name: 'mine', frames: WORK_FRAMES, frameMs: 96, impactFrame: 6 },
  { name: 'farm', frames: WORK_FRAMES, frameMs: 94, impactFrame: 5 },
  { name: 'build', frames: WORK_FRAMES, frameMs: 70, impactFrame: 5 },
  { name: 'forage', frames: WORK_FRAMES, frameMs: 110 },
  { name: 'carve', frames: WORK_FRAMES, frameMs: 90 },
];

type Style = 'melee' | 'thrust' | 'bow' | 'crossbow' | 'gun' | 'staff';

function styleOf(w: Weapon): Style {
  switch (w) {
    case 'spear':
    case 'pike':
    case 'halberd':
      return 'thrust';
    case 'bow':
    case 'longbow':
      return 'bow';
    case 'crossbow':
      return 'crossbow';
    case 'arquebus':
      return 'gun';
    case 'staff':
      return 'staff';
    default:
      return 'melee';
  }
}

/** Postura de reposo de los brazos según el arma. */
function rest(style: Style, look: HumanLook): HumanPose {
  switch (style) {
    case 'thrust':
      return { grip: grip(3.12, 4.12, 3.41, 72, 35), armL: 1, elbowL: 31, lean: 3 };
    case 'bow':
      return { armR: -7, elbowR: 39, lean: 4, twist: 31 };
    case 'crossbow':
      return { armR: 42, armL: 48 };
    case 'gun':
      return { lean: 3 };
    case 'staff':
      return { armR: 16, elbowR: 36, armL: 7, lean: 6 };
    default:
      if (look.weapon === 'bigSword' && !look.shield) return { grip: grip(1.05, 3.21, 4.32, 54, 29, -1.32) };
      return { armR: 19, elbowR: 49, tool: 73, weaponYaw: 31, armL: 13, elbowL: 65 };
  }
}

/** Cómo lleva cada oficio su herramienta al andar y en reposo, y con qué mano. */
const JOB_CARRY: Readonly<Record<Exclude<Job, 0>, { readonly weapon: Weapon; readonly pose: HumanPose; readonly hand: 'R' | 'L' }>> = {
  // Hacha, pico y azada, cruzados sobre el pecho; el martillo, en alto delante; la cesta, colgada del antebrazo.
  [Job.Wood]: { weapon: 'axe', pose: { armR: 11, elbowR: 68, tool: 73, toolRoll: 25 }, hand: 'R' },
  [Job.Mine]: { weapon: 'pick', pose: { armR: 11, elbowR: 68, tool: 73, toolRoll: 25 }, hand: 'R' },
  [Job.Farm]: { weapon: 'hoe', pose: { armR: 11, elbowR: 68, tool: 74, toolRoll: 24 }, hand: 'R' },
  [Job.Forage]: { weapon: 'basket', pose: { armL: 8, elbowL: 80 }, hand: 'L' },
  [Job.Build]: { weapon: 'hammer', pose: { armR: 14, elbowR: 69, tool: 72, toolRoll: 10 }, hand: 'R' },
};

/** Poses de una persona a pie para una animación. */
function humanPose(look: HumanLook, anim: AnimName, f: number, job: Job = Job.None, loaded = false): HumanPose {
  const style = styleOf(look.weapon);
  const carried = job !== Job.None && (anim === 'idle' || anim === 'walk') ? JOB_CARRY[job] : null;
  const casual = { armR: 6, armL: -12, elbowR: 13, elbowL: 31 };
  const base: HumanPose = carried ? { ...casual, ...carried.pose, weapon: carried.weapon }
    : look.weapon === 'none' ? casual : rest(style, look);
  switch (anim) {
    case 'idle': {
      const phase = 2 * Math.PI * f / IDLE_FRAMES;
      const breath = Math.sin(phase);
      // Pie de ataque adelantado y hombro contrario al frente. Al respirar,
      // el peso pasa de un apoyo al otro sin que las botas se deslicen.
      const guard = look.weapon !== 'none' && style !== 'staff';
      return {
        ...base,
        stance: guard ? { left: -2.52, right: 1.13 } : { left: -1.96, right: 0.76 },
        bob: (guard ? 0.19 : 0.32) + 0.12 * breath,
        lean: (base.lean ?? 0) + (guard ? 3 : 1.5) - 1.3 * breath,
        weightShift: -0.31 + 0.21 * Math.sin(phase - 0.9),
        twist: (base.twist ?? (guard ? -12 : -6)) + 3 * Math.sin(phase - 0.4),
        cloth: 0.08 + 0.07 * Math.cos(phase - 0.7),
        headTurn: 10 * Math.max(0, -breath),
        armL: (base.armL ?? 0) + 3 * breath,
        armR: (base.armR ?? 0) + 3 * Math.sin(phase - 0.6),
      };
    }
    case 'walk': {
      const swingR = carried?.hand === 'R' ? 5 : look.weapon === 'none' ? 23 : style === 'melee' ? 8 : 13;
      const swingL = carried?.hand === 'L' || look.shield ? 6 : 22;
      return walkPose(f, base, swingL, swingR, loaded);
    }
    case 'attack':
      return attackPose(look.weapon, f, false, !!look.shield);
    case 'die':
      return { ...FALL[f], weapon: 'none' };
    case 'chop':
    case 'mine':
    case 'farm':
    case 'build':
    case 'forage':
    case 'carve':
      return workPose(anim, f);
    default:
      return base;
  }
}

function infantry(look: HumanLook, anims: readonly AnimSpec[] = HUMAN_ANIMS): UnitModel {
  return { ...FOOT, anims, bigRing: false, stride: FOOT_STRIDE, pose: (anim, f) => human(look, humanPose(look, anim, f)) };
}

const GALLOP_FRAMES = 24;
const CAVALRY_ANIMS = HUMAN_ANIMS.map((spec) => spec.name === 'walk' ? { ...spec, frames: GALLOP_FRAMES, frameMs: 32 } : spec);

function horseWalk(phase: number): BeastPose {
  const beat = 4 * Math.PI * phase;
  return { walk: phase, bob: 0.19 * Math.cos(beat), headDown: 5 + 6 * Math.sin(beat - 0.48) };
}

/** La lanza se lleva en alto o se adelanta por el costado del caballo. */
function ridingPose(weapon: Weapon, wave: number, running: boolean): HumanPose {
  const carry = { armL: 31, elbowL: 36 + 4 * wave };
  if (weapon === 'lance' || weapon === 'spear' || weapon === 'javelin') {
    const elevation = running ? (weapon === 'lance' ? 34 : 51) : (weapon === 'javelin' ? 58 : 66);
    return { ...carry, grip: grip(3.21, 3.55 + wave * 0.22, 2.92, elevation + 3.5 * wave, 9) };
  }
  return { ...carry, armR: 31, elbowR: 52, armROut: 21, tool: 71 + 4 * wave, weaponYaw: 12 };
}

function cavalry(look: HumanLook, horse: BeastLook = HORSE): UnitModel {
  return {
    // Margen para la lanza extendida y el penacho al caer.
    cell: 56, originX: 28, originY: 47,
    anims: CAVALRY_ANIMS,
    bigRing: true,
    turn: 28,
    stride: GALLOP_STRIDE,
    pose: (anim, f) => {
      if (anim === 'walk') {
        const phase = (f + 0.26) / GALLOP_FRAMES;
        const beat = 2 * Math.PI * phase;
        const motion = gallopBody(phase);
        const seat = ridingPose(look.weapon, Math.sin(beat - 0.58), true);
        return rider(
          look, horse,
          {
            ...seat,
            lean: (seat.lean ?? 0) + 9.5 + 2.4 * Math.sin(beat - 0.58) - motion.bodyPitch * 0.62,
            bob: 0.33 + 0.35 * Math.sin(beat - 1.13),
            cloth: 0.96 + 0.24 * Math.sin(beat - 1.6),
            armL: 32,
            elbowL: 35 + 5 * Math.sin(beat + 0.29),
          },
          { gallop: phase, ...motion },
        );
      }
      if (anim === 'attack') {
        // Recoge los anteriores, carga la grupa y vuelve a plantar las manos al descargar el golpe.
        const power = look.weapon === 'lance' || horse.barding ? 1 : 0.65;
        const rear = power * Math.sin(Math.PI * Math.min(1, f / ATTACK_IMPACT)) ** 2;
        const hit = power * Math.max(0, 1 - Math.abs(f - ATTACK_IMPACT) / 3);
        const swing = attackPose(look.weapon, f, true);
        return rider(look, horse, { ...swing, cloth: 0.2 + 0.5 * hit, lean: (swing.lean ?? 0) + rear * 5 }, {
          headDown: 1 - rear * 5 + hit * 13, muzzleTilt: 1 + rear * 9 + hit * 6,
          bodyPitch: -9 * rear + 3.4 * hit, bob: 0.85 * rear - 0.49 * hit,
          surge: -0.7 * rear + 0.8 * hit, rear, tailSwing: 21 * (hit - rear),
        });
      }
      const dying = anim === 'die';
      const phase = dying ? 0 : 2 * Math.PI * f / IDLE_FRAMES;
      const breath = Math.sin(phase);
      const hp = ridingPose(look.weapon, breath, false);
      if (dying) {
        return rider(look, horse, { ...hp, weapon: 'none', grip: undefined, lean: f * 6, armR: 18 + f * 16 },
          { fall: [0, 15, 41, 69, 90][f], bob: -0.36 * f, headDown: 6 * f });
      }
      return rider(look, horse, { ...hp, headTurn: -13 * Math.max(0, -breath), lean: 3 - 1.9 * breath }, {
        headDown: 4 + 8 * Math.max(0, -breath) - 2 * breath,
        muzzleTilt: 3 + 5 * Math.sin(phase - 0.65), bob: 0.17 * breath,
        tailSwing: 26 * Math.sin(phase + 0.63) * Math.max(0, Math.cos(phase + 0.63) + 0.4),
      });
    },
  };
}

const BEAST_ANIMS: readonly AnimSpec[] = [
  { name: 'idle', frames: 2, frameMs: 900 },
  { name: 'walk', frames: WALK_FRAMES, frameMs: 85 },
  ATTACK_ANIM,
  { name: 'die', frames: 5, frameMs: 100 },
];

function animal(look: BeastLook, grazes: boolean, size = 1.35): UnitModel {
  const pose = (anim: AnimName, f: number): Prim[] => {
    if (anim === 'walk') return beast(look, { gait: (2 * Math.PI * f) / WALK_FRAMES, stride: 30, bob: -0.15 * (1 - Math.cos((4 * Math.PI * f) / WALK_FRAMES)) });
    if (anim === 'attack') {
      if (look.extra === 'tusks') {
        return beast(look, { headDown: [10, 24, 31, -14, -8, 3, 8][f], bob: [0, -0.2, -0.32, 0.26, 0.13, 0, 0][f] });
      }
      return beast(look, { headDown: [0, -7, -13, 23, 16, 5, 0][f], muzzleTilt: [0, 8, 18, 19, 10, 4, 0][f], bob: [0, -0.18, -0.42, 0.09, -0.15, 0, 0][f] });
    }
    if (anim === 'die') return beast(look, { fall: [0, 22, 50, 76, 90][f] });
    return beast(look, { headDown: grazes && f === 1 ? 40 : 0 });
  };
  // Cuanto más largas las patas, más avanza en cada ciclo (lo que recorren las pezuñas).
  return { ...SMALL, anims: BEAST_ANIMS, bigRing: false, turn: 34, stride: (look.legLen * size) / 15, pose: (anim, f) => scaled(pose(anim, f), size) };
}

const SIEGE_ANIMS: readonly AnimSpec[] = [
  { name: 'idle', frames: 1, frameMs: 1000 },
  { name: 'walk', frames: 2, frameMs: 160 },
  { ...ATTACK_ANIM, frameMs: 150 },
  { name: 'die', frames: 3, frameMs: 130 },
];

function siege(build: (anim: AnimName, f: number) => Prim[], anims: readonly AnimSpec[] = SIEGE_ANIMS): UnitModel {
  return { ...LARGE, anims, bigRing: true, stride: anims.find((a) => a.name === 'walk')?.frames === WALK_FRAMES ? 0.4 : 0.5, pose: build };
}

/** Tumba un poco la máquina al destruirse. */
function wreck(prims: Prim[], f: number): Prim[] {
  const k = [0, 0.5, 1][f] ?? 1;
  return prims.map((p) => ({ ...p, center: [p.center[0], p.center[1] * (1 - 0.35 * k), p.center[2]] as const }));
}

// ── Aspectos ──

/** Aldeanos y aldeanas: cada aldeano de la partida lleva uno de estos aspectos. */
const VILLAGERS: readonly { readonly name: string; readonly look: HumanLook }[] = [
  { name: 'Campesino', look: { tunic: 'oliveWool', sleeves: 'undyed', legs: 'pants', head: 'hair', weapon: 'none', belt: true, trim: true, skirt: true, pouch: true, beard: true } },
  { name: 'Campesina', look: { tunic: 'russetWool', sleeves: 'russetWool', head: 'kerchief', weapon: 'none', dress: true, apron: 'undyed', trim: true, skin: 'skinPale' } },
  { name: 'Mozo', look: { tunic: 'slateWool', sleeves: 'undyed', legs: 'pants', head: 'hair', weapon: 'none', belt: true, trim: true, skirt: true, hair: 'long', hairMat: 'hairRed', skin: 'skinPale' } },
  { name: 'Moza', look: { tunic: 'oliveWool', sleeves: 'oliveWool', head: 'linenCoif', weapon: 'none', dress: true, apron: 'undyed', trim: true, hair: 'bun', skin: 'skinDark' } },
];
const villager = VILLAGERS[0].look;

function villagers(): UnitModel {
  return {
    ...FOOT,
    anims: VILLAGER_ANIMS,
    bigRing: false,
    looks: VILLAGERS.map((v) => v.name),
    jobs: true,
    stride: FOOT_STRIDE,
    pose: (anim, f, look = 0, job = Job.None, resource) => {
      const l = VILLAGERS[((look % VILLAGERS.length) + VILLAGERS.length) % VILLAGERS.length].look;
      const load = anim === 'idle' || anim === 'walk' ? resource : undefined;
      return human(l, { ...humanPose(l, anim, f, load === undefined ? job : Job.None, load !== undefined), load });
    },
  };
}

function make(type: UnitType): UnitModel {
  switch (type) {
    case UnitType.Villager:
      return villagers();
    case UnitType.Militia:
      return infantry({ tunic: 'gambeson', sleeves: 'gambeson', head: 'cap', headMat: 'felt', weapon: 'sword', shield: 'round', belt: true, skirt: true, trim: true, pouch: true });
    case UnitType.ManAtArms:
      return infantry({ tunic: 'teamCloth', sleeves: 'mail', head: 'nasal', weapon: 'sword', shield: 'kite', belt: true, skirt: true });
    case UnitType.Swordsman:
      return infantry({ tunic: 'mail', sleeves: 'mail', legs: 'mail', head: 'kettle', weapon: 'bigSword', shield: 'kite', belt: true, skirt: true, sash: true });
    case UnitType.VeteranSwordsman:
      return infantry({ tunic: 'steel', sleeves: 'steel', legs: 'mail', head: 'sallet', weapon: 'bigSword', sash: true });
    case UnitType.Spearman:
      return infantry({ tunic: 'teamCloth', sleeves: 'gambeson', head: 'cap', headMat: 'leather', weapon: 'spear', belt: true, skirt: true });
    case UnitType.Pikeman:
      return infantry({ tunic: 'gambeson', sleeves: 'mail', head: 'kettle', weapon: 'pike', belt: true, skirt: true, sash: true });
    case UnitType.Halberdier:
      return infantry({ tunic: 'steel', sleeves: 'steel', legs: 'mail', head: 'sallet', weapon: 'halberd', sash: true });
    case UnitType.Archer:
      return infantry({ tunic: 'teamCloth', sleeves: 'undyed', head: 'chaperon', headMat: 'oliveWool', weapon: 'bow', belt: true, skirt: true });
    case UnitType.Crossbowman:
      return infantry({ tunic: 'teamCloth', sleeves: 'gambeson', head: 'kettle', weapon: 'crossbow', belt: true, skirt: true });
    case UnitType.Paveser:
      return infantry({ tunic: 'gambeson', sleeves: 'mail', head: 'kettle', weapon: 'crossbow', shield: 'pavise', belt: true, trim: true });
    case UnitType.Arquebusier:
      return infantry({ tunic: 'teamCloth', sleeves: 'gambeson', head: 'openSallet', headMat: 'iron', weapon: 'arquebus', belt: true, pouch: true });
    case UnitType.Almogavar:
      // Almogàver: sin armadura, pellissa de piel blanca, gorro rojo, capa corta y azcona.
      return infantry({ tunic: 'undyed', sleeves: 'gambeson', legs: 'pants', head: 'cap', headMat: 'russetWool', weapon: 'spear', belt: true, skirt: true, trim: true, pouch: true, beard: true, cloak: 'teamCloth' });
    case UnitType.Gazi:
      // Gazí: turbante, túnica corta, adarga de cuero y espada; sin armadura.
      return infantry({ tunic: 'teamCloth', sleeves: 'undyed', legs: 'pants', head: 'turban', headMat: 'linen', weapon: 'sword', shield: 'adarga', belt: true, skirt: true, beard: true, skin: 'skinDark' });
    case UnitType.Besteiro:
      // Besteiro do conto: milicia de concejo con gorro de fieltro, jubón de cuero, capa y ballesta.
      return infantry({ tunic: 'leather', sleeves: 'gambeson', head: 'felt', weapon: 'crossbow', belt: true, trim: true, pouch: true, cloak: 'teamCloth' });
    case UnitType.Schiltron:
      // Schiltron: piquero escocés con bacinete, jubón acolchado, rodela y pica larga.
      return infantry({ tunic: 'gambeson', sleeves: 'gambeson', legs: 'pants', head: 'nasal', weapon: 'pike', shield: 'round', belt: true, skirt: true, trim: true, beard: true, hairMat: 'hairRed' });
    case UnitType.Longbowman:
      return infantry({ tunic: 'teamCloth', sleeves: 'russetWool', head: 'linenCoif', headMat: 'undyed', weapon: 'longbow', belt: true, skirt: true });
    case UnitType.Monk:
      return infantry({ tunic: 'monk', head: 'hood', weapon: 'staff', robe: true, trim: true });
    case UnitType.Scout:
      // Batidor: jinete ligero con chaperón de paño, capa y una lanza corta, sobre un rocín bayo.
      return cavalry(
        { tunic: 'gambeson', sleeves: 'undyed', head: 'chaperon', headMat: 'brown', weapon: 'spear', belt: true, cloak: 'teamCloth' },
        { ...HORSE, coat: 'horseDun', body: [5.43, 6.46, 16.32], legThick: 1.36 },
      );
    case UnitType.LightCavalry:
      return cavalry({ tunic: 'teamCloth', sleeves: 'mail', head: 'nasal', weapon: 'sword', shield: 'round' });
    case UnitType.VeteranLightCavalry:
      return cavalry({ tunic: 'mail', sleeves: 'mail', head: 'kettle', weapon: 'sword', shield: 'kite', sash: true }, { ...HORSE, coat: 'horseDark' });
    case UnitType.Jinete:
      return cavalry({ tunic: 'teamCloth', sleeves: 'undyed', head: 'turban', weapon: 'javelin', shield: 'adarga' }, { ...HORSE, coat: 'horseGrey' });
    case UnitType.Gendarme:
      // Gendarme: arnés blanco completo, celada y lanza, sobre un caballo oscuro con barda.
      return cavalry({ tunic: 'steel', sleeves: 'steel', legs: 'steel', head: 'sallet', weapon: 'lance', sash: true }, { ...HORSE, coat: 'horseDark', barding: true });
    case UnitType.Knight:
      return cavalry({ tunic: 'teamCloth', sleeves: 'mail', head: 'great', weapon: 'lance', shield: 'kite', cloak: 'team', belt: true, legs: 'mail' }, { ...HORSE, coat: 'horseGrey' });
    case UnitType.HeavyKnight:
      return cavalry({ tunic: 'steel', sleeves: 'steel', head: 'great', weapon: 'bigSword', shield: 'kite', sash: true, cloak: 'team', legs: 'steel' }, { ...HORSE, coat: 'horseGrey', barding: true });
    case UnitType.Sheep:
      return animal(
        { coat: 'sheepWool', dark: 'sheepFace', body: [3.4, 3, 5.2], legLen: 2.4, legThick: 0.85, socks: 1, neck: { len: 1.8, angle: 50, thick: 1.6 }, head: [1.8, 2, 2.6], headAngle: 105, muzzle: 0.75, ears: 0.8, tail: 1.2, extra: 'wool' },
        true,
        1.5,
      );
    case UnitType.Wolf:
      return animal(
        { coat: 'wolf', dark: 'sheepFace', body: [2.4, 2.6, 6.6], legLen: 3.6, legThick: 0.85, neck: { len: 2, angle: 60, thick: 2 }, head: [1.8, 1.8, 3.4], headAngle: 100, muzzle: 0.5, ears: 1.2, tail: 3.4, tailThick: 1.2 },
        false,
        1.35,
      );
    case UnitType.Deer:
      return animal(
        { coat: 'deer', dark: 'hide', body: [2.8, 3.2, 6.6], legLen: 5.2, legThick: 0.8, neck: { len: 3.2, angle: 30, thick: 1.6 }, head: [1.6, 1.8, 3], headAngle: 115, muzzle: 0.6, ears: 1, tail: 1.2, extra: 'antlers' },
        true,
        1.25,
      );
    case UnitType.Boar:
      return animal(
        { coat: 'boar', dark: 'sheepFace', body: [3.6, 3.6, 6.8], legLen: 2.4, legThick: 1, neck: { len: 1.2, angle: 80, thick: 3 }, head: [2.6, 2.6, 3.4], headAngle: 105, muzzle: 0.75, ears: 0.9, tail: 1.6, extra: 'tusks' },
        false,
        1.4,
      );
    case UnitType.Ram:
      return siege((anim, f) => {
        if (anim === 'attack') return ram([-0.5, -2.15, -3, 3.2, 2.3, 0.8, 0][f]);
        if (anim === 'walk') return ram(0, f * 0.5);
        if (anim === 'die') return wreck(ram(0), f);
        return ram(0);
      });
    case UnitType.Trebuchet:
      return siege(
        (anim, f) => {
          if (anim === 'walk') return trebuchet(0, 0, f * 0.5);
          if (anim === 'deploy') return trebuchet((f + 1) / 4, 0);
          if (anim === 'ready') return trebuchet(1, 0);
          if (anim === 'attack') return trebuchet(1, [0, 13, 38, 92, 130, 58, 0][f]);
          if (anim === 'die') return wreck(trebuchet(1, 0), f);
          return trebuchet(0, 0);
        },
        [...SIEGE_ANIMS, { name: 'deploy', frames: 4, frameMs: 200 }, { name: 'ready', frames: 1, frameMs: 1000 }],
      );
    case UnitType.Bombard:
      return siege((anim, f) => {
        if (anim === 'attack') return bombard([0, 0, 0, 3.1, 2.0, 0.85, 0][f]);
        if (anim === 'walk') return bombard(0, f * 0.5);
        if (anim === 'die') return wreck(bombard(0), f);
        return bombard(0);
      });
    case UnitType.TradeCart:
      return siege(
        (anim, f) => {
          if (anim === 'walk') return tradeCart(horseWalk(f / WALK_FRAMES));
          if (anim === 'die') return wreck(tradeCart({}), f);
          return tradeCart({});
        },
        [
          { name: 'idle', frames: 1, frameMs: 1000 },
          { name: 'walk', frames: WALK_FRAMES, frameMs: 95 },
          { name: 'die', frames: 3, frameMs: 130 },
        ],
      );
    case UnitType.ScoutBoat:
    case UnitType.FishingBoat: {
      const fishing = type === UnitType.FishingBoat;
      return {
        ...LARGE,
        // Deja espacio por debajo de la línea de flotación para el hundimiento.
        originY: 36,
        bigRing: true,
        stride: 0.95,
        anims: [
          { name: 'idle', frames: 4, frameMs: 260 },
          { name: 'walk', frames: WALK_FRAMES, frameMs: 100 },
          ...(fishing ? [{ name: 'farm', frames: 4, frameMs: 230 } as const] : []),
          { name: 'die', frames: 3, frameMs: 175 },
        ],
        pose: (anim, f) => {
          const gear = !fishing ? 'sail' : anim === 'farm' ? 'net' : 'baskets';
          if (anim === 'walk') return smallBoat(f / WALK_FRAMES, true, 0, gear);
          if (anim === 'die') return smallBoat(0, false, f / 2, gear);
          return smallBoat(f / 4, false, 0, gear);
        },
      };
    }
    default:
      return infantry(villager);
  }
}

const cache = new Map<UnitType, UnitModel>();

/** Modelo de un tipo de unidad. */
export function unitModel(type: UnitType): UnitModel {
  let m = cache.get(type);
  if (!m) {
    m = make(type);
    cache.set(type, m);
  }
  return m;
}
