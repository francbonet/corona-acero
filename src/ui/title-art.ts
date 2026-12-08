import { BUILDING_DEFS, BuildingType } from '../data/buildings';
import { Resource } from '../data/resources';
import { UnitType } from '../data/units';
import { hash2 } from '../engine/rng';
import { GameMap } from '../map/game-map';
import { Terrain, TreeKind } from '../map/terrain';
import { WallLink } from '../render/arch/models';
import { BuildStage, renderBuilding, renderFlag, renderSails } from '../render/building-art';
import { HALF_H, tileCenterToWorld, tileToWorld } from '../render/iso';
import { renderTree } from '../render/nature-art';
import { TEAM_COLORS } from '../render/palette';
import { createCanvas } from '../render/pixel-canvas';
import { type AnimName, Job, unitModel } from '../render/rig/catalog';
import { mirror } from '../render/rig/raster';
import { type Dir8, drawUnitFrame, drawnDir } from '../render/unit-art';
import { TerrainPainter } from '../render/terrain-art';

const SIZE = 72;
const CENTER = SIZE / 2;
const TEAM = TEAM_COLORS[1];
const ARCH = 'catalan';
const SPECIES = { [TreeKind.Oak]: 'oak', [TreeKind.Pine]: 'pine', [TreeKind.Olive]: 'olive' } as const;

// Huellas respecto al centro de la villa. La plaza separa la fortaleza de la puerta y los campos.
const BUILDINGS = [
  [BuildingType.Castle, 0, -5, 3],
  [BuildingType.Monastery, -4, -3, 3],
  [BuildingType.House, -4, 1, 2],
  [BuildingType.House, -1, 0, 3],
  [BuildingType.Market, 2, 0, 3],
  [BuildingType.House, 5, -3, 3],
  [BuildingType.House, 6, 1, 2],
  [BuildingType.Mill, -1, 7, 2],
  [BuildingType.Farm, 3, 6, 2],
  [BuildingType.Farm, 4, 10, 2],
] as const;
const WALLS: readonly (readonly [number, number])[] = [
  ...Array.from({ length: 13 }, (_, i) => [i - 4, 5] as const),
  ...Array.from({ length: 9 }, (_, i) => [8, i - 4] as const),
];
const WALL_CELLS = new Set(WALLS.map(([x, y]) => `${x}:${y}`));

interface Layer {
  readonly x: number;
  readonly y: number;
  readonly art: HTMLCanvasElement;
}

interface Sprite extends Layer {
  readonly depth: number;
}

interface Scene {
  readonly terrain: TerrainPainter;
  readonly sprites: readonly Sprite[];
}

/** Un vado conecta el camino del mercado con la orilla boscosa. */
function makeTerrain(): GameMap {
  const map = new GameMap(SIZE, SIZE);
  for (let ty = 0; ty < SIZE; ty++) {
    const y = ty - CENTER;
    const river = -9.5 + 2.45 * Math.sin((y - 1) * 0.235) + 0.105 * y;
    for (let tx = 0; tx < SIZE; tx++) {
      const x = tx - CENTER;
      const bank = Math.abs(x - river);
      const i = map.index(tx, ty);
      if (bank < 3.25 && y === 4) map.terrain[i] = Terrain.Ford;
      else if (bank < 1.8) map.terrain[i] = Terrain.Deep;
      else if (bank < 2.85) map.terrain[i] = Terrain.Shallow;
      else if (bank < 3.55) map.terrain[i] = Terrain.Sand;
      else if (y === 4 || (x === 1 && y >= -1 && y <= 13)) map.terrain[i] = Terrain.Dirt;
      else {
        const town = x >= -5 && x <= 10 && y >= -6 && y <= 14;
        const thicket = Math.sin(x * 0.26 + y * 0.12) + Math.cos(y * 0.43 - x * 0.11) > -0.5;
        const seed = hash2(x, y, 81) >>> 0;
        if (!town && thicket && seed % 100 < 43) map.trees[i] = seed % 3 === 0 ? TreeKind.Pine : TreeKind.Oak;
      }
    }
  }
  for (const [x, y] of [[-5, -3], [-3, 7], [3, 4], [5, -4], [7, 8], [0, 11]]) {
    if (map.terrainAt(x + CENTER, y + CENTER) === Terrain.Grass) map.trees[map.index(x + CENTER, y + CENTER)] = TreeKind.Olive;
  }
  return map;
}

function bitmap(width: number, height: number, rgba: Uint8ClampedArray): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(width, height);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  return canvas;
}

/** Compone la escena con los mismos rasterizadores y anclas que se usan en la partida. */
function makeScene(): Scene {
  const map = makeTerrain();
  const sprites: Sprite[] = [];
  const buildings = new Map<string, readonly Layer[]>();
  const building = (type: BuildingType, x: number, y: number, era: number, link = 0) => {
    const key = `${type}:${era}:${link}`;
    let layers = buildings.get(key);
    if (!layers) {
      const r = renderBuilding(type, era, ARCH, BuildStage.Complete, TEAM, link);
      const parts: Layer[] = [{ art: bitmap(r.width, r.height, r.rgba), x: -r.originX, y: -r.originY }];
      for (const em of r.emitters) {
        if (em.kind === 'smoke') continue;
        const flag = em.kind === 'flag';
        const { width, height, frames } = flag ? renderFlag(TEAM, em.w ?? 6, em.h ?? 4) : renderSails(TEAM);
        parts.push({ art: bitmap(width, height, frames[1]), x: em.x - r.originX - (flag ? 0 : width / 2), y: em.y - r.originY - (flag ? 1 : height / 2) });
      }
      layers = parts;
      buildings.set(key, layers);
    }
    const p = tileToWorld(x + CENTER, y + CENTER);
    const depth = p.y + HALF_H * BUILDING_DEFS[type].size;
    for (const layer of layers) sprites.push({ art: layer.art, x: layer.x + p.x, y: layer.y + p.y, depth });
  };
  for (const [type, x, y, era] of BUILDINGS) building(type, x, y, era);
  for (const [x, y] of WALLS) {
    const link = (WALL_CELLS.has(`${x}:${y - 1}`) ? WallLink.North : 0)
      | (WALL_CELLS.has(`${x + 1}:${y}`) ? WallLink.East : 0)
      | (WALL_CELLS.has(`${x}:${y + 1}`) ? WallLink.South : 0)
      | (WALL_CELLS.has(`${x - 1}:${y}`) ? WallLink.West : 0);
    const gate = (x === 1 && y === 5) || (x === 8 && y === 4);
    building(gate ? BuildingType.Gate : BuildingType.StoneWall, x, y, 3, link);
  }
  building(BuildingType.WatchTower, 9, 5, 3);

  const trees = new Map<string, { readonly art: HTMLCanvasElement; readonly ox: number; readonly oy: number }>();
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const species = map.treeAt(x, y);
    if (species === TreeKind.None) continue;
    const variant = hash2(x, y, 13) & 3;
    const key = `${species}:${variant}`;
    let t = trees.get(key);
    if (!t) {
      const r = renderTree(SPECIES[species], variant, 'standing');
      t = { art: bitmap(r.width, r.height, r.rgba), ox: r.anchorX, oy: r.anchorY };
      trees.set(key, t);
    }
    const p = tileCenterToWorld(x, y);
    sprites.push({ art: t.art, x: p.x - t.ox, y: p.y - t.oy, depth: p.y });
  }

  const unit = (type: UnitType, x: number, y: number, dir8: Dir8, anim: AnimName, f: number, look = 0, load?: Resource) => {
    const m = unitModel(type);
    const { dir, flip } = drawnDir(dir8);
    const r = drawUnitFrame(m, type === UnitType.Sheep ? TEAM_COLORS[0] : TEAM, anim, dir, f, look, Job.None, 1, load);
    const p = tileCenterToWorld(x + CENTER, y + CENTER);
    sprites.push({ art: bitmap(r.width, r.height, flip ? mirror(r).rgba : r.rgba), x: Math.round(p.x - m.originX), y: Math.round(p.y - m.originY), depth: p.y });
  };
  unit(UnitType.Knight, 0.4, 3.0, 'SW', 'idle', 0);
  unit(UnitType.Spearman, 0.2, 5.85, 'SW', 'idle', 0);
  unit(UnitType.Spearman, 2.05, 5.7, 'SE', 'idle', 0);
  unit(UnitType.TradeCart, 5.5, 4.25, 'SE', 'walk', 5);
  unit(UnitType.Villager, -2.35, 3.9, 'SE', 'walk', 1, 2, Resource.Wood);
  unit(UnitType.Villager, 1.3, 7.25, 'NE', 'walk', 4, 3, Resource.Food);
  unit(UnitType.Villager, 4.25, 7.15, 'SW', 'farm', 2, 1);
  unit(UnitType.Villager, 5.0, 10.55, 'SE', 'farm', 1);
  unit(UnitType.Sheep, 0.2, 9.5, 'W', 'idle', 0);
  unit(UnitType.Sheep, 0.8, 10.2, 'SW', 'idle', 0);
  unit(UnitType.Sheep, -0.43, 10.3, 'SE', 'idle', 0);

  sprites.sort((a, b) => a.depth - b.depth);
  return { terrain: new TerrainPainter(map), sprites };
}

let scene: Scene | undefined;

/** Reencuadra la misma villa para dejar sitio al menú en cada orientación. */
export function renderTitleArt(w: number, h: number, narrow: boolean): HTMLCanvasElement {
  scene ??= makeScene();
  const { canvas, ctx } = createCanvas(w, h);
  const mid = tileToWorld(CENTER, CENTER);
  const focusX = Math.round(w * (narrow ? 0.47 : 0.72));
  const focusY = Math.round(h * (narrow ? 0.24 : 0.48));
  const ox = focusX - mid.x;
  const oy = focusY - mid.y;
  const ground = scene.terrain.paint(-ox, -oy, w, h, () => true);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(ground), w, h), 0, 0);
  for (const s of scene.sprites) {
    const x = s.x + ox;
    const y = s.y + oy;
    if (x + s.art.width > 0 && x < w && y + s.art.height > 0 && y < h) ctx.drawImage(s.art, x, y);
  }

  // Luz cálida sobre la villa y sombra más fría en el bosque.
  const grade = ctx.createRadialGradient(focusX + 30, focusY, 20, focusX + 30, focusY, Math.max(w, h) * 0.82);
  grade.addColorStop(0, 'rgb(246 177 81 / 0.11)');
  grade.addColorStop(0.35, 'rgb(36 41 35 / 0.04)');
  grade.addColorStop(1, 'rgb(15 21 29 / 0.66)');
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}
