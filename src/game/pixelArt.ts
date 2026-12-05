import { ChickenVisuals, EnemyArchetype, LootRarity, SurfaceType } from './types';

/**
 * Handcrafted 16x16 Pixel-Art Sprite & Tile Synthesizer.
 * Renders crisp integer-scaled pixel art onto offscreen canvases (cached once)
 * so runtime Canvas2D drawing stays blazing fast with authentic retro fidelity.
 */

export type PaletteMap = Record<string, string>;

function makePixelCanvas(grid: string[], palette: PaletteMap, scale = 1): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0]?.length ?? 16;
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return c;
}

const WALL_BASE_GRID = [
  'hhhhhhhhhhhhhhhh',
  'hmmmmmmhmmmmmmmh',
  'hmMMMMmhmMMMMMmh',
  'hmMMMMmhmMMMMMmh',
  'hddddmmhddddmmmd',
  'bbbbbbbbbbbbbbbb',
  'bmmhmmmmmmmhmmmm',
  'bmMhmmMMMMmhmMMm',
  'bmMhmMMMMMmhmMMm',
  'bddhdddddddhdddd',
  'bbbbbbbbbbbbbbbb',
  'ddddbbbbddddbbbb',
  'sSSssSSssSSssSSs',
  'sSSssSSssSSssSSs',
  'dddddddddddddddd',
  'bbbbbbbbbbbbbbbb',
];

const WALL_CRACKED_GRID = [
  'hhhhhhhhhhhhhhhh',
  'hmmmmmmhmmmmmmmh',
  'hmMMbMmhmMMMMMmh',
  'hmMMbMmhmMMbMMmh',
  'hddddmmhdddcdmmd',
  'bbbbbbbbbbbbbbbb',
  'bmmhmmmmmmmhmmmm',
  'bmMhmmMMcMmhmMMm',
  'bmMhmMMbMMmhmMMm',
  'bddhdddddddhdddd',
  'bbbbbbbbbbbbbbbb',
  'ddddbbbbddddbbbb',
  'sSSsbSSssSSssSSs',
  'sSSssSSssSSscSSs',
  'dddddddddddddddd',
  'bbbbbbbbbbbbbbbb',
];

const FLOOR_VARIANTS: string[][] = [
  [
    'bbbbbbbbbbbbbbbb',
    'bhhhhhhhbhhhhhhb',
    'bhmmmmmmdhmmmmmb',
    'bhmMMMMmdhMMMMmb',
    'bhmMMMMmdhMMMMmb',
    'bhmMMMMmdhMMMMmb',
    'bdddddddddddddd.',
    'bbbbbbbbbbbbbbbb',
    'bhhhbhhhhhhhhhhb',
    'bhmmbhmmmmmmmmmb',
    'bhmMbhMMmMMMMMMb',
    'bhmMbhMMMMMMMMMb',
    'bhmMbhMMMMMMMMMb',
    'bhmMbhMMMMMMmmmb',
    'bddddbdddddddddb',
    'bbbbbbbbbbbbbbbb',
  ],
  [
    'bbbbbbbbbbbbbbbb',
    'bhhhhhhhhhhbhhhb',
    'bhmmmmmmmmmbhmmb',
    'bhmMMbMMMMmbhMmb',
    'bhmMMMbMMMmbhMmb',
    'bhmMMMMbMMmbhMmb',
    'bddddddddddbdddb',
    'bbbbbbbbbbbbbbbb',
    'bhhhhhhbhhhhhhhb',
    'bhmmmmmbhmmmmmmb',
    'bhmMMMMbhMMMMMmb',
    'bhmMMmMbhMMmMMmb',
    'bhmMMMMbhMMMMMmb',
    'bhmMMMMbhMMMMMmb',
    'bddddddbdddddddb',
    'bbbbbbbbbbbbbbbb',
  ],
  [
    'bbbbbbbbbbbbbbbb',
    'bhhhhhhhbhhhhhhb',
    'bhmmgmmmbhmmmmmb',
    'bhmggMMmbhMMMMmb',
    'bhmMMMMmbhMMMMmb',
    'bhmMMMMmbhMMMMmb',
    'bdddddddbdddddd.',
    'bbbbbbbbbbbbbbbb',
    'bhhhhhbhhhhhhhhb',
    'bhmmmmbhmmmmmmmb',
    'bhmMMMbhMMMMMMmb',
    'bhmMMMbhMMMMgMmb',
    'bhmMMMbhMMMggMmb',
    'bhmMMMbhMMMMMMmb',
    'bdddddbddddddddb',
    'bbbbbbbbbbbbbbbb',
  ],
  [
    'bbbbbbbbbbbbbbbb',
    'bhhhhhbhhhhhhhhb',
    'bhmmmmbhmmmmmmmb',
    'bhmMMMbhMMMMMMmb',
    'bhmMMMbhMMhMMMmb',
    'bhmMMMbhMMMMMMmb',
    'bdddddbddddddddb',
    'bbbbbbbbbbbbbbbb',
    'bhhhhhhhhhbhhhhb',
    'bhmmmmmmmmbhmmmb',
    'bhmMMMMMMMbhMMmb',
    'bhmMmMMMMMbhMMmb',
    'bhmMMMMMMMbhMMmb',
    'bhmMMMMMMmbhMMmb',
    'bdddddddddbddddb',
    'bbbbbbbbbbbbbbbb',
  ],
];

const STAIRS_GRID = [
  'gggggggggggggggg',
  'gbbbbbbbbbbbbbbg',
  'gbGGGGGGGGGGGGbg',
  'gbGddddddddddGbg',
  'gbbbbbbbbbbbbbbg',
  'gbbbGGGGGGGGGGbg',
  'gbbbGddddddddGbg',
  'gbbbbbbbbbbbbbbg',
  'gbbbbbGGGGGGGGbg',
  'gbbbbbGddddddGbg',
  'gbbbbbbbbbbbbbbg',
  'gbbbbbbbGGGGGGbg',
  'gbbbbbbbGddddGbg',
  'gbbbbbbbbbbbbbbg',
  'gbbbbbbbbbbbbbbg',
  'gggggggggggggggg',
];

const SHRINE_FRAME_0 = [
  '......gggg......',
  '....ggccccgg....',
  '...gc..GG..cg...',
  '..gc.GccccG.cg..',
  '..g..ccGGcc..g..',
  '..g...GGGG...g..',
  '..g..ccGGcc..g..',
  '..gc.GccccG.cg..',
  '...gc..GG..cg...',
  '....ggssssgg....',
  '...sSSSSSSSSs...',
  '..sSGGGGGGGGSs..',
  '..sSSSSSSSSSSs..',
  '.sdddddddddddds.',
  '.sbbbbbbbbbbbbs.',
  '..ssssssssssss..',
];

const SHRINE_FRAME_1 = [
  '.....gGGGGg.....',
  '....gGccccGg....',
  '...gG..cc..Gg...',
  '..gG.cGGGGc.Gg..',
  '..g..GGccGG..g..',
  '..g...cccc...g..',
  '..g..GGccGG..g..',
  '..gG.cGGGGc.Gg..',
  '...gG..cc..Gg...',
  '....ggssssgg....',
  '...sSSSSSSSSs...',
  '..sSccccccccSs..',
  '..sSSSSSSSSSSs..',
  '.sdddddddddddds.',
  '.sbbbbbbbbbbbbs.',
  '..ssssssssssss..',
];

const HERO_FRAME_0 = [
  '.....oooooo.....',
  '....oSSSSSSo....',
  '...oSShhhhSSo...',
  '...oSovvvvoSo...',
  '...oSSSSSSSSo..w',
  '....oooooooo..wW',
  '...oggBBBBggo.wW',
  '..oBggBBBBggBbwW',
  '..oBBgBBBBgBBgW.',
  '..oBBgBBBBgBBgo.',
  '..oBBggggggBBgo.',
  '...oBBBBBBBBo...',
  '...oBBooBBBo....',
  '...oBBooBBBo....',
  '...oddoooddo....',
  '....oo...oo.....',
];

const HERO_FRAME_1 = [
  '................',
  '.....oooooo.....',
  '....oSSSSSSo....',
  '...oSShhhhSSo..w',
  '...oSovvvvoSo.wW',
  '...oSSSSSSSSo.wW',
  '....oooooooo..wW',
  '...oggBBBBggo.W.',
  '..oBggBBBBggBgo.',
  '..oBBgBBBBgBBgo.',
  '..oBBggggggBBgo.',
  '...oBBBBBBBBo...',
  '...oBBooBBBo....',
  '..oBBoo..oBBo...',
  '..oddo....ddo...',
  '...oo......oo...',
];

const MIRE_STALKER_0 = [
  '................',
  '....oo....oo....',
  '...oGgo..ogGo...',
  '...oGGooooGGo...',
  '..oGGGggggGGGo..',
  '..oGGgGGGGgGGo..',
  '.oGGgyyGGyyGGo..',
  '.oGGgyyGGyyGGo..',
  '.oGGGgGGGGgGGGo.',
  '.oGGgwwwwwwgGGo.',
  '..oGGgddddgGGo..',
  '..oGGGGGGGGGGoo.',
  '...oGddGGddGo...',
  '...oGdo..odGo...',
  '...ooo....ooo...',
  '................',
];

const MIRE_STALKER_1 = [
  '................',
  '................',
  '....oo....oo....',
  '...oGgo..ogGo...',
  '..oGGGooooGGGo..',
  '.oGGGGggggGGGGo.',
  '.oGGgyyGGyyGGGo.',
  '.oGGgyyGGyyGGGo.',
  '.oGGGgGGGGgGGGo.',
  '.oGGgwwwwwwgGGo.',
  '..oGGgddddgGGo..',
  '..oGGGGGGGGGGoo.',
  '..oGddo..oddGo..',
  '..oooo....oooo..',
  '................',
  '................',
];

const CINDER_CULTIST_0 = [
  '......oooo......',
  '.....oRRRRo.....',
  '....oRRrrRRo....',
  '...oRRooooRRo..y',
  '...oRooyyooRo.fy',
  '...oRooooooRo.ff',
  '....oRRRRRRo..oo',
  '...oRggRRggRo.ob',
  '..oRRgRRRRgRRoob',
  '..oRRgRRRRgRRgob',
  '..oRRgRRRRgRRoob',
  '..oRRRggggRRRoob',
  '.oRRRRRRRRRRRRo.',
  '.oRRrrRRRRrrRRo.',
  '.oooooooooooooo.',
  '................',
];

const CINDER_CULTIST_1 = [
  '..............y.',
  '......oooo...fyf',
  '.....oRRRRo..fff',
  '....oRRrrRRo..oo',
  '...oRRooooRRo.ob',
  '...oRooyyooRo.ob',
  '...oRooooooRo.ob',
  '....oRRRRRRo..ob',
  '...oRggRRggRo.ob',
  '..oRRgRRRRgRRoob',
  '..oRRgRRRRgRRgob',
  '..oRRRggggRRRoob',
  '.oRRRRRRRRRRRRo.',
  '.oRRrrRRRRrrRRo.',
  '.oooooooooooooo.',
  '................',
];

const BASALT_GOLEM_0 = [
  '...oooooooooo...',
  '..oSShhhhhhSSo..',
  '.oSSMMMMMMMMSSo.',
  '.oSMoMffffMoMSo.',
  'ooSMMMffffMMMSoo',
  'oSSMMMMMMMMMMSSo',
  'oSMMMffyyffMMMSo',
  'oSMMMffyyffMMMSo',
  'oSSMMffffffMMSSo',
  'ooSSMMMMMMMMSSoo',
  '.oSSoMMMMMMoSSo.',
  '.oSSoMMMMMMoSSo.',
  '.oSSoMMooMMoSSo.',
  '.oo.oMMooMMo.oo.',
  '....oSSooSSo....',
  '....oooooooo....',
];

const BASALT_GOLEM_1 = [
  '.oo..........oo.',
  'oSSooooooooooSSo',
  'oSMoShhhhhhSoMSo',
  'oSSMMMMMMMMMMSSo',
  '.oSMoMffffMoMSo.',
  '.oSMMMffffMMMSo.',
  '.oSSMMMMMMMMSSo.',
  '..oSMffyyffMSo..',
  '..oSMffyyffMSo..',
  '..oSSffffffSSo..',
  '...oSMMMMMMSo...',
  '...oSMMooMMSo...',
  '...oSMMooMMSo...',
  '...oSSSooSSSo...',
  '...oooooooooo...',
  '................',
];

const VOLTAIC_WISP_0 = [
  '.......y........',
  '......yyy.......',
  '....y..y..c.....',
  '.....ooyoo......',
  '...coYYYYYoc....',
  '..c.oYwwwYo.y...',
  '.y..oYwwwYo..c..',
  '....oYYwYYo.....',
  '...coYYYYYoc....',
  '....ooYYYoo.....',
  '..y...oyo...y...',
  '.......y........',
  '......c.y.......',
  '.......c........',
  '................',
  '................',
];

const VOLTAIC_WISP_1 = [
  '......c.........',
  '.......y..y.....',
  '...y..yyy.......',
  '.....ooyoo...c..',
  '..c.oYYYYYo.....',
  '....oYwwwYo.y...',
  '...coYwwwYo.....',
  '..y.oYYwYYo.c...',
  '....oYYYYYo.....',
  '....ooYYYoo..y..',
  '.....c.yo.......',
  '......y.........',
  '.....y.c........',
  '................',
  '................',
  '................',
];

const OBSIDIAN_WARDEN_0 = [
  '.gg..........gg.',
  '.gGg.oooooo.gGg.',
  '..gGoBBBBBBogG..',
  '..ooBggggggBoo..',
  '..oBBrrrrrrBBo.w',
  '..oBBrryyrrBBo.W',
  '..oBBBBBBBBBBowW',
  '.ooBgBBBBBBgBbwW',
  'oBBgBBggggBBgBW.',
  'oBBgBgffffgBgBo.',
  'oBBgBgfyyfgBgBo.',
  'oBBgBBggggBBgBo.',
  '.ooBBBBBBBBBBoo.',
  '..oBBBBooBBBBo..',
  '..oBBggooggBBo..',
  '..oooooooooooo..',
];

const OBSIDIAN_WARDEN_1 = [
  '................',
  '.gg..........gg.',
  '.gGg.oooooo.gGg.',
  '..gGoBBBBBBogG.w',
  '..ooBggggggBoo.W',
  '..oBBrrrrrrBBowW',
  '..oBBrryyrrBBowW',
  '..oBBBBBBBBBBoW.',
  '.ooBgBBBBBBgBBo.',
  'oBBgBBggggBBgBo.',
  'oBBgBgffffgBgBo.',
  'oBBgBgfyyfgBgBo.',
  'oBBgBBggggBBgBo.',
  '.ooBBBBooBBBBoo.',
  '..oBBggooggBBo..',
  '..oooooooooooo..',
];

function buildChickenPixelGrid(
  crestStyle: ChickenVisuals['crestStyle'],
  tailPlume: ChickenVisuals['tailPlume'],
  frame: 0 | 1
): string[] {
  const g: string[][] = Array.from({ length: 16 }, () => Array(16).fill('.'));
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = ch;
  };
  const dy = frame === 1 ? -1 : 0;

  if (tailPlume === 'phoenix') {
    put(1, 5 + dy, 'o'); put(2, 4 + dy, 's'); put(3, 4 + dy, 'p');
    put(1, 6 + dy, 's'); put(2, 5 + dy, 's'); put(3, 5 + dy, 's');
    put(2, 6 + dy, 'p'); put(3, 6 + dy, 'p'); put(1, 7 + dy, 'p');
    put(2, 7 + dy, 's'); put(3, 7 + dy, 'p'); put(2, 8 + dy, 'o');
  } else if (tailPlume === 'voltaic') {
    put(1, 4 + dy, 's'); put(2, 5 + dy, 's'); put(1, 6 + dy, 's');
    put(2, 6 + dy, 's'); put(3, 6 + dy, 'p'); put(2, 7 + dy, 's');
    put(3, 7 + dy, 'p'); put(3, 8 + dy, 'o');
  } else if (tailPlume === 'swept') {
    put(1, 6 + dy, 's'); put(2, 5 + dy, 's'); put(3, 6 + dy, 's');
    put(2, 6 + dy, 's'); put(2, 7 + dy, 'p'); put(3, 7 + dy, 'p');
  } else {
    put(2, 6 + dy, 's'); put(2, 7 + dy, 's'); put(3, 7 + dy, 'p');
  }

  if (crestStyle === 'halo') {
    put(8, 1 + dy, 'g'); put(9, 1 + dy, 'g'); put(10, 1 + dy, 'g'); put(11, 1 + dy, 'g');
    put(9, 3 + dy, 'c'); put(10, 2 + dy, 'c'); put(11, 3 + dy, 'c');
  } else if (crestStyle === 'crown') {
    put(8, 2 + dy, 'g'); put(10, 2 + dy, 'g'); put(12, 2 + dy, 'g');
    put(8, 3 + dy, 'g'); put(9, 3 + dy, 'g'); put(10, 3 + dy, 'g'); put(11, 3 + dy, 'g'); put(12, 3 + dy, 'g');
  } else if (crestStyle === 'flame') {
    put(10, 1 + dy, 'c'); put(9, 2 + dy, 'c'); put(10, 2 + dy, 'b'); put(11, 2 + dy, 'c');
    put(8, 3 + dy, 'c'); put(9, 3 + dy, 'c'); put(10, 3 + dy, 'c'); put(11, 3 + dy, 'c');
  } else if (crestStyle === 'crystal') {
    put(10, 1 + dy, 'i'); put(9, 2 + dy, 'i'); put(10, 2 + dy, 'w'); put(11, 2 + dy, 'i');
    put(9, 3 + dy, 'i'); put(10, 3 + dy, 'i'); put(11, 3 + dy, 'i');
  } else {
    put(9, 2 + dy, 'c'); put(11, 2 + dy, 'c');
    put(9, 3 + dy, 'c'); put(10, 3 + dy, 'c'); put(11, 3 + dy, 'c');
  }

  for (let x = 8; x <= 12; x++) {
    put(x, 4 + dy, 'p');
    put(x, 5 + dy, 'p');
    put(x, 6 + dy, 'p');
  }
  put(8, 3 + dy, g[3 + dy]?.[8] === '.' ? 'o' : g[3 + dy][8]);
  put(7, 4 + dy, 'o'); put(7, 5 + dy, 'o');
  put(13, 4 + dy, 'o');

  put(11, 5 + dy, 'o');
  put(12, 4 + dy, 'w');

  put(13, 5 + dy, 'b'); put(14, 5 + dy, 'b'); put(15, 6 + dy, 'b');
  put(13, 6 + dy, 'b'); put(14, 6 + dy, 'b');
  put(12, 7 + dy, 'c'); put(12, 8 + dy, 'c');

  for (let x = 4; x <= 11; x++) {
    put(x, 7 + dy, 'p');
    put(x, 8 + dy, 'p');
    put(x, 9 + dy, 'p');
    put(x, 10 + dy, 'p');
  }
  for (let x = 5; x <= 10; x++) {
    put(x, 11 + dy, 'p');
  }

  put(3, 8 + dy, 'o'); put(3, 9 + dy, 'o'); put(3, 10 + dy, 'o');
  put(4, 11 + dy, 'o'); put(11, 11 + dy, 'o');
  for (let x = 5; x <= 10; x++) put(x, 12 + dy, 'o');
  put(12, 9 + dy, 'o'); put(12, 10 + dy, 'o');

  const wingY = frame === 1 ? 7 : 8;
  for (let x = 5; x <= 8; x++) {
    put(x, wingY, 's');
    put(x, wingY + 1, 's');
  }
  put(9, 8 + dy, 'g'); put(10, 8 + dy, 'g');
  put(10, 9 + dy, 'g');

  if (frame === 0) {
    put(6, 13, 'b'); put(6, 14, 'b'); put(5, 14, 'w'); put(7, 14, 'b');
    put(9, 13, 'b'); put(9, 14, 'b'); put(8, 14, 'w'); put(10, 14, 'b');
  } else {
    put(6, 12, 'b'); put(6, 13, 'b'); put(5, 13, 'w');
    put(9, 13, 'b'); put(9, 14, 'b'); put(10, 14, 'b'); put(8, 13, 'w');
  }

  return g.map((r) => r.join(''));
}

const POTION_GRID = [
  '................',
  '......oooo......',
  '.....oWWWWo.....',
  '......oooo......',
  '.....ooWWoo.....',
  '....oRWWWWoo....',
  '...oRRRRRRRRo...',
  '..oRRwRRRRRRRo..',
  '..oRRwRRRRRRRo..',
  '..oRRRRRRRRRRo..',
  '..oRRRRddRRRRo..',
  '...oRRRdddRRo...',
  '....oRRRRRRo....',
  '.....oooooo.....',
  '................',
  '................',
];

const GEAR_GRID = [
  '................',
  '...........oo...',
  '..........oRRo..',
  '.........oRwRo..',
  '........oRwRo...',
  '.......oRwRo....',
  '......oRwRo.....',
  '...oo.oRRo......',
  '...oGooRo.......',
  '....oGGoo.......',
  '....oBGGoo......',
  '...oBBooGo......',
  '..oBBo..oo......',
  '..ooo...........',
  '................',
  '................',
];

const TORCH_GRID_0 = [
  '.......y........',
  '......yfy.......',
  '.....yfffy......',
  '......fff.......',
  '.....oWWWo......',
  '......ooo.......',
  '......oBo.......',
  '......oBo.......',
  '......oBo.......',
  '.......o........',
];

const TORCH_GRID_1 = [
  '......y.........',
  '.....yfy........',
  '......fffy......',
  '.....yfff.......',
  '.....oWWWo......',
  '......ooo.......',
  '......oBo.......',
  '......oBo.......',
  '......oBo.......',
  '.......o........',
];

export interface PixelAtlas {
  wallVis: HTMLCanvasElement[];
  wallDim: HTMLCanvasElement[];
  floorVis: HTMLCanvasElement[];
  floorDim: HTMLCanvasElement[];
  stairs: HTMLCanvasElement;
  shrine: [HTMLCanvasElement, HTMLCanvasElement];
  torch: [HTMLCanvasElement, HTMLCanvasElement];
  hero: [HTMLCanvasElement, HTMLCanvasElement];
  heroFlash: HTMLCanvasElement;
  enemies: Record<EnemyArchetype, [HTMLCanvasElement, HTMLCanvasElement]>;
  enemiesFlash: Record<EnemyArchetype, HTMLCanvasElement>;
  lootPotion: Record<LootRarity, HTMLCanvasElement>;
  lootGear: Record<LootRarity, HTMLCanvasElement>;
  getChickenSprite: (visuals: ChickenVisuals, frame: 0 | 1, flash?: boolean) => HTMLCanvasElement;
}

export function createPixelAtlas(): PixelAtlas {
  const wallVisPal: PaletteMap = {
    h: '#465063',
    m: '#323a48',
    M: '#2b323f',
    d: '#1d222b',
    b: '#11141a',
    c: '#0b0d11',
    s: '#232833',
    S: '#2d3442',
  };
  const wallDimPal: PaletteMap = {
    h: '#252b36',
    m: '#1c2029',
    M: '#171b22',
    d: '#11141a',
    b: '#0b0d11',
    c: '#08090c',
    s: '#14171e',
    S: '#191d26',
  };

  const floorVisPal: PaletteMap = {
    h: '#313845',
    m: '#272c37',
    M: '#232833',
    d: '#1b1f28',
    b: '#14171e',
    g: '#334d37',
  };
  const floorDimPal: PaletteMap = {
    h: '#1b1f27',
    m: '#161920',
    M: '#13161c',
    d: '#0f1217',
    b: '#0b0d11',
    g: '#1b291e',
  };

  const stairsPal: PaletteMap = {
    g: '#e59a38',
    G: '#a8844c',
    d: '#634b28',
    b: '#0d0f14',
  };

  const shrinePal: PaletteMap = {
    g: '#e59a38',
    G: '#fde047',
    c: '#38bdf8',
    s: '#3b4252',
    S: '#566075',
    d: '#272c37',
    b: '#12151c',
  };

  const torchPal: PaletteMap = {
    y: '#fef08a',
    f: '#f97316',
    W: '#94a3b8',
    B: '#78350f',
    o: '#0b0d11',
  };

  const heroPal: PaletteMap = {
    o: '#0b0d11',
    S: '#cbd5e1',
    h: '#f8fafc',
    v: '#38bdf8',
    B: '#1d4ed8',
    g: '#e59a38',
    b: '#92400e',
    d: '#334155',
    w: '#e2e8f0',
    W: '#ffffff',
  };

  const whiteFlashPal: PaletteMap = {
    o: '#ffffff', S: '#ffffff', h: '#ffffff', v: '#ffffff', B: '#ffffff',
    g: '#ffffff', b: '#ffffff', d: '#ffffff', w: '#ffffff', W: '#ffffff',
    G: '#ffffff', y: '#ffffff', R: '#ffffff', r: '#ffffff', f: '#ffffff',
    M: '#ffffff', c: '#ffffff', Y: '#ffffff', p: '#ffffff', s: '#ffffff', i: '#ffffff',
  };

  const enemyPals: Record<EnemyArchetype, PaletteMap> = {
    mire_stalker: {
      o: '#0b0d11', G: '#4d7c4f', g: '#365a38', d: '#233c25', y: '#fde047', w: '#e2e8f0',
    },
    cinder_cultist: {
      o: '#0b0d11', R: '#991b1b', r: '#dc2626', g: '#f59e0b', y: '#fef08a', f: '#f97316', b: '#78350f',
    },
    basalt_golem: {
      o: '#0b0d11', S: '#71717a', h: '#a1a1aa', M: '#52525b', f: '#f97316', y: '#fef08a',
    },
    voltaic_wisp: {
      o: '#1e1b4b', Y: '#facc15', y: '#fef08a', w: '#ffffff', c: '#38bdf8',
    },
    obsidian_warden: {
      o: '#050507', B: '#1e1b26', g: '#f59e0b', G: '#fde68a', r: '#ef4444', y: '#fef08a', f: '#f97316', w: '#e2e8f0', W: '#ffffff',
    },
  };

  const enemyGrids: Record<EnemyArchetype, [string[], string[]]> = {
    mire_stalker: [MIRE_STALKER_0, MIRE_STALKER_1],
    cinder_cultist: [CINDER_CULTIST_0, CINDER_CULTIST_1],
    basalt_golem: [BASALT_GOLEM_0, BASALT_GOLEM_1],
    voltaic_wisp: [VOLTAIC_WISP_0, VOLTAIC_WISP_1],
    obsidian_warden: [OBSIDIAN_WARDEN_0, OBSIDIAN_WARDEN_1],
  };

  const enemies = {} as Record<EnemyArchetype, [HTMLCanvasElement, HTMLCanvasElement]>;
  const enemiesFlash = {} as Record<EnemyArchetype, HTMLCanvasElement>;
  for (const arch of Object.keys(enemyGrids) as EnemyArchetype[]) {
    const [g0, g1] = enemyGrids[arch];
    enemies[arch] = [makePixelCanvas(g0, enemyPals[arch]), makePixelCanvas(g1, enemyPals[arch])];
    enemiesFlash[arch] = makePixelCanvas(g0, whiteFlashPal);
  }

  const rarityHex: Record<LootRarity, { main: string; dark: string }> = {
    common: { main: '#cbd5e1', dark: '#64748b' },
    uncommon: { main: '#4ade80', dark: '#15803d' },
    rare: { main: '#38bdf8', dark: '#0369a1' },
    epic: { main: '#c084fc', dark: '#7e22ce' },
    mythic: { main: '#f59e0b', dark: '#b45309' },
  };

  const lootPotion = {} as Record<LootRarity, HTMLCanvasElement>;
  const lootGear = {} as Record<LootRarity, HTMLCanvasElement>;
  for (const r of Object.keys(rarityHex) as LootRarity[]) {
    lootPotion[r] = makePixelCanvas(POTION_GRID, {
      o: '#0b0d11',
      W: '#e2e8f0',
      w: '#ffffff',
      R: rarityHex[r].main,
      d: rarityHex[r].dark,
    });
    lootGear[r] = makePixelCanvas(GEAR_GRID, {
      o: '#0b0d11',
      R: rarityHex[r].main,
      w: '#ffffff',
      G: '#f59e0b',
      B: '#78350f',
    });
  }

  const chickenCache = new Map<string, HTMLCanvasElement>();
  const getChickenSprite = (visuals: ChickenVisuals, frame: 0 | 1, flash = false): HTMLCanvasElement => {
    const key = `${visuals.primaryColor}|${visuals.secondaryColor}|${visuals.combColor}|${visuals.crestStyle}|${visuals.tailPlume}|${frame}|${flash ? 1 : 0}`;
    const existing = chickenCache.get(key);
    if (existing) return existing;

    const grid = buildChickenPixelGrid(visuals.crestStyle, visuals.tailPlume, frame);
    const pal: PaletteMap = flash
      ? whiteFlashPal
      : {
          o: '#0b0d11',
          p: visuals.primaryColor,
          s: visuals.secondaryColor,
          c: visuals.combColor,
          b: '#f59e0b',
          g: '#fde047',
          i: '#7dd3fc',
          w: '#ffffff',
        };
    const sprite = makePixelCanvas(grid, pal);
    chickenCache.set(key, sprite);
    return sprite;
  };

  return {
    wallVis: [makePixelCanvas(WALL_BASE_GRID, wallVisPal), makePixelCanvas(WALL_CRACKED_GRID, wallVisPal)],
    wallDim: [makePixelCanvas(WALL_BASE_GRID, wallDimPal), makePixelCanvas(WALL_CRACKED_GRID, wallDimPal)],
    floorVis: FLOOR_VARIANTS.map((g) => makePixelCanvas(g, floorVisPal)),
    floorDim: FLOOR_VARIANTS.map((g) => makePixelCanvas(g, floorDimPal)),
    stairs: makePixelCanvas(STAIRS_GRID, stairsPal),
    shrine: [makePixelCanvas(SHRINE_FRAME_0, shrinePal), makePixelCanvas(SHRINE_FRAME_1, shrinePal)],
    torch: [makePixelCanvas(TORCH_GRID_0, torchPal), makePixelCanvas(TORCH_GRID_1, torchPal)],
    hero: [makePixelCanvas(HERO_FRAME_0, heroPal), makePixelCanvas(HERO_FRAME_1, heroPal)],
    heroFlash: makePixelCanvas(HERO_FRAME_0, whiteFlashPal),
    enemies,
    enemiesFlash,
    lootPotion,
    lootGear,
    getChickenSprite,
  };
}

export function drawPixelSurface(
  ctx: CanvasRenderingContext2D,
  surface: SurfaceType,
  px: number,
  py: number,
  tileSize: number,
  frame: number,
  hash: number
): void {
  if (surface === 'none') return;
  const p = tileSize / 16;
  const rect = (gx: number, gy: number, gw: number, gh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(px + gx * p), Math.round(py + gy * p), Math.ceil(gw * p), Math.ceil(gh * p));
  };

  const f2 = (frame + Math.floor(hash * 4)) % 2;
  const f4 = (frame + Math.floor(hash * 8)) % 4;

  if (surface === 'water') {
    rect(1, 1, 14, 14, 'rgba(24, 78, 122, 0.78)');
    rect(2, 2, 12, 12, 'rgba(30, 102, 158, 0.72)');
    const sx = f4 < 2 ? 3 : 5;
    rect(sx, 4, 4, 1, '#7dd3fc');
    rect(11 - sx, 9, 4, 1, '#7dd3fc');
    rect(4 + f2 * 2, 12, 3, 1, '#bae6fd');
  } else if (surface === 'electrified_water') {
    rect(1, 1, 14, 14, 'rgba(22, 92, 148, 0.88)');
    const off = f2 * 2;
    rect(2 + off, 3, 2, 1, '#fef08a');
    rect(4 + off, 4, 2, 2, '#facc15');
    rect(6 + off, 6, 3, 1, '#ffffff');
    rect(8 - off, 7, 2, 2, '#facc15');
    rect(10 - off, 9, 2, 2, '#38bdf8');
    rect(11 - off, 11, 2, 1, '#fef08a');
  } else if (surface === 'oil') {
    rect(2, 1, 12, 14, 'rgba(14, 11, 16, 0.9)');
    rect(1, 2, 14, 12, 'rgba(14, 11, 16, 0.9)');
    rect(3, 3, 3, 1, 'rgba(180, 118, 42, 0.65)');
    rect(4, 4, 2, 1, 'rgba(168, 85, 247, 0.45)');
    rect(9 + f2, 10, 3, 1, 'rgba(217, 119, 6, 0.5)');
  } else if (surface === 'fire') {
    rect(1, 1, 14, 14, 'rgba(220, 38, 38, 0.34)');
    const h1 = f2 === 0 ? 9 : 7;
    const h2 = f2 === 0 ? 11 : 10;
    const h3 = f2 === 0 ? 7 : 9;
    rect(3, 14 - h1, 3, h1, '#ea580c');
    rect(4, 14 - h1 + 2, 1, h1 - 3, '#fde047');
    rect(7, 14 - h2, 4, h2, '#f97316');
    rect(8, 14 - h2 + 2, 2, h2 - 3, '#fef08a');
    rect(11, 14 - h3, 3, h3, '#dc2626');
    rect(12, 14 - h3 + 2, 1, h3 - 3, '#facc15');
    rect(5 + f4 * 2, 2 - f2, 1, 1, '#fef08a');
  } else if (surface === 'ice') {
    rect(1, 1, 14, 14, 'rgba(125, 211, 252, 0.45)');
    rect(2, 2, 12, 1, 'rgba(224, 242, 254, 0.8)');
    rect(3, 12, 1, 1, '#e0f2fe');
    rect(4, 11, 1, 1, '#e0f2fe');
    rect(5, 10, 1, 1, '#e0f2fe');
    rect(6, 9, 1, 1, '#ffffff');
    rect(9, 6, 1, 1, '#e0f2fe');
    rect(10, 5, 1, 1, '#e0f2fe');
    if (f4 === 0) rect(11, 4, 2, 2, '#ffffff');
  } else if (surface === 'toxic_gas') {
    const oy = f2;
    rect(2, 4 + oy, 5, 4, 'rgba(74, 222, 128, 0.36)');
    rect(8, 7 - oy, 6, 5, 'rgba(74, 222, 128, 0.34)');
    rect(5, 6, 5, 4, 'rgba(163, 230, 53, 0.38)');
    rect(4 + f4, 5 - oy, 2, 2, '#a3e635');
    rect(11 - f2, 9 + oy, 1, 1, '#bef264');
  } else if (surface === 'steam') {
    const ox = f2;
    rect(2 + ox, 3, 6, 5, 'rgba(226, 232, 240, 0.42)');
    rect(7 - ox, 6, 7, 6, 'rgba(203, 213, 225, 0.42)');
    rect(4, 8 - ox, 6, 4, 'rgba(241, 245, 249, 0.45)');
  } else if (surface === 'bramble') {
    for (let i = 2; i < 14; i += 2) {
      rect(i, 14 - i, 2, 1, '#6b5336');
      rect(i, i, 2, 1, '#523e27');
    }
    rect(4, 5, 2, 2, '#84cc16');
    rect(10, 9, 2, 2, '#84cc16');
    rect(7, 3, 1, 1, '#a3e635');
  }
}

export function getChickenPixelRects(visuals: ChickenVisuals): Array<{ x: number; y: number; color: string }> {
  const grid = buildChickenPixelGrid(visuals.crestStyle, visuals.tailPlume, 0);
  const pal: PaletteMap = {
    o: '#0b0d11',
    p: visuals.primaryColor,
    s: visuals.secondaryColor,
    c: visuals.combColor,
    b: '#f59e0b',
    g: '#fde047',
    i: '#7dd3fc',
    w: '#ffffff',
  };
  const rects: Array<{ x: number; y: number; color: string }> = [];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const ch = grid[y][x];
      if (ch === '.' || !pal[ch]) continue;
      rects.push({ x, y, color: pal[ch] });
    }
  }
  return rects;
}
