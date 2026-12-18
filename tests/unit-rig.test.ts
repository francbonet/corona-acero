import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../src/data/resources';
import { UNIT_DEFS, UNIT_TYPE_COUNT, UnitType } from '../src/data/units';
import { HALF_W } from '../src/render/iso';
import { TEAM_COLORS } from '../src/render/palette';
import { ATTACK_FRAMES, ATTACK_IMPACT, attackFrame } from '../src/render/rig/attack-motion';
import { Job, unitModel } from '../src/render/rig/catalog';
import { rampsFor } from '../src/render/rig/materials';
import { DIRECTIONS, add, box, ell, mirror, opaqueBounds, rasterize, scale, shaped } from '../src/render/rig/raster';
import { dirFromScreen, drawUnitFrame, facingSign, UNIT_DETAIL } from '../src/render/unit-art';

const render = (type: UnitType, anim: Parameters<ReturnType<typeof unitModel>['pose']>[0], f: number, dir: (typeof DIRECTIONS)[number], player = 1) => {
  const m = unitModel(type);
  return rasterize(m.pose(anim, f), dir, { width: m.cell, height: m.cell, originX: m.originX, originY: m.originY, ramps: rampsFor(TEAM_COLORS[player]) });
};
const opaque = (r: { rgba: Uint8ClampedArray }) => r.rgba.filter((_, i) => i % 4 === 3 && r.rgba[i] > 0).length;

describe('figuras de las unidades', () => {
  for (let type = 0; type < UNIT_TYPE_COUNT; type++) {
    const name = Object.entries(UnitType).find(([, v]) => v === type)?.[0] ?? String(type);
    it(`${name}: todas sus animaciones se pintan dentro de la celda y sin tocar los bordes`, () => {
      const m = unitModel(type as UnitType);
      expect(m.anims.some((a) => a.name === 'idle')).toBe(true);
      expect(m.anims.some((a) => a.name === 'walk')).toBe(true);
      for (const spec of m.anims) {
        for (let f = 0; f < spec.frames; f++) {
          for (const dir of DIRECTIONS) {
            const r = render(type as UnitType, spec.name, f, dir);
            const b = opaqueBounds(r);
            expect(b, `${spec.name} ${f} ${dir}`).not.toBeNull();
            // Margen de un píxel: nada recortado por la celda.
            expect(b!.x0, `${spec.name} ${f} ${dir}`).toBeGreaterThan(0);
            expect(b!.y0, `${spec.name} ${f} ${dir}`).toBeGreaterThan(0);
            expect(b!.x1, `${spec.name} ${f} ${dir}`).toBeLessThan(m.cell - 1);
            expect(b!.y1, `${spec.name} ${f} ${dir}`).toBeLessThan(m.cell);
          }
        }
      }
    });
  }

  it('las figuras a pie miden lo que dice la biblia de arte (19–28 px con el sombrero) y apoyan los pies en su sitio', () => {
    for (const type of [UnitType.Villager, UnitType.Militia, UnitType.Archer, UnitType.Monk]) {
      const m = unitModel(type);
      const b = opaqueBounds(render(type, 'idle', 0, 'S'))!;
      const height = b.y1 - b.y0 + 1;
      expect(height, String(type)).toBeGreaterThanOrEqual(19);
      expect(height, String(type)).toBeLessThanOrEqual(28);
      expect(b.y1 - m.originY, String(type)).toBeGreaterThanOrEqual(-1);
      expect(b.y1 - m.originY, String(type)).toBeLessThanOrEqual(1);
    }
  });

  it('cada dirección y cada fotograma de andar se ven distintos', () => {
    const key = (r: { rgba: Uint8ClampedArray }) => Array.from(r.rgba).join(',');
    const frames = DIRECTIONS.map((d) => key(render(UnitType.Spearman, 'idle', 0, d)));
    expect(new Set(frames).size).toBe(DIRECTIONS.length);
    const walk = [0, 1, 2, 3, 4, 5].map((f) => key(render(UnitType.Villager, 'walk', f, 'SW')));
    expect(new Set(walk).size).toBeGreaterThanOrEqual(4);
  });

  it('el color de equipo cambia el dibujo y la misma pose sale siempre igual', () => {
    const blue = render(UnitType.ManAtArms, 'idle', 0, 'S', 1);
    const red = render(UnitType.ManAtArms, 'idle', 0, 'S', 2);
    expect(Array.from(red.rgba).join(',')).not.toBe(Array.from(blue.rgba).join(','));
    expect(opaque(red)).toBe(opaque(blue));
    expect(render(UnitType.ManAtArms, 'idle', 0, 'S', 1).rgba).toEqual(blue.rgba);
  });

  it('la muerte acaba con la figura en el suelo (más ancha que alta)', () => {
    const b = opaqueBounds(render(UnitType.Militia, 'die', 4, 'SW'))!;
    expect(b.x1 - b.x0).toBeGreaterThan(b.y1 - b.y0);
  });

  it('el trabuquete montado es más alto que recogido', () => {
    const packed = opaqueBounds(render(UnitType.Trebuchet, 'idle', 0, 'SW'))!;
    const ready = opaqueBounds(render(UnitType.Trebuchet, 'ready', 0, 'SW'))!;
    expect(ready.y1 - ready.y0).toBeGreaterThan(packed.y1 - packed.y0 + 6);
  });

  it('reflejar es simétrico y las direcciones de pantalla se reparten bien', () => {
    const r = render(UnitType.Archer, 'attack', 1, 'W');
    expect(mirror(mirror(r)).rgba).toEqual(r.rgba);
    expect(dirFromScreen(0, 1)).toBe('S');
    expect(dirFromScreen(-1, 0)).toBe('W');
    expect(dirFromScreen(1, 0)).toBe('E');
    expect(dirFromScreen(0, -1)).toBe('N');
    expect(dirFromScreen(-1, 1)).toBe('SW');
    expect(dirFromScreen(1, -1)).toBe('NE');
    expect(facingSign('SW')).toBe(-1);
    expect(facingSign('E')).toBe(1);
    expect(facingSign('N')).toBe(0);
  });
});

describe('ataques de las unidades', () => {
  it('muestra el impacto al empezar la recarga y prepara el golpe siguiente al terminarla', () => {
    const frame = (elapsed: number, cycle = 900) => attackFrame(elapsed, cycle, ATTACK_FRAMES, ATTACK_IMPACT, 92);
    expect(frame(0)).toBe(ATTACK_IMPACT);
    expect(frame(100)).toBe(ATTACK_IMPACT + 1);
    expect(frame(470)).toBe(ATTACK_FRAMES - 1);
    expect(frame(890)).toBe(ATTACK_IMPACT - 1);
    expect(frame(1000, 3500)).toBe(ATTACK_FRAMES - 1);
    expect(frame(3490, 3500)).toBe(ATTACK_IMPACT - 1);
  });

  it('mantiene ambos pies apoyados mientras el peso cambia de un pie al otro', () => {
    for (const type of [UnitType.Militia, UnitType.Pikeman, UnitType.Halberdier, UnitType.Arquebusier]) {
      const m = unitModel(type);
      const boots = (frame: number) => m.pose('attack', frame).filter((part) => part.mat === 'boot');
      const start = boots(0);
      expect(start).toHaveLength(2);
      for (let frame = 1; frame < ATTACK_FRAMES; frame++) {
        boots(frame).forEach((part, i) => part.center.forEach((v, axis) => expect(v).toBeCloseTo(start[i].center[axis], 6)));
      }
    }
  });

  it('la flecha, el virote y la jabalina salen de las manos en el fotograma de disparo', () => {
    for (const [type, group] of [
      [UnitType.Archer, 'arrow'],
      [UnitType.Longbowman, 'arrow'],
      [UnitType.Crossbowman, 'bolt'],
      [UnitType.Jinete, 'weapon'],
    ] as const) {
      const m = unitModel(type);
      expect(m.pose('attack', ATTACK_IMPACT - 1).some((part) => part.group === group)).toBe(true);
      expect(m.pose('attack', ATTACK_IMPACT).some((part) => part.group === group)).toBe(false);
    }
  });
});

describe('animales', () => {
  const hoofContacts = (type: UnitType) => {
    const m = unitModel(type);
    const frames = m.anims.find((a) => a.name === 'walk')!.frames;
    return Array.from({ length: frames }, (_, f) => {
      const hooves = m.pose('walk', f).filter((p) => p.mat === 'hoof' && p.group?.startsWith('leg'));
      expect(hooves).toHaveLength(4);
      return hooves.filter((p) => Math.abs(p.center[1] + p.v[1] * p.half[1]) < 1e-6).map((p) => p.group);
    });
  };

  it('la caballería galopa con cuatro apoyos sucesivos y una fase de suspensión', () => {
    const contacts = hoofContacts(UnitType.Scout);
    const landings = contacts.flatMap((grounded, f) =>
      grounded.filter((leg) => !contacts[(f + contacts.length - 1) % contacts.length].includes(leg)),
    );
    expect(landings).toEqual(['leg3', 'leg2', 'leg1', 'leg0']);
    const firstAirborne = contacts.findIndex((grounded) => grounded.length === 0);
    expect(firstAirborne).toBeGreaterThan(0);
    expect(contacts.slice(firstAirborne).every((grounded) => grounded.length === 0)).toBe(true);
    expect(contacts.length - firstAirborne).toBeGreaterThan(1);
  });

  it('el casco plantado acompasa el avance y las patas conservan sus longitudes al extenderse', () => {
    const m = unitModel(UnitType.Scout);
    const frameCount = m.anims.find((a) => a.name === 'walk')!.frames;
    const step = m.stride! * Math.SQRT2 * HALF_W / frameCount;
    const poses = Array.from({ length: frameCount }, (_, f) => m.pose('walk', f));
    for (const group of ['leg0', 'leg1', 'leg2', 'leg3']) {
      const frames = poses.map((pose) => pose.filter((part) => part.group === group));
      const reference = frames[0].map((part) => part.half[1]);
      let plantedZ: number | undefined;
      frames.forEach((parts, f) => {
        expect(parts).toHaveLength(reference.length);
        parts.forEach((part, i) => expect(part.half[1]).toBeCloseTo(reference[i], 6));
        const hoof = parts.find((part) => part.mat === 'hoof')!;
        const y = hoof.center[1] + hoof.v[1] * hoof.half[1];
        if (Math.abs(y) > 1e-6) {
          plantedZ = undefined;
          return;
        }
        const z = f * step + hoof.center[2] + hoof.v[2] * hoof.half[1];
        if (plantedZ !== undefined) expect(z).toBeCloseTo(plantedZ, 6);
        plantedZ = z;
      });
    }
  });

  it('el caballo del carro sigue al paso, con cuatro apoyos por ciclo', () => {
    const contacts = hoofContacts(UnitType.TradeCart);
    const frames = contacts.length;
    expect(contacts.every((grounded) => grounded.length >= 2)).toBe(true);
    const landings = contacts.flatMap((grounded, f) =>
      grounded.filter((leg) => !contacts[(f + frames - 1) % frames].includes(leg)),
    );
    expect(landings).toEqual(['leg2', 'leg0', 'leg3', 'leg1']);
  });

  it('llevan la cabeza delante del cuerpo (no metida en él)', () => {
    const U = UnitType;
    for (const [type, headMat] of [
      [U.Sheep, 'sheepFace'],
      [U.Wolf, 'wolf'],
      [U.Deer, 'deer'],
      [U.Boar, 'boar'],
    ] as const) {
      const prims = unitModel(type).pose('idle', 0);
      const zs = prims.filter((p) => p.mat === headMat).map((p) => p.center[2]);
      // La pieza más adelantada de su material (la cabeza) va por delante del centro.
      expect(Math.max(...zs), String(type)).toBeGreaterThan(3);
    }
  });

  it('se giran un poco de frente y de espaldas para que se les vea el costado', () => {
    const U = UnitType;
    expect(unitModel(U.Sheep).turn).toBeGreaterThan(0);
    expect(unitModel(U.Knight).turn).toBeGreaterThan(0);
    expect(unitModel(U.Villager).turn ?? 0).toBe(0);
  });
});

describe('formas redondeadas y líneas interiores', () => {
  const ramps = rampsFor(TEAM_COLORS[1]);
  const opts = { width: 24, height: 24, originX: 12, originY: 20, ramps, outline: false } as const;

  it('un elipsoide se ve redondo (menos píxeles que su caja) y sombreado con varios tonos', () => {
    const cube = rasterize([box([0, 6, 0], [10, 10, 10], 'linen')], 'S', opts);
    const ball = rasterize([ell([0, 6, 0], [10, 10, 10], 'linen')], 'S', opts);
    expect(opaque(ball)).toBeLessThan(opaque(cube) * 0.9);
    const colors = new Set<string>();
    for (let i = 0; i < ball.rgba.length; i += 4) if (ball.rgba[i + 3]) colors.add(`${ball.rgba[i]},${ball.rgba[i + 1]},${ball.rgba[i + 2]}`);
    expect(colors.size).toBeGreaterThanOrEqual(3);
  });

  it('una pieza que se estrecha ocupa menos que la recta', () => {
    const straight = rasterize([shaped(box([0, 6, 0], [6, 10, 6], 'linen'), 'cyl')], 'S', opts);
    const tapered = rasterize([shaped(box([0, 6, 0], [6, 10, 6], 'linen'), 'cyl', 0.5)], 'S', opts);
    expect(opaque(tapered)).toBeLessThan(opaque(straight));
  });

  it('el óvalo redondea las tapas y conserva más volumen en los extremos que el elipsoide', () => {
    const piece = box([0, 9, 0], [14, 16, 10], 'steel');
    const area = (shape: 'cyl' | 'oval' | 'ell') => opaque(rasterize([shaped(piece, shape)], 'SW', opts));
    expect(area('oval')).toBeLessThan(area('cyl'));
    expect(area('oval')).toBeGreaterThan(area('ell'));
  });

  it('la pieza de detrás se oscurece en el borde de la de delante, salvo si son del mismo grupo', () => {
    const back = box([0, 8, -3], [12, 12, 2], 'linen');
    const front = box([0, 6, 3], [4, 6, 2], 'linen');
    const sum = (r: { rgba: Uint8ClampedArray }) => r.rgba.reduce((s, v, i) => (i % 4 === 3 ? s : s + v), 0);
    const plain = rasterize([back, front], 'S', { ...opts, innerLines: false });
    const lined = rasterize([back, front], 'S', opts);
    const grouped = rasterize([{ ...back, group: 'g' }, { ...front, group: 'g' }], 'S', opts);
    expect(sum(lined)).toBeLessThan(sum(plain));
    expect(grouped.rgba).toEqual(plain.rgba);
  });
});

describe('aldeanos', () => {
  const draw = (anim: 'idle' | 'walk', look: number, job: Job) => {
    const m = unitModel(UnitType.Villager);
    return rasterize(m.pose(anim, 0, look, job), 'SW', { width: m.cell, height: m.cell, originX: m.originX, originY: m.originY, ramps: rampsFor(TEAM_COLORS[1]) });
  };

  it('tienen cuatro aspectos distintos (aldeanos y aldeanas)', () => {
    const m = unitModel(UnitType.Villager);
    expect(m.looks?.length).toBe(4);
    const keys = [0, 1, 2, 3].map((l) => draw('idle', l, Job.None).rgba.join(','));
    expect(new Set(keys).size).toBe(4);
  });

  it('cada oficio lleva su herramienta al andar y en reposo', () => {
    expect(unitModel(UnitType.Villager).jobs).toBe(true);
    const jobs = [Job.None, Job.Wood, Job.Mine, Job.Farm, Job.Forage, Job.Build];
    const keys = jobs.map((j) => draw('walk', 0, j).rgba.join(','));
    expect(new Set(keys).size).toBe(jobs.length);
    // Las demás unidades no cambian con el oficio.
    const militia = unitModel(UnitType.Militia);
    expect(militia.jobs ?? false).toBe(false);
  });

  it('las dos manos acompañan cada carga en reposo y durante todo el paso', () => {
    const m = unitModel(UnitType.Villager);
    for (const resource of RESOURCES) {
      for (const anim of ['idle', 'walk'] as const) {
        const frames = m.anims.find((spec) => spec.name === anim)!.frames;
        for (let f = 0; f < frames; f++) {
          const pose = m.pose(anim, f, 0, Job.Wood, resource);
          const load = pose.filter((part) => part.group === 'load');
          expect(load.length).toBeGreaterThan(0);
          for (const group of ['armL', 'armR']) {
            const hand = pose.filter((part) => part.group === group).at(-1)!;
            const touching = load.some((part) => {
              const offset = add(hand.center, scale(part.center, -1));
              const gap = [part.u, part.v, part.w].map((axis, i) => {
                const along = offset[0] * axis[0] + offset[1] * axis[1] + offset[2] * axis[2];
                return Math.max(0, Math.abs(along) - part.half[i]);
              });
              return Math.hypot(...gap) < hand.half[0];
            });
            expect(touching, `${resource} ${anim} ${f} ${group}`).toBe(true);
          }
        }
      }
      const chopping = drawUnitFrame(m, TEAM_COLORS[1], 'chop', 'SW', 0, 0, Job.Wood);
      expect(drawUnitFrame(m, TEAM_COLORS[1], 'chop', 'SW', 0, 0, Job.Wood, 1, resource).rgba).toEqual(chopping.rgba);
    }
  });
});

describe('retratos', () => {
  it('son tarjetas de 44×44: retratos a pie y a caballo y figuras enteras de asedio y fauna', async () => {
    const { unitCard } = await import('../src/render/unit-art');
    const { ICON_SIZE, backdrop } = await import('../src/render/icon-card');
    const bg = backdrop('portrait').rgba;
    const cover = (type: UnitType, bg: Uint8ClampedArray) => {
      const c = unitCard(type, unitModel(type), TEAM_COLORS[1]);
      expect(c.width).toBe(ICON_SIZE);
      let n = 0;
      for (let i = 0; i < bg.length; i += 4) if (c.rgba[i] !== bg[i] || c.rgba[i + 1] !== bg[i + 1] || c.rgba[i + 2] !== bg[i + 2]) n++;
      return n / (ICON_SIZE * ICON_SIZE);
    };
    for (const t of [UnitType.Villager, UnitType.Militia, UnitType.Archer, UnitType.Monk, UnitType.Knight]) expect(cover(t, bg), String(t)).toBeGreaterThan(0.3);
    for (const t of [UnitType.Trebuchet, UnitType.Sheep]) expect(cover(t, backdrop('field', 26).rgba), String(t)).toBeGreaterThan(0.08);
  });
});

describe('doble densidad', () => {
  it('la caída completa deja margen en las direcciones dibujadas a doble densidad', () => {
    for (const t of [UnitType.Villager, UnitType.Besteiro, UnitType.Halberdier, UnitType.Knight, UnitType.Gendarme, UnitType.ScoutBoat]) {
      const m = unitModel(t);
      const last = m.anims.find((a) => a.name === 'die')!.frames - 1;
      for (const dir of DIRECTIONS) {
        const r = drawUnitFrame(m, TEAM_COLORS[1], 'die', dir, last, 0, Job.None, UNIT_DETAIL);
        const b = opaqueBounds(r)!;
        const label = `${UNIT_DEFS[t].name} ${dir}`;
        expect(b.x0, label).toBeGreaterThan(0);
        expect(b.y0, label).toBeGreaterThan(0);
        expect(b.x1, label).toBeLessThan(r.width - 1);
        expect(b.y1, label).toBeLessThan(r.height - 1);
      }
    }
  });

  it('a densidad 2 la figura mide el doble y apoya los pies en el mismo punto', () => {
    expect(UNIT_DETAIL).toBe(2);
    for (const t of [UnitType.Villager, UnitType.Knight, UnitType.Sheep]) {
      const m = unitModel(t);
      const a = opaqueBounds(drawUnitFrame(m, TEAM_COLORS[1], 'idle', 'SW', 0, 0, 0, 1))!;
      const b = opaqueBounds(drawUnitFrame(m, TEAM_COLORS[1], 'idle', 'SW', 0, 0, 0, 2))!;
      const ha = a.y1 - a.y0 + 1;
      const hb = b.y1 - b.y0 + 1;
      // El contorno mide 1 px a las dos densidades: de ahí el margen.
      expect(hb, String(t)).toBeGreaterThanOrEqual(ha * 2 - 5);
      expect(hb, String(t)).toBeLessThanOrEqual(ha * 2 + 3);
      // Los pies, en el mismo punto a las dos densidades (en los animales largos, las patas de delante quedan algo
      // por debajo del origen por la perspectiva, a las dos).
      expect(Math.abs(b.y1 - m.originY * 2 - 2 * (a.y1 - m.originY)), String(t)).toBeLessThanOrEqual(3);
    }
  });
});

describe('movimiento articulado', () => {
  it('en guardia se distinguen los apoyos en diagonal y la respiración no desplaza las botas', () => {
    for (const type of [UnitType.Villager, UnitType.Archer, UnitType.VeteranSwordsman, UnitType.Halberdier]) {
      const m = unitModel(type);
      const boots = (frame: number) => m.pose('idle', frame).filter(p => p.mat === 'boot').map(p => p.center);
      const planted = boots(0);
      const screenX = ([x, , z]: readonly number[]) => -(x + z) * Math.SQRT1_2;
      expect(Math.abs(screenX(planted[0]) - screenX(planted[1]))).toBeGreaterThan(2);
      for (let frame = 1; frame < m.anims.find(a => a.name === 'idle')!.frames; frame++) {
        boots(frame).forEach((foot, i) => foot.forEach((v, axis) => expect(v).toBeCloseTo(planted[i][axis], 6)));
      }
    }
  });

  it('mantiene una suela plantada sin patinar y levanta ambos pies por turnos', () => {
    for (const type of [UnitType.Villager, UnitType.Militia, UnitType.Monk]) {
      const m = unitModel(type);
      const frames = m.anims.find((a) => a.name === 'walk')!.frames;
      const travel = m.stride! * Math.SQRT2 * HALF_W / frames;
      const planted = new Map<string, number>();
      const lifted = new Set<string>();
      for (let f = 0; f < frames; f++) {
        const boots = m.pose('walk', f).filter((p) => p.mat === 'boot');
        expect(boots).toHaveLength(2);
        for (const { center, group } of boots) {
          if (center[1] > 0.44) {
            planted.delete(group!);
            lifted.add(group!);
          } else {
            const z = f * travel + center[2];
            if (planted.has(group!)) expect(z).toBeCloseTo(planted.get(group!)!, 6);
            planted.set(group!, z);
          }
        }
        expect(planted.size).toBeGreaterThan(0);
      }
      expect(lifted.size).toBe(2);
    }
  });

  it('al trabajar, apoya los pies y mantiene las dos manos en el mango', () => {
    const m = unitModel(UnitType.Villager);
    for (const anim of ['chop', 'mine', 'farm'] as const) {
      const spec = m.anims.find((a) => a.name === anim)!;
      const boots = m.pose(anim, 0).filter((p) => p.mat === 'boot');
      for (let f = 0; f < spec.frames; f++) {
        const pose = m.pose(anim, f);
        pose.filter((p) => p.mat === 'boot').forEach((p, i) => {
          p.center.forEach((v, axis) => expect(v).toBeCloseTo(boots[i].center[axis], 6));
        });
        const handle = pose.find((p) => p.group === 'tool' && p.mat === 'wood')!;
        for (const arm of ['armR', 'armL']) {
          const hand = pose.filter((p) => p.group === arm).at(-1)!;
          const d = add(hand.center, scale(handle.center, -1));
          const along = handle.v.reduce((sum, v, axis) => sum + v * d[axis], 0);
          expect(Math.abs(along)).toBeLessThan(handle.half[1]);
          expect(Math.hypot(...add(d, scale(handle.v, -along))), `${anim} ${arm} ${f}`).toBeLessThan(hand.half[0]);
        }
      }
    }
  });

  it('los caballos elevan los anteriores, mantienen los posteriores y apoyan en el impacto', () => {
    for (const type of [UnitType.Knight, UnitType.HeavyKnight, UnitType.Scout, UnitType.Gendarme]) {
      const m = unitModel(type);
      const contacts = (f: number) => m.pose('attack', f)
        .filter((p) => p.mat === 'hoof' && Math.abs(p.center[1] + p.v[1] * p.half[1]) < 1e-6)
        .map((p) => p.group);
      expect(contacts(0)).toHaveLength(4);
      expect(contacts(ATTACK_IMPACT / 2)).toEqual(['leg2', 'leg3']);
      expect(contacts(ATTACK_IMPACT)).toHaveLength(4);
      for (const anim of ['idle', 'walk', 'attack'] as const) {
        for (let f = 0; f < m.anims.find((a) => a.name === anim)!.frames; f++) {
          const pose = m.pose(anim, f);
          const hand = pose.filter((p) => p.group === 'armL').at(-1)!;
          const reins = pose.filter((p) => p.group === 'reins');
          const ends = reins.map((p) => add(p.center, scale(p.v, -p.half[1])));
          expect(ends.filter((end) => Math.hypot(...add(end, scale(hand.center, -1))) < 1e-6)).toHaveLength(2);
        }
      }
    }
  });
});
