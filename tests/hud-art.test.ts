import { describe, expect, it } from 'vitest';
import { BuildingType } from '../src/data/buildings';
import { TechType, TECH_DEFS } from '../src/data/techs';
import { UnitType } from '../src/data/units';
import { GameClient, type IconRef } from '../src/game/client';
import { Selection } from '../src/game/selection';
import { buildingIcon } from '../src/render/building-art';
import { ICON_SIZE, type CardImage } from '../src/render/icon-card';
import { TEAM_COLORS } from '../src/render/palette';
import { unitModel } from '../src/render/rig/catalog';
import { unitCard } from '../src/render/unit-art';
import { buildSnapshot } from '../src/ui/hud-model';
import { economyWorld, run, TICK_RATE, villagerAt } from './helpers/world';

describe('iconos del HUD', () => {
  function checkCard(card: CardImage): void {
    expect([card.width, card.height]).toEqual([ICON_SIZE, ICON_SIZE]);
    expect(card.rgba.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  }

  it('distingue las unidades y mantiene el color de equipo en los retratos de la caballería', () => {
    const seen = new Set<string>();
    for (const type of Object.values(UnitType)) {
      const icon = unitCard(type, unitModel(type), TEAM_COLORS[1]);
      checkCard(icon);
      seen.add(icon.rgba.join(','));
    }
    expect(seen.size).toBe(Object.keys(UnitType).length);
    for (const type of [UnitType.Knight, UnitType.HeavyKnight, UnitType.Jinete, UnitType.Gendarme]) {
      const make = (player: number) => unitCard(type, unitModel(type), TEAM_COLORS[player]).rgba;
      expect(make(1)).not.toEqual(make(2));
    }
  });

  it('cada edificio tiene un pendón distinto y conserva el motivo al cambiar de era y arquitectura', () => {
    const badges = new Set<string>();
    const badge = (image: CardImage) => image.rgba.filter((_, i) => i < 12 * ICON_SIZE * 4 && (i >> 2) % ICON_SIZE >= 1 && (i >> 2) % ICON_SIZE < 16).join(',');
    for (const type of Object.values(BuildingType)) {
      const icon = buildingIcon(type, 3, 'catalan', TEAM_COLORS[1]);
      checkCard(icon);
      badges.add(badge(icon));
      expect(badge(buildingIcon(type, 1, 'french', TEAM_COLORS[1]))).toBe(badge(icon));
      expect(badge(buildingIcon(type, 3, 'catalan', TEAM_COLORS[2]))).not.toBe(badge(icon));
    }
    expect(badges.size).toBe(Object.keys(BuildingType).length);
  });

  it('al seleccionar cambia los accesos por órdenes y muestra la mejora en la orden y en la cola', () => {
    const { sim } = economyWorld();
    sim.addPlayer(1, 0);
    sim.players.set(1, [2000, 2000, 2000, 2000]);
    sim.players.era[1] = 1;
    const barracks = sim.placeBuilding(BuildingType.Barracks, 1, 12, 4);
    villagerAt(sim, 9, 8);
    const selection = new Selection();
    const client = new GameClient(sim, selection, 1, () => {}, () => 0);
    const icons = {
      of: (ref: IconRef) => ref.kind === 'unit' || ref.kind === 'building' ? ref.kind + ref.type : ref.kind,
      resource: () => '', building: () => '', unit: (t: UnitType) => 'unit' + t,
    } as unknown as Parameters<typeof buildSnapshot>[1];
    const view = () => buildSnapshot(client, icons);
    expect(view().shortcuts).toEqual({ town: 'building' + BuildingType.TownCenter, villager: 'unit' + UnitType.Villager, hasTown: true });
    selection.replace([barracks]);
    expect(view().shortcuts).toBeNull();
    expect(view().buttons[0]?.icon).toBe('unit' + UnitType.Militia);
    sim.schedule({ type: 'research', player: 1, building: barracks, tech: TechType.ManAtArms });
    run(sim, TECH_DEFS[TechType.ManAtArms].time * TICK_RATE + 2);
    sim.schedule({ type: 'train', player: 1, building: barracks, unitType: UnitType.Militia });
    run(sim, 2);
    expect(view().buttons[0]?.icon).toBe('unit' + UnitType.ManAtArms);
    expect(view().selection?.queue?.[0].icon).toBe('unit' + UnitType.ManAtArms);
    expect(client.commandButtons()[0]?.icon).toEqual({ kind: 'unit', type: UnitType.Militia });
  });
});
