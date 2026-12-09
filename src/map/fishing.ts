import { hash2 } from '../engine/rng';
import type { GameMap } from './game-map';
import { terrainRegions } from './regions';
import { Deposit, Terrain, isNavigableWater } from './terrain';

/** Reparte bancos de peces por zonas navegables, sin consumir el PRNG del mapa. */
export function placeFish(map: GameMap, seed: number): void {
  const { width, height, terrain, deposits } = map;
  const { region, sizes } = terrainRegions(terrain, width, isNavigableWater);
  const spacing = 9;
  for (let top = 0; top < height; top += spacing) {
    for (let left = 0; left < width; left += spacing) {
      const banks = new Map<number, { tile: number; score: number }>();
      for (let y = top; y < Math.min(top + spacing, height); y++) {
        for (let x = left; x < Math.min(left + spacing, width); x++) {
          const tile = map.index(x, y);
          const basin = region[tile];
          if (sizes[basin] < 12 || deposits[tile] !== Deposit.None) continue;
          const score = hash2(x, y, seed ^ 0x70657a) + (terrain[tile] === Terrain.Deep ? 0x100000000 : 0);
          if (score > (banks.get(basin)?.score ?? -1)) banks.set(basin, { tile, score });
        }
      }
      for (const { tile } of banks.values()) deposits[tile] = Deposit.Fish;
    }
  }
}
