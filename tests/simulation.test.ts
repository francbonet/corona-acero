import { describe, expect, it } from 'vitest';
import { Stance } from '../src/data/combat';
import { UnitType } from '../src/data/units';
import { FP_ONE, fixedLength, fixedToTile, tileCenterFixed } from '../src/engine/fixed';
import { generateTestMap } from '../src/map/generator';
import { GameMap } from '../src/map/game-map';
import { Terrain, TreeKind } from '../src/map/terrain';
import type { Command } from '../src/sim/commands';
import { MoveState } from '../src/sim/entities';
import { Simulation } from '../src/sim/simulation';

const TICK_RATE = 20;

/** Escenario de movimiento puro: sin animales y con todas las unidades en postura "no atacar". */
function sandbox(seed = 42): { sim: Simulation; mine: number[]; theirs: number[] } {
  const map = generateTestMap({ width: 64, height: 64, seed: 'pruebas' });
  map.animals.length = 0;
  const sim = new Simulation({ map, seed, tickRate: TICK_RATE });
  const mine = [
    ...sim.spawnGroup(UnitType.Villager, 1, 32, 32, 12),
    ...sim.spawnGroup(UnitType.Militia, 1, 30, 30, 8),
    ...sim.spawnGroup(UnitType.Scout, 1, 34, 30, 4),
  ];
  const theirs = sim.spawnGroup(UnitType.Militia, 2, 35, 35, 5);
  for (const id of [...mine, ...theirs]) sim.entities.stance[id] = Stance.NoAttack;
  return { sim, mine, theirs };
}

function run(sim: Simulation, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.step();
}

const at = (x: number, y: number) => ({ x: tileCenterFixed(x), y: tileCenterFixed(y) });

describe('Simulation', () => {
  it('una unidad sola va al punto exacto', () => {
    const map = new GameMap(16, 16);
    const sim = new Simulation({ map, seed: 1, tickRate: TICK_RATE });
    const id = sim.spawnUnit(UnitType.Villager, 1, tileCenterFixed(2), tileCenterFixed(2));
    sim.schedule({ type: 'move', player: 1, units: [id], x: 10 * FP_ONE + 50, y: 12 * FP_ONE + 200 });
    run(sim, 400);
    const e = sim.entities;
    expect(e.moveState[id]).toBe(MoveState.Idle);
    expect(e.x[id]).toBe(10 * FP_ONE + 50);
    expect(e.y[id]).toBe(12 * FP_ONE + 200);
  });

  it.each([
    ['tierra', UnitType.Villager, Terrain.Grass],
    ['agua', UnitType.FishingBoat, Terrain.Shallow],
  ] as const)('esquiva una unidad quieta en %s sin desplazarla y retoma su camino', (_, type, terrain) => {
    const map = new GameMap(18, 15);
    map.terrain.fill(terrain);
    const sim = new Simulation({ map, seed: 1, tickRate: TICK_RATE });
    const start = at(4, 7);
    const parked = at(8, 7);
    const target = at(13, 7);
    const mover = sim.spawnUnit(type, 1, start.x, start.y);
    const blocker = sim.spawnUnit(type, 1, parked.x, parked.y);
    sim.schedule({ type: 'move', player: 1, units: [mover], ...target });
    let sideways = 0;
    const e = sim.entities;
    for (let tick = 0; tick < 330; tick++) {
      sim.step();
      sideways = Math.max(sideways, Math.abs(e.y[mover] - start.y));
      expect([e.x[blocker], e.y[blocker]]).toEqual([parked.x, parked.y]);
    }
    expect(sideways).toBeGreaterThan(e.radius[blocker]);
    expect([e.x[mover], e.y[mover], e.moveState[mover]]).toEqual([target.x, target.y, MoveState.Idle]);
    expect(e.repaths[mover]).toBe(0);
  });

  it.each([
    ['move', 'move', 6],
    ['move', 'attackMove', 8],
    ['attackMove', 'attackMove', 8],
  ] as const)('dos unidades que se cruzan de frente (%s y %s) llegan a sus destinos', (orderA, orderB, contactTolerance) => {
    const sim = new Simulation({ map: new GameMap(18, 15), seed: 1, tickRate: TICK_RATE });
    const left = at(4, 7);
    const right = at(13, 7);
    const a = sim.spawnUnit(UnitType.Villager, 1, left.x, left.y);
    const b = sim.spawnUnit(UnitType.Villager, 1, right.x, right.y);
    sim.schedule({ type: orderA, player: 1, units: [a], ...right });
    sim.schedule({ type: orderB, player: 1, units: [b], ...left });
    const e = sim.entities;
    let clearance = Infinity;
    for (let tick = 0; tick < 330; tick++) {
      sim.step();
      clearance = Math.min(clearance, fixedLength(e.x[a] - e.x[b], e.y[a] - e.y[b]));
    }
    expect(clearance).toBeGreaterThanOrEqual(e.radius[a] + e.radius[b] - contactTolerance);
    expect([e.x[a], e.y[a]]).toEqual([right.x, right.y]);
    expect([e.x[b], e.y[b]]).toEqual([left.x, left.y]);
  });

  it('dos aldeanos se dan paso de camino a fuentes de recursos opuestas', () => {
    const map = new GameMap(24, 16);
    map.trees[map.index(2, 8)] = TreeKind.Oak;
    map.trees[map.index(21, 8)] = TreeKind.Oak;
    const sim = new Simulation({ map, seed: 1, tickRate: TICK_RATE });
    const a = sim.spawnUnit(UnitType.Villager, 1, tileCenterFixed(4), tileCenterFixed(8));
    const b = sim.spawnUnit(UnitType.Villager, 1, tileCenterFixed(19), tileCenterFixed(8));
    const treeA = sim.grid.occupantAt(21, 8);
    const treeB = sim.grid.occupantAt(2, 8);
    sim.schedule({ type: 'gather', player: 1, units: [a], target: treeA });
    sim.schedule({ type: 'gather', player: 1, units: [b], target: treeB });
    const e = sim.entities;
    let bothWorking = false;
    for (let tick = 0; tick < 440 && !bothWorking; tick++) {
      sim.step();
      bothWorking = e.working[a] === 1 && e.working[b] === 1;
    }
    expect(bothWorking).toBe(true);
    expect([e.taskTarget[a], e.taskTarget[b]]).toEqual([treeA, treeB]);
    expect(e.x[a]).toBeGreaterThan(e.x[b]);
  });

  it('un ariete y un caballero se cruzan dentro de un pasillo sin empujarse a lo largo de él', () => {
    const sim = new Simulation({ map: new GameMap(24, 16), seed: 1, tickRate: TICK_RATE });
    for (let x = 6; x <= 16; x++) {
      sim.grid.setBlocked(x, 7, true);
      sim.grid.setBlocked(x, 9, true);
    }
    const y = 8 * FP_ONE + 20;
    const left = tileCenterFixed(4);
    const right = tileCenterFixed(18);
    const ram = sim.spawnUnit(UnitType.Ram, 1, left, y);
    const knight = sim.spawnUnit(UnitType.Knight, 1, right, y);
    sim.schedule({ type: 'move', player: 1, units: [ram], x: right, y });
    sim.schedule({ type: 'attackMove', player: 1, units: [knight], x: left, y });
    const e = sim.entities;
    let pushed = 0;
    for (let tick = 0; tick < 800; tick++) {
      sim.step();
      for (const id of [ram, knight]) {
        expect(sim.grid.passable(fixedToTile(e.x[id]), fixedToTile(e.y[id]))).toBe(true);
        pushed += Math.abs(e.x[id] - e.prevX[id] - sim.walkDeltaX[id]);
      }
    }
    expect(pushed).toBeLessThan(FP_ONE / 2);
    expect([e.x[ram], e.y[ram], e.x[knight], e.y[knight]]).toEqual([right, y, left, y]);
  });

  it('busca otra ruta si una unidad ocupa un paso sin espacio para esquivarla', () => {
    const sim = new Simulation({ map: new GameMap(23, 16), seed: 1, tickRate: TICK_RATE });
    for (let x = 7; x <= 14; x++) {
      sim.grid.setBlocked(x, 7, true);
      sim.grid.setBlocked(x, 9, true);
    }
    const start = at(4, 8);
    const parked = at(10, 8);
    const target = at(18, 8);
    const mover = sim.spawnUnit(UnitType.Knight, 1, start.x, start.y);
    const blocker = sim.spawnUnit(UnitType.Knight, 1, parked.x, parked.y);
    sim.schedule({ type: 'move', player: 1, units: [mover], ...target });
    const e = sim.entities;
    let wentAround = false;
    for (let tick = 0; tick < 550; tick++) {
      sim.step();
      const x = fixedToTile(e.x[mover]);
      const y = fixedToTile(e.y[mover]);
      expect(sim.grid.passable(x, y)).toBe(true);
      if (x === 10 && y !== 8) wentAround = true;
    }
    expect(wentAround).toBe(true);
    expect([e.x[blocker], e.y[blocker]]).toEqual([parked.x, parked.y]);
    expect([e.x[mover], e.y[mover], e.moveState[mover]]).toEqual([target.x, target.y, MoveState.Idle]);
    expect(e.repaths[mover]).toBeGreaterThan(0);
  });

  it('rodea el agua en vez de atravesarla', () => {
    const map = new GameMap(20, 20);
    for (let y = 0; y < 16; y++) map.terrain[y * 20 + 10] = Terrain.Deep;
    const sim = new Simulation({ map, seed: 1, tickRate: TICK_RATE });
    const id = sim.spawnUnit(UnitType.Scout, 1, tileCenterFixed(5), tileCenterFixed(5));
    const target = at(15, 5);
    sim.schedule({ type: 'move', player: 1, units: [id], ...target });
    const e = sim.entities;
    let maxY = 0;
    for (let i = 0; i < 600; i++) {
      sim.step();
      expect(sim.grid.passable(fixedToTile(e.x[id]), fixedToTile(e.y[id]))).toBe(true);
      maxY = Math.max(maxY, fixedToTile(e.y[id]));
    }
    expect(maxY).toBeGreaterThanOrEqual(16); // tuvo que bajar hasta el final del muro de agua
    expect(fixedLength(e.x[id] - target.x, e.y[id] - target.y)).toBeLessThan(FP_ONE);
  });

  it('un grupo llega al destino, repartido y sin pisar casillas bloqueadas', () => {
    const { sim, mine } = sandbox();
    // Un prado al otro lado de un lago (el agua no se pisa).
    const target = at(44, 46);
    sim.schedule({ type: 'move', player: 1, units: mine, ...target });
    run(sim, 900);
    const e = sim.entities;
    for (const id of mine) {
      expect(e.moveState[id]).toBe(MoveState.Idle);
      expect(sim.grid.passable(fixedToTile(e.x[id]), fixedToTile(e.y[id]))).toBe(true);
      expect(fixedLength(e.x[id] - target.x, e.y[id] - target.y)).toBeLessThan(6 * FP_ONE);
    }
    // No se amontonan: casi ninguna pareja se solapa de forma apreciable.
    let overlaps = 0;
    for (const a of mine) {
      for (const b of mine) {
        if (a >= b) continue;
        const d = fixedLength(e.x[a] - e.x[b], e.y[a] - e.y[b]);
        if (d < (e.radius[a] + e.radius[b]) / 2) overlaps++;
      }
    }
    expect(overlaps).toBeLessThanOrEqual(2);
  });

  it('ignora órdenes sobre unidades de otro jugador', () => {
    const { sim, theirs } = sandbox();
    const before = theirs.map((id) => [sim.entities.x[id], sim.entities.y[id]]);
    sim.schedule({ type: 'move', player: 1, units: theirs, ...at(10, 10) });
    run(sim, 100);
    expect(theirs.map((id) => [sim.entities.x[id], sim.entities.y[id]])).toEqual(before);
  });

  it('stop detiene a las unidades', () => {
    const { sim, mine } = sandbox();
    sim.schedule({ type: 'move', player: 1, units: mine, ...at(5, 5) });
    run(sim, 20);
    sim.schedule({ type: 'stop', player: 1, units: mine });
    run(sim, 2);
    for (const id of mine) expect(sim.entities.moveState[id]).toBe(MoveState.Idle);
  });

  it('respeta el presupuesto de caminos por tick', () => {
    const { sim, mine } = sandbox();
    sim.pathing.nodeBudget = 1;
    sim.schedule({ type: 'move', player: 1, units: mine, ...at(10, 50) });
    sim.step();
    // Con presupuesto mínimo se resuelve una petición por tick.
    expect(sim.pathing.pending).toBe(mine.length - 1);
  });

  it('es determinista: misma semilla y mismas órdenes, mismo estado en cada tick', () => {
    const script: { tick: number; command: (mine: number[]) => Command }[] = [
      { tick: 0, command: (m) => ({ type: 'move', player: 1, units: m, ...at(20, 44) }) },
      { tick: 120, command: (m) => ({ type: 'move', player: 1, units: m.slice(0, 10), ...at(45, 20) }) },
      { tick: 200, command: () => ({ type: 'debugSpawn', player: 2, unitType: UnitType.Scout, tileX: 30, tileY: 34, count: 6 }) },
      { tick: 260, command: (m) => ({ type: 'stop', player: 1, units: m.slice(5, 9) }) },
      { tick: 300, command: (m) => ({ type: 'move', player: 1, units: m, ...at(32, 32) }) },
    ];
    const play = () => {
      const { sim, mine } = sandbox(7);
      for (const s of script) sim.schedule(s.command(mine), s.tick);
      const hashes: number[] = [];
      for (let i = 0; i < 600; i++) {
        sim.step();
        hashes.push(sim.stateHash());
      }
      return { hashes, log: sim.log.length };
    };
    const a = play();
    const b = play();
    expect(a.log).toBe(script.length);
    expect(b.hashes).toEqual(a.hashes);

    // Y una orden distinta cambia el estado.
    const { sim, mine } = sandbox(7);
    sim.schedule({ type: 'move', player: 1, units: mine, ...at(21, 44) });
    run(sim, 50);
    expect(sim.stateHash()).not.toBe(a.hashes[49]);
  });
});
