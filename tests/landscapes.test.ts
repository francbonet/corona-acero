import { describe, expect, it } from 'vitest';
import { UnitType } from '../src/data/units';
import { FP_SHIFT, tileCenterFixed } from '../src/engine/fixed';
import { MAP_SIZES, createMatch, matchFromParams } from '../src/game/match';
import { cloneSim } from '../src/game/save';
import { GameMap } from '../src/map/game-map';
import { generateMatchMap } from '../src/map/generator';
import { Deposit, Terrain, isNavigableWater } from '../src/map/terrain';
import { Comp } from '../src/sim/entities';
import { Pathfinder } from '../src/sim/pathfinding';
import { Simulation } from '../src/sim/simulation';

describe('paisajes de partida', () => {
  for (const [landscape, url] of [['river', 'riberas'], ['lakes', 'lagos'], ['bay', 'bahia']] as const) {
    it(`se puede jugar en ${MAP_SIZES[landscape].name} y comparte el mapa por semilla`, () => {
      const { sim, starts, config } = createMatch(matchFromParams(new URLSearchParams(`seed=claridad&mapa=${url}&rivales=3&ia=no`)));
      const { width, height, terrain, deposits } = sim.map;
      const copy = generateMatchMap({ width, height, seed: config.seed, players: 4, landscape });
      expect(config.mapSize).toBe(landscape);
      expect(copy.terrain).toEqual(terrain);
      expect(copy.deposits).toEqual(deposits);
      expect(new Set(terrain)).toContain(Terrain.Deep);
      expect(new Set(terrain)).toContain(Terrain.Shallow);
      if (landscape === 'river') expect(new Set(terrain)).toContain(Terrain.Ford);
      expect(deposits).toContain(Deposit.Fish);
      deposits.forEach((deposit, tile) => {
        if (deposit === Deposit.Fish) expect(isNavigableWater(terrain[tile])).toBe(true);
      });

      const finder = new Pathfinder(sim.grid);
      const e = sim.entities;
      const first = starts[0].villagers[0];
      for (const start of starts) {
        const id = start.villagers[0];
        const tx = e.x[id] >> FP_SHIFT;
        const ty = e.y[id] >> FP_SHIFT;
        expect(finder.find(e.x[first] >> FP_SHIFT, e.y[first] >> FP_SHIFT, tx, ty).reached).toBe(true);
      }

      const boats = Array.from({ length: e.highWater }, (_, id) => id)
        .filter((id) => e.has(id, Comp.Unit) && e.unitType[id] === UnitType.ScoutBoat);
      expect(boats).toHaveLength(0);
    });
  }
});

it('una barca rodea una isla mientras las tropas del mismo grupo siguen en tierra', () => {
  const map = new GameMap(22, 16);
  for (let y = 3; y < 13; y++) {
    for (let x = 1; x < 21; x++) {
      if (x >= 8 && x <= 12 && y >= 5 && y <= 10) continue;
      map.terrain[map.index(x, y)] = Terrain.Shallow;
    }
  }
  const sim = new Simulation({ map, seed: 1, tickRate: 20 });
  const [boat] = sim.spawnGroup(UnitType.ScoutBoat, 1, 4, 8, 1);
  const [soldier] = sim.spawnGroup(UnitType.Militia, 1, 4, 2, 1);
  const destX = tileCenterFixed(16);
  const destY = tileCenterFixed(8);
  sim.schedule({ type: 'move', player: 1, units: [boat, soldier], x: destX, y: destY });
  for (let tick = 0; tick < 40; tick++) sim.step();
  const saved = cloneSim(sim);
  const e = saved.entities;
  for (let tick = 0; tick < 360; tick++) {
    saved.step();
    expect(map.terrainAt(e.x[boat] >> FP_SHIFT, e.y[boat] >> FP_SHIFT)).toBe(Terrain.Shallow);
    expect(map.terrainAt(e.x[soldier] >> FP_SHIFT, e.y[soldier] >> FP_SHIFT)).toBe(Terrain.Grass);
  }
  expect([e.x[boat], e.y[boat]]).toEqual([destX, destY]);
  expect(e.x[soldier]).not.toBe(tileCenterFixed(4));
});
