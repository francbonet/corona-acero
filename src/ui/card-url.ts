import type { UnitType } from '../data/units';
import { TEAM_COLORS } from '../render/palette';
import { unitModel } from '../render/rig/catalog';
import { unitCard } from '../render/unit-art';

export function imageUrl(img: { width: number; height: number; rgba: Uint8ClampedArray }): string {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0);
  return canvas.toDataURL();
}

/** Retrato del HUD (la tarjeta de 44×44) de una unidad y un jugador. */
const portraitCache = new Map<string, string>();
export function portraitUrl(type: UnitType, player: number): string {
  const key = `${type}:${player}`;
  let url = portraitCache.get(key);
  if (!url) {
    url = imageUrl(unitCard(type, unitModel(type), TEAM_COLORS[player]));
    portraitCache.set(key, url);
  }
  return url;
}
