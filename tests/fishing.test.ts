import { describe, expect, it } from 'vitest';
import { BUILDING_DEFS, BuildingType } from '../src/data/buildings';
import { NodeType } from '../src/data/nodes';
import { Resource } from '../src/data/resources';
import { UNIT_DEFS, UnitType } from '../src/data/units';
import { FP_SHIFT } from '../src/engine/fixed';
import { GameClient } from '../src/game/client';
import { cloneSim } from '../src/game/save';
import { Selection } from '../src/game/selection';
import { GameMap } from '../src/map/game-map';
import { Deposit, Terrain } from '../src/map/terrain';
import { Comp, Task } from '../src/sim/entities';
import { Simulation } from '../src/sim/simulation';
import { canPlaceBuilding } from '../src/sim/world';
import { at, run, runUntil, villagerAt } from './helpers/world';

function shoreWorld(): Simulation {
  const map = new GameMap(24, 18);
  for (let y = 0; y < map.height; y++) {
    for (let x = 10; x < map.width; x++) {
      map.terrain[map.index(x, y)] = y === 8 ? Terrain.Ford : x === 10 ? Terrain.Shallow : Terrain.Deep;
    }
  }
  for (const [x, y] of [[13, 5], [16, 5], [13, 10]]) map.deposits[map.index(x, y)] = Deposit.Fish;
  const sim = new Simulation({ map, seed: 1, tickRate: 20 });
  sim.placeBuilding(BuildingType.TownCenter, 1, 2, 2);
  return sim;
}

describe('pesca', () => {
  it('construye en la orilla, bota una barca y entrega toda la captura tras agotar dos bancos', () => {
    const sim = shoreWorld();
    const e = sim.entities;
    const villager = villagerAt(sim, 6, 5);
    const selection = new Selection();
    const client = new GameClient(sim, selection, 1, (command) => sim.schedule(command));
    const first = at(sim, 13, 5);
    const second = at(sim, 16, 5);
    expect(e.nodeType[first]).toBe(NodeType.Fish);
    e.resAmount[first] = 4;
    e.resAmount[second] = 21;
    const food = sim.players.get(1, Resource.Food);
    const wood = sim.players.get(1, Resource.Wood);
    expect(canPlaceBuilding(sim, BuildingType.Dock, 5, 5)).toBe(false);
    expect(canPlaceBuilding(sim, BuildingType.Dock, 8, 5)).toBe(false);
    expect(client.canPlace(BuildingType.Dock, 7, 4)).toBe(true);

    selection.replace([villager]);
    expect(client.pressHotkey('KeyR')).toBe(true);
    client.place(7, 4, false);
    sim.step();
    const dock = at(sim, 7, 4);
    expect(e.buildingType[dock]).toBe(BuildingType.Dock);
    expect(sim.players.get(1, Resource.Wood)).toBe(wood - BUILDING_DEFS[BuildingType.Dock].cost[Resource.Wood]);
    expect(runUntil(sim, 1100, () => e.built[dock] === 1)).toBeGreaterThan(0);
    expect(e.task[villager]).toBe(Task.None);

    selection.replace([dock]);
    expect(client.rightClick({ id: first, kind: 'node', x: 0, y: 0, halfW: 11, height: 10 }, e.x[first], e.y[first])).toBe('rally');
    expect(client.pressHotkey('KeyQ')).toBe(true);
    const boat = () => sim.unitIds.find((id) => e.unitType[id] === UnitType.FishingBoat);
    expect(runUntil(sim, 600, () => boat() !== undefined)).toBeGreaterThan(0);
    const id = boat() as number;
    expect(e.taskTarget[id]).toBe(first);
    expect(sim.grid.passableFor(e.x[id] >> FP_SHIFT, e.y[id] >> FP_SHIFT, 1, true)).toBe(true);
    expect(sim.players.get(1, Resource.Wood)).toBe(wood - BUILDING_DEFS[BuildingType.Dock].cost[Resource.Wood] - UNIT_DEFS[UnitType.FishingBoat].cost[Resource.Wood]);
    expect(runUntil(sim, 1500, () => sim.players.get(1, Resource.Food) > food)).toBeGreaterThan(0);
    expect(sim.players.get(1, Resource.Food)).toBe(food + 18);
    expect(e.isAlive(first)).toBe(false);

    const saved = cloneSim(sim);
    expect(runUntil(saved, 1800, () => saved.players.get(1, Resource.Food) === food + 25)).toBeGreaterThan(0);
    expect(saved.entities.isAlive(second)).toBe(false);
    expect(saved.entities.carryAmount[id]).toBe(0);
    expect(saved.grid.occupantAt(16, 5)).toBe(0);
    expect(saved.grid.passableFor(16, 5, 1, true)).toBe(true);
  });

  it('filtra órdenes incompatibles y entrega a un embarcadero de la misma masa de agua', () => {
    const sim = shoreWorld();
    const e = sim.entities;
    const dock = sim.placeBuilding(BuildingType.Dock, 1, 7, 0);
    sim.placeBuilding(BuildingType.Dock, 1, 7, 9);
    const mill = sim.placeBuilding(BuildingType.Mill, 1, 7, 5);
    const villager = villagerAt(sim, 6, 4);
    const fish = at(sim, 13, 5);
    const fishAcrossFord = at(sim, 13, 10);
    const [boat] = sim.spawnGroup(UnitType.FishingBoat, 1, 13, 6, 1);
    const selection = new Selection();
    const client = new GameClient(sim, selection, 1, (command) => sim.schedule(command));
    selection.replace([boat]);
    expect(client.pressHotkey('KeyR')).toBe(false);
    expect(client.idleVillagers()).toEqual([villager]);

    sim.schedule({ type: 'build', player: 1, units: [boat], buildingType: BuildingType.Dock, tileX: 7, tileY: 3, queue: false });
    sim.schedule({ type: 'gather', player: 1, units: [villager], target: fish });
    sim.schedule({ type: 'gather', player: 1, units: [boat], target: fishAcrossFord });
    run(sim, 2);
    expect(e.task[boat]).toBe(Task.None);
    expect(e.task[villager]).toBe(Task.None);
    expect(at(sim, 7, 3)).toBe(0);

    e.carryAmount[boat] = 18;
    e.carryKind[boat] = Resource.Food;
    sim.schedule({ type: 'deliver', player: 1, units: [boat], target: mill });
    sim.step();
    expect(e.task[boat]).toBe(Task.None);
    selection.replace([villager, boat]);
    const bank = { id: fish, kind: 'node', x: 0, y: 0, halfW: 11, height: 10 } as const;
    expect(client.rightClick(bank, e.x[fish], e.y[fish])).toBe('work');
    expect(runUntil(sim, 6, () => e.taskTarget[boat] === dock)).toBeGreaterThan(0);
    expect(e.task[boat]).toBe(Task.Deliver);
    expect(e.task[villager]).toBe(Task.None);
    expect(runUntil(sim, 500, () => e.carryAmount[boat] === 0)).toBeGreaterThan(0);
    expect(e.has(boat, Comp.Unit)).toBe(true);
  });
});
