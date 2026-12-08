import { Container, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { UnitType } from '../src/data/units';
import { tileCenterFixed } from '../src/engine/fixed';
import { GameMap } from '../src/map/game-map';
import { EntityRenderer, type EntityArt } from '../src/render/entity-renderer';
import { unitModel } from '../src/render/rig/catalog';
import { DIR8, dirFromScreen, type UnitArt } from '../src/render/unit-art';
import { MoveState } from '../src/sim/entities';
import { moveUnits, separateUnits } from '../src/sim/systems/movement';
import { Simulation } from '../src/sim/simulation';

it('gira entre cuadrantes y conserva un pequeño margen entre dos direcciones vecinas', () => {
  expect(dirFromScreen(1, -1, 'NW')).toBe('NE');
  expect(dirFromScreen(-1, -1, 'NE')).toBe('NW');
  expect(dirFromScreen(-1, 1, 'NE')).toBe('SW');
  expect(dirFromScreen(10, -5, 'E')).toBe('NE');
  expect(dirFromScreen(10, -4.5, 'E')).toBe('E');
  expect(dirFromScreen(0, 0, 'NW')).toBe('NW');
});

it('dibuja el paso actual en el recodo y al llegar, e ignora un empujón posterior', () => {
  const sim = new Simulation({ map: new GameMap(16, 16), seed: 1, tickRate: 20 });
  const [id] = sim.spawnGroup(UnitType.Militia, 1, 8, 8, 1);
  const e = sim.entities;
  const cx = tileCenterFixed(8);
  const cy = tileCenterFixed(8);
  e.x[id] = e.prevX[id] = cx;
  e.y[id] = e.prevY[id] = cy;
  e.speed[id] = 128;
  e.moveState[id] = MoveState.Moving;
  e.path[id] = Int32Array.of(cx - 128, cy, cx - 128, cy - 128);

  const frame = vi.fn<UnitArt['frame']>(() => ({ texture: Texture.EMPTY, flip: false }));
  const art: EntityArt = {
    units: {
      model: unitModel,
      detail: 1,
      ringSmall: Texture.EMPTY,
      ringBig: Texture.EMPTY,
      shadow: () => Texture.EMPTY,
      hitbox: () => ({ halfW: 5, height: 20 }),
      frame,
      frames: () => [],
      pump: () => {},
      hasAnim: () => true,
      icon: () => '',
      iconCanvas: () => { throw new Error('El render de una unidad no necesita un retrato'); },
    },
    buildings: {} as EntityArt['buildings'],
    nodes: {} as EntityArt['nodes'],
  };
  const renderer = new EntityRenderer(sim, art, new Container(), new Container(), new Container());
  const draw = () => renderer.update(0.5, 0, 16, new Set(), 1, null);

  moveUnits(sim);
  expect(e.pathIndex[id]).toBe(1);
  draw();
  expect(DIR8[renderer.lastDir[id]]).toBe('NW');
  expect(frame.mock.lastCall?.[2]).toBe('walk');

  e.prevX[id] = e.x[id];
  e.prevY[id] = e.y[id];
  moveUnits(sim);
  expect(e.moveState[id]).toBe(MoveState.Idle);
  expect(e.path[id]).toBeNull();
  draw();
  expect(DIR8[renderer.lastDir[id]]).toBe('NE');
  expect(frame.mock.lastCall?.[2]).toBe('walk');

  const [next] = sim.spawnGroup(UnitType.Militia, 1, 8, 8, 1);
  e.x[next] = e.prevX[next] = e.x[id] + 8;
  e.y[next] = e.prevY[next] = e.y[id];
  e.prevX[id] = e.x[id];
  e.prevY[id] = e.y[id];
  moveUnits(sim);
  separateUnits(sim);
  expect(e.x[id]).not.toBe(e.prevX[id]);
  draw();
  expect(DIR8[renderer.lastDir[id]]).toBe('NE');
  expect(frame.mock.calls.at(-2)?.[2]).toBe('idle');
});
