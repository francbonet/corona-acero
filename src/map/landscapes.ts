import { Terrain } from './terrain';

export type MatchLandscape = 'river' | 'lakes' | 'bay';
type Site = readonly [number, number];

const STARTS: Readonly<Record<'river' | 'bay', Readonly<Record<number, readonly Site[]>>>> = {
  river: {
    2: [[0.24, 0.5], [0.76, 0.5]],
    3: [[0.24, 0.25], [0.76, 0.5], [0.24, 0.75]],
    4: [[0.24, 0.25], [0.76, 0.75], [0.76, 0.25], [0.24, 0.75]],
  },
  bay: {
    2: [[0.26, 0.37], [0.74, 0.37]],
    3: [[0.21, 0.28], [0.79, 0.28], [0.5, 0.66]],
    4: [[0.21, 0.27], [0.79, 0.27], [0.35, 0.65], [0.65, 0.65]],
  },
};

/** Posiciones alrededor de la bahía o a ambos lados del río. Los lagos usan el anillo habitual. */
export function landscapeStarts(landscape: MatchLandscape, players: number, width: number, height: number, rotation: number) {
  if (landscape === 'lakes') return undefined;
  const sites = STARTS[landscape][players];
  return sites.map((_, i) => {
    const [u, v] = sites[(i + rotation) % sites.length];
    return { x: Math.floor((rotation & 1 ? 1 - u : u) * width), y: Math.floor(v * height) };
  });
}

/** Terreno de agua o de orilla según la distancia con signo a la costa. */
function shore(distance: number): Terrain | undefined {
  if (distance < -0.024) return Terrain.Deep;
  if (distance < 0) return Terrain.Shallow;
  if (distance < 0.017) return Terrain.Sand;
  return undefined;
}

/** Cada paisaje conserva su forma general. El relieve de la semilla mueve los bordes. */
export function landscapeWater(landscape: MatchLandscape, x: number, y: number, variation: number, phase: number): Terrain | undefined {
  const roughness = (variation - 0.5) * 0.11;
  switch (landscape) {
    case 'river': {
      const axis = 0.5 + 0.066 * Math.sin(y * Math.PI * 2 + phase) + roughness * 0.32;
      const width = 0.062 + 0.012 * Math.sin(y * Math.PI * 4 + phase);
      const distance = Math.abs(x - axis) - width;
      const crossing = Math.min(Math.abs(y - 0.24), Math.abs(y - 0.76));
      if (distance < 0 && crossing < 0.023) return Terrain.Ford;
      return shore(distance);
    }
    case 'lakes': {
      const lake = Math.hypot((x - 0.5) * 0.98, (y - 0.5) * 1.13) - 0.222;
      const ponds = Math.min(Math.hypot(x - 0.13, y - 0.16), Math.hypot(x - 0.86, y - 0.83)) - 0.081;
      return shore(Math.min(lake, ponds) + roughness);
    }
    case 'bay': {
      const inlet = Math.hypot((x - 0.5) * 1.40, (y - 0.085) * 0.93) - 0.40 + roughness;
      const island = Math.hypot((x - 0.425) * 1.1, y - 0.17) - 0.032 + roughness * 0.19;
      return shore(Math.max(inlet, -island));
    }
  }
}
