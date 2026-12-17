import { UnitType as U } from '../data/units';
import { backdrop, paintMotif, type CardImage } from './icon-card';

/** Miniaturas dibujadas a 44 px. Cada capa comparte anclas para el cuello, la visera y la mano. */
type Team = readonly [string, string, string];
type Head = 'hair' | 'cap' | 'hood' | 'turban' | 'nasal' | 'kettle' | 'sallet' | 'great';
type Gear = 'axe' | 'sword' | 'spear' | 'pike' | 'halberd' | 'bow' | 'crossbow' | 'gun' | 'staff';
type Coat = 'bay' | 'grey' | 'dark';
type Portrait = {
  head: Head;
  gear: Gear;
  hat?: Team;
  beard?: boolean;
  mount?: Coat;
  plate?: boolean;
  crest?: boolean;
};

const olive = ['#35402d', '#758743', '#bccc6c'] as const;
const leather = ['#672e1d', '#aa5731', '#ea9c54'] as const;
const linen = ['#986946', '#e3b976', '#fff1be'] as const;

const PORTRAITS: Partial<Record<U, Portrait>> = {
  [U.Villager]: { head: 'hair', gear: 'axe', beard: true },
  [U.Militia]: { head: 'cap', gear: 'sword', hat: olive },
  [U.Spearman]: { head: 'cap', gear: 'spear', hat: leather },
  [U.ManAtArms]: { head: 'nasal', gear: 'sword' },
  [U.Swordsman]: { head: 'kettle', gear: 'sword', beard: true },
  [U.VeteranSwordsman]: { head: 'sallet', gear: 'sword', plate: true, crest: true },
  [U.Pikeman]: { head: 'kettle', gear: 'pike' },
  [U.Halberdier]: { head: 'sallet', gear: 'halberd', plate: true },
  [U.Archer]: { head: 'hood', gear: 'bow', hat: olive },
  [U.Crossbowman]: { head: 'kettle', gear: 'crossbow' },
  [U.Paveser]: { head: 'kettle', gear: 'crossbow', beard: true, plate: true },
  [U.Arquebusier]: { head: 'sallet', gear: 'gun', beard: true },
  [U.Monk]: { head: 'hood', gear: 'staff', hat: leather, beard: true },
  [U.Longbowman]: { head: 'hood', gear: 'bow', hat: linen, beard: true },
  [U.Almogavar]: { head: 'cap', gear: 'spear', hat: ['#732139', '#be3b36', '#fc8450'], beard: true },
  [U.Gazi]: { head: 'turban', gear: 'sword', hat: linen, beard: true },
  [U.Besteiro]: { head: 'cap', gear: 'crossbow', hat: olive, beard: true },
  [U.Schiltron]: { head: 'nasal', gear: 'pike', beard: true },
  [U.Scout]: { head: 'hood', gear: 'spear', hat: leather, mount: 'bay' },
  [U.LightCavalry]: { head: 'nasal', gear: 'sword', mount: 'bay' },
  [U.VeteranLightCavalry]: { head: 'kettle', gear: 'sword', mount: 'dark', crest: true },
  [U.Jinete]: { head: 'turban', gear: 'spear', mount: 'grey', hat: linen },
  [U.Knight]: { head: 'great', gear: 'spear', mount: 'grey', crest: true },
  [U.HeavyKnight]: { head: 'great', gear: 'sword', mount: 'grey', plate: true, crest: true },
  [U.Gendarme]: { head: 'sallet', gear: 'spear', mount: 'dark', plate: true, crest: true },
};

// k contorno, a–e acero, f–i piel, j–l pelo, m–o tejido, p–r equipo, s–u oro, x–z caballo.
const PALETTE = {
  k: '#161321', a: '#34344a', b: '#53607b', c: '#889cb3', d: '#c4dbe3', e: '#fffce5',
  f: '#793932', g: '#bd6039', h: '#ed9355', i: '#ffcf88', j: '#412029', l: '#834027',
  s: '#99512c', t: '#f0a533', u: '#ffed90', w: '#82401d', W: '#d88a40',
};

const HEADS: Record<Head, string> = {
  hair: `
      kkkkkkkkk
    kkllhhhllllkk
   klllhlllljjlllkk
  kllhllllljlllljllk
 klllhllljlllljjljjk
 kllljjjlljjjlljjljjk
 kjjjlljjjjjjjjjjjjjk
  kjjjjk    kjjjljjjk
   kk        kjjjjjjk
              kjjjjjk
              kjjjjk
               kjjjk`,
  cap: `
       kkkkkkkk
    kkkmoooonmmkk
  kkooonnnnnnnnmmk
 konnnnnnnnnnnmmmmk
knnnnnnnooooonnnmmmk
kmmmmmoonnnnnnnnnnmk
 kmmnnnnnnnmmmmmmmmk
  kkoonnmmmmmmmmmmmk
  kmnmmmmmmkkkkkkmmk
  kmmkkkkkk      kk
   kk`,
  hood: `
         kkkkkkk
      kkkooonnnnkk
    kkoonnnnnnnnnmk
   konnnnnnnnmmmmnmk
  konnnnnnmmnnnnmnmmk
 konnnnnnmnnnnnnnmmmk
knnooooonnnnnmmnnmmmk
kooookkkkoonnnmmnnmmk
knkk     knonnnmnmmmk
kk        kmnonnmnmmmk
           kmnnnnmmmnk
            kmnnmmmnnmk
             kmnmmmnmmk
             kmnmmmnmmk
             kmnmmnnmmmk
             kmmnnnnmmmk
             kmnnnnmmnmmk
            kmnnnnmmnnmmk
            konnnmmnnmmmk
           konnnmmnnnmmmk
           knnmmmnnnmmmk
          knnmmnnnnmmmk
         knmmnnnnmmmk`,
  turban: `
       kkkkkkkkk
     kkoooooonnnkk
   kkoonmmnnoooonnkk
  koonnooonnnmmnnoonk
 koonmnnnnoooooonnnmk
 konnooonnnmmmnoooonk
konmmnnooooooonnmnonnk
konnoooonnmmnnoooonmnk
knnoonnmmoooonnmmnoonk
 kmmnoooonnmmnnnoonmk
 kmooonnmmmmnnnnmmmkk
  kmmkkkkkkkkmmmmmkk
   kk        kmmmk
              kmmk`,
  nasal: `
         kk
        kdek
      kkedcckk
     keddcccbak
    keddcctcbbak
   keddccutcbbbak
   kddcccutccbbak
  kedcccutccbbbaak
  kddccutccbbbbbak
  kcccutccbbbbbaak
 ktttuttttttsssssakk
 kssutsskakkkkkkssak
   kutk         kbak
   ktk          kcbak
   ktk          kcbak
   ksk          kbcak
   kk           kabak
                kcbak
               kcbabak
               kabcbak
              kcbabaak`,
  kettle: `
       kkkkkkkk
     kkedddccbbkk
    keddecddccbbak
   keddccddccbbbaak
   kddcccddccbbbaak
  kedcccccccbbbaaaak
  kccbbbbbbbaaaaaaak
  kkkkktttttsssssakk
 kkedddccccccccbbbaakk
kedddccccbbbbbbbbbaaaakk
dccbbbbbbbaaaaaaaaaaaaak
akkkkkkkkkkkkkkkkkkkkkk
                kcbak
                kbcak
                kabak
                kcbak
                kbcak
                kabak
                kcbak
                kbcak`,
  sallet: `
       kkkkkkkk
     kkedddcccakk
    kedddcccccbbak
   kededccccccbbbak
  kedddccddcccbbbaak
 keddcccddcbbbbbbaak
 kddcccddcbbbbaaaaak
kddcccccccoooonnnnaak
kccccbbbmmmmmmmnnnmmk
kbbbbbbbbaaaaaaaaaaak
 kkkkkkkkkkkkktaaaaaak
             kskcbbaaak
            kddcbbbaaaak
            kccbbbaaaaaak
            kbbbaaaaaaakk
            kabaaaakkkk
            kaaakkk`,
  great: `
      kkkkkkkkkk
   kkkedddddcccakk
  kuddddeedccccbbsk
  ktttttttttssssssk
  kedddutdcccccbbak
  kddccutcccccbbbak
  kdcccutccccbbbbak
  kcccbutcbbbbbaaak
  kttttttttttsssssk
  kkkkutkkkkkkkkkak
  kkkkutkkkkkkkkkak
  ktttttttttssssssk
  kddcutdcccccbbbak
  kcccutcccccbbbbak
  kdbcutcbcbcbcbcak
  kdbcutcbcbcbcbcak
  kcbcutcbcbcbabaak
  kcbcutcbcbcbabaak
  kcccutccccbbbaaak
   kbbutcbbbbaaaak
    kbutbbbaaaaak
     ktttsssssakk
      kkkkkkkkk`,
};

const WEAPONS: Record<Gear, string> = {
  sword: `
   k
  kek
  kedk
  kedk
  kedk
  kedk
  kedck
  kedck
  kedck
  kedck
  kedck
  kedck
  kedcbk
  kedcbk
  kedcbk
   kedck
   kedck
   kedck
   kedck
   kedck
   kedcbk
   kedcbk
   kedcbk
   kedcbk
   kdccbk
   kdccbk
   kdccbk
   kcccbk
   kcccbk  kk
   kbbbak ktsk
   kbbbakktssk
 kkttututttkk
kuttssrsskk
ktskkktstk
 kk  kwWwk`,
  spear: `
    k
    k
   kdk
   kek
  kedck
  kedck
 kedcbak
 kedcbak
  kdcbk
   kck
   kck
   ktk
   ksk
   ktk
   ksk`,
  pike: `
  kedck
  kedck
  kddbk
  kccbk
  kbbak
   kck
   kck
   ktk
   ksk
   krrkk
   kqqqqkk
   kppqqqqk
   kkkppkk
      kk`,
  halberd: `
    k
   kdk
   kek
   kek
  kedck   kk
  kedck  kedk
  kddckkkedck
   kcdedddcck
  kkccdddccbk
 kkbbcccbbbak
kakktkkbbbaak
kk ksk kbaak
   ktk  kak
   ksk   k`,
  axe: `
   kkk
  kdcck
  kccckkkk
 kkddeddedkk
kcccdededddbk
kbbbccdddccbk
 kkbbcccccbbk
  kbbkaabbak
  kbbk kaak
  kbbk  kk
  ksk`,
  bow: `
    kkk
    kuk
   kskk
   kWkk
  kWw k
  kWw k
 kWwk k
 kWwk k
kWwk  k
kWwk  k
kWwk  k
kWwk  k
kWwk  k
kWwk  k
kWwk  k
kWwk  k
kWwk  k
 kWwk k
 kWwk k
 kWwk k
 kWwk k
  kWwkk
  kWwkk
  kWwwk
   kttk
   kssk
   kttk
   kwWk`,
  crossbow: `
   kdk
  kddck
   kck
   kck
  kWcwk
  kWcwk
  kWcwk
  kWcwk
  kWcwk
  kWcwk
 kkdcbkk
kdddccbbkk
kbbbbaaaabkk
kkttttkkaaabk
 kWwwWk kkaak
 kWwwWk   kak
 kWwwWk    kk
 kWwwWk
 kWwwWk
 kWwwWk
 kWwwWk`,
  gun: `
  kkkkkk
 kbaaaabk
 kkkkkkkk
 kdccbbak
 kdccbbak
  kdcbak
  kdcbak
  kdcbak
  kdcbak
  kdcbak
  kttssk
  kdcbak
  kdcbak
  kdcbak
  kdcbak
  kdcbak
  kdcbak
  kdcbak
 kWwcbawk
 kWwcbawk
 kWwcbawk
 kWwcbawk`,
  staff: `
    k
   kuk
   ktk
 kkkukkk
kutuuuttk
 kkkukkk
   ktk
   ktk
  kttsk
   ksk`,
};

const HORSES = {
  bay: ['#522126', '#a44623', '#e0863f'],
  grey: ['#666076', '#b4b1b5', '#fff6db'],
  dark: ['#291728', '#553036', '#98523a'],
} as const;

export function portrait(type: U, team: Team): CardImage | undefined {
  const spec = PORTRAITS[type];
  if (!spec) return;
  const { head, gear, mount, hat = team, plate } = spec;
  const [m, n, o] = hat;
  const [p, q, r] = team;
  const [x, y, z] = HORSES[mount ?? 'bay'];
  const colors = {
    ...PALETTE, m, n, o, p, q, r, x, y, z,
    ...(type === U.Gazi && { f: '#4f2021', g: '#8f4131', h: '#bb6842', i: '#f09a61' }),
    ...(type === U.Schiltron && { j: '#762027', l: '#da5221' }),
    ...(type === U.Monk && { j: '#80625c', l: '#ddd0b6' }),
  };
  const card = backdrop('portrait');
  const draw = (left: number, top: number, rows: string) => paintMotif(card, left, top, rows, colors);
  const dx = mount ? 5 : 0;
  const dy = mount ? -2 : 0;
  const body = (left: number, top: number, rows: string) => draw(left + dx, top + dy, rows);

  // Jubón, manto del equipo y broche de oro.
  body(1, 24, `
                  kkkkkkkkkkk
                kkfghhhggggffk
               kffghhhggfffffkk
             kkffghhhggfffffkqrkk
           kkrqkkgggfffffkkqrrpqqkk
         kkrqqqqpkkkkkkkqrrrqqpqqqqkk
       kkrrpqqqqqqqqrrrrrrqqpppqqqqppkk
     kkrrrqqpppqqqqqqqqqqqppppqqqppppppkk
    krqqqqpppkkpppppppppppppqqqpppkkpppppk
   kqqqpppkonnnkkkkkkkkkppqqqqpkttttkpppppk
  kqqppppkoonnnnnnnnnnnpqqqqppktuuttskppppk
  kqpppkkonnnnnnnnnnnnpqqqqppktuttstskppppk
 kqqppkmonnnnnnonnnnnpqqqqpppktstttsskppppk
 kqqpkmonnnnnnonnnnnpqqqqpppppksssssppppppk
 kqpkmonnnnnnnnnnnnpqqqqppppqppkkkkpppppppk
kqqpkmnnnnnnnnnnnnpqqqqppppqqpppppqpppqqppk
kqqpkmnnnnnnnnnnnpqqqqppppqqqppppqqppqqqppk
kqpkkmnnnnnnnnnnpqqqqppppqqqpppppqqpqqqqppk
kqpkkmnnnnnnnnnpqqqqppppqqqqppppqqqpqqqqppk
kppkkmnnnnnnnnpqqqqppppqqqqpppppqqppqqqqppk
kppkkmnnnnnnnpqqqqppppqqqqqppppqqqppqqqpppk
kppkkmnnnnnnpqqqqppppqqqqqppppqqqqppqqqpppk`);
  if (plate) body(28, 29, `
     kkkkkkk
   kkedddccckk
  kedeeedcccbak
 kedddcccccbbbak
kddccccbbbbbbbak
kctbbbbbbbaataak
kbbbaaaaaaaaakkk
 kkkkddddccccbbak
   kkkkkbbbbbaaak
   kddcckkkkkkkkk
    kccbbbbbaaaak
     kkkkkkkkkkkk
     kdcbbbbbaaak
      kkkkkkkkkkk`);

  body(13, 7, `
       kkkkkkkkk
     kklljjjjjllkk
    kllljjjjjjjjjjk
   klljjjjjjjjjjjjjk
   kljiiihhhggjjjjjk
   kjiiihhhhhhgljjjk
  kjiiihhhhhhhggljjk
  kiiiihhhggghggljjk
  kihhhggjjjjjggljjk
  kjjiihjjjjghhgljjk
  kfkhiikkeihhhgfjjk
  kgkihhkkehhgghffjk
 kghihhhgggghhhgihfk
khiiihgghhhhhhggghfk
kfffggggghhhhgggfkk
  khhhhhhhgggggggk
  kjjjjjjghggggffk
  kihhhhgggggfffk
  khhhhhhggffffk
  kghhhgggfffkk
   kfffffffkk
    kkkkkkk`);
  if (spec.beard) body(14, 20, `
          jjj
  jjj    jjjj
 jllljjjjljjj
jljjjlljlljjj
 jhhgjllljjjj
 jjjjjjlljjjk
klll jjlljjjk
kjlljjjlljjk
 klljjjljjk
 kjljjljjk
  kjjjjjk
   kkkkk`);
  body(13, 4, HEADS[head]);
  if (head === 'sallet' && gear !== 'gun') body(13, 15, `
 kkkkkkkkkkkktk
 kedddccccbbbak
kddcccccbbbbaak
kdcbcbbababaaak
kdcbbbbbbbaaaak
 kcbcbababaaak
 kccbbbaaaaak
  kcbbaaaaak
   kaaaaaak
    kkkkkk`);
  if (spec.crest) body(21, 0, `
         kkkkkkkkk
     kkkkrrrrrqqqqkkk
   kkrrrqqqqqqpppqqqqkk
  krqqqqppppqqqqppppqqqk
 kqqqppkkkppppqqqqqpppppk
 kqppk    kkkppppqqqpppppk
 kppk       kkkkppppkkkppk
 kstk            kkk   kk`);

  // Las armas ocupan el lado izquierdo, fuera de la cara y de las marcas de mejora.
  if (gear === 'bow') draw(5, 32, 'kWwk\nkWwk\nkWwk\nkWwk');
  else {
    for (let i = 12; i < 44; i++) draw(4, i, gear === 'sword' || gear === 'gun' ? 'kjljk' : 'kWwk');
  }
  draw(2, ({ axe: 10, bow: 4, crossbow: 11, gun: 10, staff: 8, sword: 3, pike: 0, spear: 1, halberd: 0 })[gear], WEAPONS[gear]);
  if (!mount) draw(2, 36, `
   kkkkkk
  kiihhhgk
  kggggffk
  kihhhhgk
  kgggffk
  kihhhgk
   kggfk
    kkk`);

  // Perfil del caballo en primer término, con brida y frontal de la barda.
  if (mount) {
    draw(0, 17, `
         kk      kk
         kyk    kzk
         kzyk  kzyk
         kzyykkzyxkkk
        kkkzyyyxxkkakk
       kkaxyyyyyxkkkaakk
       kaxzyyyyyyxkkkaaak
      kaxzzyytsssyyxxkkaakk
      kkzyyttyyyyyyyxkkkaakk
      kzyytzzyyyxxyyyxkkkakkk
     kzyytzzkkkyyyxyyyxkkkkakk
    kzyytzykekkyyyxxyykxkkkkaak
   kzyytzyyykkyyyxxxyyykkxkkkkak
  kzyytzyyyyyyyyyxxkyyyxkkxkakkak
  kzztyyyyyyyyyxxxkyyzyyxkxxkkkak
 kzztyyyyyyyyyxxkxkyyzyyxkxxkkkakk
 kzyttsyyyyxxxkkxkxyyzzyyxkxxkkkaak
kyyyyytssxxxkk  kxyyyzzyyxkkxxkkkak
kxxxyyyytukk   kxyyyzzzyyxxkxxkkkaak
kakxyyxktuk   kxyyyzzzyyyxxkkxxxkkkk
kxxyyxk ksk  kxyyyzzzyyyxxxkkxxxxkak
 kxxxk   kskkxyyyzzzyyyyxxxkkxxkxkkk
  kkk     kstttyyzzzyyyyxxxkkxxkxxkkk
           kxxstttsssyyyxxxkxxxxkxxkk
          kxxxyyyzzysttttsskkxxxkxxkkk
         kxxxyyyzzzyyyyyyxstttsskkxxkk
        kxxxyyyyzzzyyyyyyxxxxxxstttssk`);
    if (plate) draw(4, 21, `
      kttttstk
    ktedddcccbk
   ktedddcccbbak
   ktddccctttttsk
  ktddccktqqqqpps
  ktccbk kqqqqqps
 ktcbak   kqqqqps
 ktbak     kpqqps
ktbak       kpqps
ktak         kpps
ksk           kss`);
  }
  return card;
}
