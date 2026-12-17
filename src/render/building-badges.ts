import { BuildingType as B } from '../data/buildings';
import { type CardImage, paintMotif } from './icon-card';

/** Emblema de cada oficio en un pendón del equipo. La tecla se coloca en la esquina opuesta. */
const EMBLEMS: Record<B, string> = {
  [B.TownCenter]: '    g    /g  ggg  g/ggggggggg/ ggggggg / ggggggg /         / ggggggg ',
  [B.House]: '    g    /   ggg g /  gggggg / ggggggg /ggggggggg/ gg   gg / gg   gg / gg   gg ',
  [B.Mill]: '  gg    g/   g   gg/   gg gg /    gg   /   gg    /  gg gg  / gg   gg / g   gg  ',
  [B.LumberCamp]: '    g    /  ggggg  /   ggg   / ggggggg /  ggggg  /ggggggggg/    g    /    g    ',
  [B.MiningCamp]: '  ggg    /    ggg g/     ggg /    gggg /   gg  g /  gg   g / gg      /gg       ',
  [B.Farm]: '    g    / g  g  g / gg g gg /  ggggg  / g  g  g /  gg gg  /   ggg   /    g    ',
  [B.Barracks]: '       gg/      ggg/     ggg / g  ggg  /  gggg   /   gg    /  g gg   /gg   g   ',
  [B.ArcheryRange]: '  ggggg  / g     g /g  ggg  g/g  ggg  g/g  ggg  g/ g     g /  ggggg  ',
  [B.Stable]: ' gg   gg /gg     gg/gg     gg/gg     gg/gg     gg/ gg   gg /  ggggg  ',
  [B.WatchTower]: 'gg  g  gg/ggggggggg/  gg gg  /  gg gg  /  ggggg  /  ggggg  / ggggggg ',
  [B.Palisade]: ' g  g  g /ggggggggg/ g  g  g / g  g  g /ggggggggg/ g  g  g / g  g  g ',
  [B.StoneWall]: 'gggg gggg/gggg gggg/         /gg ggg gg/gg ggg gg/         /gggg gggg/gggg gggg',
  [B.Gate]: '   ggg   /  ggggg  / gg   gg / ggggggg / gg g gg / gg   gg / gg   gg ',
  [B.Market]: '  gg gg  /   ggg   /  ggggg  / ggggggg / gg g gg / ggggggg /  ggggg  ',
  [B.Blacksmith]: '   gggggg/ggggggggg/ ggggggg /   gggg  /    gg   /   gggg  /  gggggg ',
  [B.University]: 'gg     gg/gggg gggg/gggg gggg/gggg gggg/gggg gggg/gggg gggg/   g g   ',
  [B.Monastery]: '    g    /    g    / ggggggg /    g    /    g    /    g    /    g    /    g    ',
  [B.SiegeWorkshop]: '  ggggg  / g  g  g /g   g   g/ggggggggg/g   g   g/ g  g  g /  ggggg  ',
  [B.Castle]: 'g g   g g/ggg   ggg/gggg gggg/ggggggggg/ggg   ggg/ggg   ggg/ggg   ggg',
  [B.Foundry]: '    g    /    gg   /  g ggg  / ggggg g / gggg gg / gg g gg /  g   g  /   ggg   ',
  [B.Cathedral]: '    g    /  g g g  /   ggg   /ggggggggg/   ggg   /  g g g  /    g    ',
  [B.Dock]: '    g    /   ggg   /    g    /  ggggg  /g   g   g/gg  g  gg/ ggggggg /   ggg   ',
};

export function buildingBadge(card: CardImage, type: B, team: readonly [string, string, string]): void {
  const colors = { k: '#111524', t: '#f4c572', a: team[0], b: team[1], g: '#ffefba' };
  paintMotif(card, 1, 0, `ktbbbbbbbbbbbbtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
ktbaaaaaaaaaabtk
 kttbbbbbbbbttk
   kttbbbbttk
     kttttk
       kk`, colors);
  paintMotif(card, 4, 2, EMBLEMS[type].replaceAll('/', '\n'), colors);
}
