import { hash2 } from '../engine/rng';
import { createCanvas } from '../render/pixel-canvas';

/** Tejido, papel, marcos, pictogramas y cursores del juego en pixel art. */
type Px = (x: number, y: number, color: string) => void;

function image(w: number, h: number, draw: (px: Px) => void): string {
  const { canvas, ctx } = createCanvas(w, h);
  draw((x, y, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  });
  return canvas.toDataURL();
}

const rnd = (x: number, y: number, s: number) => (hash2(x, y, s) & 0xffff) / 0x10000;

/** Trama de lino azul bajo el esmalte de los paneles. */
function weave(): string {
  return image(24, 24, (px) => {
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
      const t = (x + y) % 4;
      px(x, y, t === 0 ? '#8596a7' : t === 2 ? '#0c1a28' : '#395064');
    }
  });
}

/** Pergamino: crema con fibras y motas (se repite en mosaico). */
function parchmentTile(): string {
  const tones = ['#d3b882', '#e8d2a3', '#f2dfb6', '#f8ebcc'];
  return image(48, 48, (px) => {
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < 48; x++) {
        const fiber = Math.sin(x * 0.21 + y * 0.05 + Math.sin(y * 0.31) * 1.2);
        let i = fiber > 0.985 && rnd(x >> 2, y, 0xf1b) < 0.5 ? 1 : 2;
        const r = rnd(x, y, 0xa11);
        if (r < 0.04) i = 1;
        else if (r > 0.985) i = 0;
        else if (r > 0.94) i = 3;
        px(x, y, tones[i]);
      }
    }
  });
}

/** Filetes de latón y esquinas remachadas (nueve cortes, centro transparente). */
function brassFrame(thin: boolean): string {
  // Un píxel entre las dos esquinas para poder estirar cada lado.
  const size = thin ? 7 : 13;
  return image(size, size, (px) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = Math.min(x, size - 1 - x);
      const dy = Math.min(y, size - 1 - y);
      const shade = Math.min(dx, dy);
      if (shade === (size >> 1)) continue;
      const lit = y + x < size - 1;
      const tones = ['#050d18', lit ? '#d2ac64' : '#866033', '#0b1522', '#31445b', '#1d2d40', '#896e46'];
      px(x, y, tones[shade]);
      if (dx === 1 && dy === 1) px(x, y, '#fff3ba');
      if (!thin && dx + dy === 7 && shade >= 2) px(x, y, '#eab95f');
      if (!thin && dx === 3 && dy === 3) px(x, y, '#ffefae');
    }
  });
}

// ── Cursores (16×16, dibujados a x2) ─────────────────────────────────

const CURSOR_COLORS: Readonly<Record<string, string>> = {
  k: '#140d08',
  s: '#dfe4ec',
  S: '#a0a8b8',
  z: '#6a7080',
  g: '#e3b23c',
  G: '#a8782a',
  w: '#9a6c42',
  W: '#5c3d24',
  f: '#f2c9a0',
  F: '#b97a50',
  i: '#5a5f6c',
};

/** Cursores de texto: cada carácter es un píxel ('.' transparente). El punto activo va en `hot`. */
const CURSORS = {
  /** Guantelete que señala (por defecto). */
  hand: {
    hot: [1, 1],
    rows: [
      'kk..............',
      'kssk............',
      'kSssk...........',
      '.kSssk..........',
      '..kSssk.........',
      '...kSsskkk......',
      '....kSsSssk.....',
      '....kSsSsSsk....',
      '...kkSSsSsSsk...',
      '..kSskSSSSSSk...',
      '..kSSSSzSSSzk...',
      '...kzSSSSzSk....',
      '....kzzzzzk.....',
      '.....kkkkk......',
      '................',
      '................',
    ],
  },
  /** Espada: atacar. */
  sword: {
    hot: [1, 1],
    rows: [
      'kk..............',
      'ksk.............',
      'kSsk............',
      '.kSsk...........',
      '..kSsk..........',
      '...kSsk.........',
      '....kSsk........',
      '.....kSsk.......',
      '......kSsk.kk...',
      '.......kSskgk...',
      '........kSgGk...',
      '.......kgGwk....',
      '......kgkkWwk...',
      '......kk...kWk..',
      '............kk..',
      '................',
    ],
  },
  /** Hacha: talar. */
  axe: {
    hot: [3, 2],
    rows: [
      '................',
      '...kkk..........',
      '..kSssk.........',
      '.kSsssskk.......',
      '.kzSssskWk......',
      '..kzSskwWk......',
      '...kzkwWk.......',
      '.....kwWk.......',
      '......kwWk......',
      '.......kwWk.....',
      '........kwWk....',
      '.........kwWk...',
      '..........kwWk..',
      '...........kkk..',
      '................',
      '................',
    ],
  },
  /** Pico: minar. */
  pick: {
    hot: [2, 2],
    rows: [
      '................',
      '..kkkk..........',
      '.kSsssk.........',
      '..kkkSsk........',
      '.....kSsk.......',
      '....kwkSsk......',
      '...kwWkkzk......',
      '..kwWk..k.......',
      '.kwWk...........',
      'kwWk............',
      'kWk.............',
      '.k..............',
      '................',
      '................',
      '................',
      '................',
    ],
  },
  /** Hoz: recoger comida. */
  sickle: {
    hot: [8, 1],
    rows: [
      '......kkkk......',
      '....kkSsssk.....',
      '...kSskkkSsk....',
      '..kSk.....kSk...',
      '..kSk......kk...',
      '..kSk...........',
      '...kSk..........',
      '....kSkk........',
      '.....kkwk.......',
      '.......kwk......',
      '........kwk.....',
      '.........kWk....',
      '..........kk....',
      '................',
      '................',
      '................',
    ],
  },
  /** Martillo: construir y reparar. */
  hammer: {
    hot: [3, 3],
    rows: [
      '................',
      '..kkkkk.........',
      '.kiiiiik........',
      '.kSssssk........',
      '..kkkzkk........',
      '....kwWk........',
      '.....kwWk.......',
      '......kwWk......',
      '.......kwWk.....',
      '........kwWk....',
      '.........kwWk...',
      '..........kkk...',
      '................',
      '................',
      '................',
      '................',
    ],
  },
} as const;

export type CursorKind = keyof typeof CURSORS;

/** Valor CSS de un cursor propio (con su punto activo), a escala x2. */
function cursorCss(kind: CursorKind): string {
  const c = CURSORS[kind];
  const url = image(32, 32, (px) => {
    c.rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        const color = CURSOR_COLORS[ch];
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) px(x * 2 + dx, y * 2 + dy, color);
      });
    });
  });
  return `url(${url}) ${c.hot[0] * 2} ${c.hot[1] * 2}, auto`;
}

// ── Iconos de la barra de arriba (9×9, para pantallas estrechas) ─────

const ICON_COLORS: Readonly<Record<string, string>> = {
  k: '#140d08',
  p: '#efe0b4',
  g: '#e3b23c',
  G: '#a8782a',
  s: '#dfe4ec',
  S: '#8a92a2',
  w: '#9a6c42',
  b: '#5c3d24',
  r: '#c0392b',
};

const ICONS = {
  /** Corchea: música. */
  music: ['.....kk..', '.....kpk.', '.....kppk', '.....k.kk', '.....k...', '..kkkk...', '.kppppk..', '.kppppk..', '..kkkk...'],
  /** Tres barras: menú. */
  menu: ['.........', 'kkkkkkkkk', 'kpppppppk', 'kkkkkkkkk', 'kpppppppk', 'kkkkkkkkk', 'kpppppppk', 'kkkkkkkkk', '.........'],
  /** Altavoz con ondas: sonido. */
  sound: ['....kk...', '...kpk.k.', 'kkkppk..k', 'kpppppk.k', 'kpppppk.k', 'kkkppk..k', '...kpk.k.', '....kk...', '.........'],
  /** Datos de la selección: espada (ataque), flecha (alcance), escudo (armadura), bota (velocidad), casa (población) y guarnición. */
  statAttack: ['......kkk', '.....ksSk', '....ksSk.', '...ksSk..', 'kk.kSk...', 'kgkSk....', '.kgk.....', 'kwkgk....', 'kkk.k....'],
  statRange: ['.....kkkk', '......ksk', '.....kwkk', '....kwk.k', '...kwk...', '..kwk....', '.rwk.....', 'rrk......', 'kr.......'],
  statArmor: ['.kkkkkkk.', 'ksssSsssk', 'ksSsSsSsk', 'ksssSsssk', 'kSSSSSSSk', '.kSsSsSk.', '.kSsSsSk.', '..kSSSk..', '...kkk...'],
  statSpeed: ['..kkkk...', '..kwwk...', '..kwwk...', '..kwwk...', '..kwwkk..', '..kwwwwkk', '.kwwwwwwk', '.kbbbbbbk', '..kkkkkk.'],
  statPop: ['....k....', '...krk...', '..krrrk..', '.krrrrrk.', 'kkkkkkkkk', '.kpppppk.', '.kpkkkpk.', '.kpkwkpk.', '.kkkkkkk.'],
  statGarrison: ['...kkk...', '..kpppk..', '..kpppk..', '...kkk...', '.kkSSSkk.', 'kSSSSSSSk', 'kSkSSSkSk', 'kSkSSSkSk', '.k.kkk.k.'],
  /** Cabeza de aldeano con sombrero de paja: ociosos. */
  idle: ['..kkkkk..', '.kgggggk.', 'kGGGGGGGk', '.kkpppkk.', '..kpkpk..', '..kpppk..', '...kkk...', '..kGgGk..', '.kGgggGk.'],
  /** Ábaco: asignación de trabajadores. */
  economy: ['.kkkkkkk.', 'kwpppppwk', 'kwgGpgGwk', 'kwpppppwk', 'kwpgGppwk', 'kwpppppwk', 'kwgGgGpwk', 'kwwwwwwwk', '.kkkkkkk.'],
} as const;

function iconUrl(rows: readonly string[]): string {
  return image(rows[0].length, rows.length, (px) => {
    rows.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch !== '.') px(x, y, ICON_COLORS[ch]);
      });
    });
  });
}

export interface Skin {
  /** Cursor CSS por tipo. */
  readonly cursors: Readonly<Record<CursorKind, string>>;
}

/** Genera la piel y la aplica como variables CSS en `root`. */
export function applySkin(root: HTMLElement): Skin {
  const vars: Record<string, string> = {
    '--weave': `url(${weave()})`,
    '--tex-parchment': `url(${parchmentTile()})`,
    '--frame-brass': `url(${brassFrame(false)})`,
    '--frame-gilt': `url(${brassFrame(true)})`,
    '--icon-music': `url(${iconUrl(ICONS.music)})`,
    '--icon-menu': `url(${iconUrl(ICONS.menu)})`,
    '--icon-sound': `url(${iconUrl(ICONS.sound)})`,
    '--icon-idle': `url(${iconUrl(ICONS.idle)})`,
    '--icon-economy': `url(${iconUrl(ICONS.economy)})`,
    '--stat-attack': `url(${iconUrl(ICONS.statAttack)})`,
    '--stat-range': `url(${iconUrl(ICONS.statRange)})`,
    '--stat-armor': `url(${iconUrl(ICONS.statArmor)})`,
    '--stat-speed': `url(${iconUrl(ICONS.statSpeed)})`,
    '--stat-pop': `url(${iconUrl(ICONS.statPop)})`,
    '--stat-garrison': `url(${iconUrl(ICONS.statGarrison)})`,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  const cursors = Object.fromEntries((Object.keys(CURSORS) as CursorKind[]).map((k) => [k, cursorCss(k)])) as Record<CursorKind, string>;
  document.documentElement.style.setProperty('--cursor-hand', cursors.hand);
  return { cursors };
}
