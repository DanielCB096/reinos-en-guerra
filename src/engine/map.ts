import { growTerrainClusters } from './terrain';
import { findPath, indexOf, neighborCoords, neighbors } from './hex';
import { Rng } from './rng';
import {
  MAP_COLS,
  MAP_ROWS,
  type Castle,
  type Faction,
  type FactionId,
  type NewGameOptions,
  type Terrain,
  type Tile,
} from './types';

interface CastleSeed {
  id: string;
  name: string;
  q: number;
  r: number;
  faction: FactionId | null;
  capital: boolean;
  walls: number;
}

export const CASTLE_SEEDS: CastleSeed[] = [
  { id: 'aldoria', name: 'Aldoria', q: 1, r: 7, faction: 'player', capital: true, walls: 0 },
  { id: 'red-bastion', name: 'Bastión Rojo', q: 11, r: 1, faction: 'iron', capital: true, walls: 0 },
  { id: 'raven-port', name: 'Puerto Cuervo', q: 1, r: 1, faction: 'raven', capital: true, walls: 0 },
  { id: 'white-tower', name: 'Torre Blanca', q: 11, r: 7, faction: 'north', capital: true, walls: 0 },
  { id: 'iron-crown', name: 'Corona de Hierro', q: 6, r: 4, faction: null, capital: false, walls: 2 },
  { id: 'grey-ford', name: 'Vado Gris', q: 6, r: 1, faction: null, capital: false, walls: 1 },
  { id: 'old-bridge', name: 'Puente Viejo', q: 6, r: 7, faction: null, capital: false, walls: 1 },
];

export const CASTLE_NAMES = CASTLE_SEEDS.map((c) => c.name);

/** Terreno determinista con clusters, castillos forzados y conectividad garantizada. */
export function generateTerrain(seed: number): { tiles: Tile[]; castles: Castle[] } {
  const rng = new Rng(seed);
  let tiles: Tile[] = [];

  for (let r = 0; r < MAP_ROWS; r++) {
    for (let q = 0; q < MAP_COLS; q++) {
      tiles.push({ i: indexOf(q, r), q, r, terrain: 'plains', castle: null });
    }
  }

  const reserved = new Set(CASTLE_SEEDS.map((c) => indexOf(c.q, c.r)));

  const tryPlace = (terrain: Terrain, attempts: number, minSize: number, maxSize: number) => {
    for (let n = 0; n < attempts; n++) {
      let idx = rng.int(tiles.length);
      let guard = 0;
      while (reserved.has(idx) && guard++ < 50) idx = rng.int(tiles.length);
      if (reserved.has(idx)) continue;
      tiles = growTerrainClusters(tiles, [idx], terrain, rng, minSize, maxSize, reserved);
    }
  };

  tryPlace('mountain', 5, 2, 4);
  tryPlace('water', 3, 2, 4);
  tryPlace('forest', 7, 3, 6);
  tryPlace('hills', 5, 2, 4);
  tryPlace('forest', 3, 2, 3);

  // Los castillos y su anillo inmediato son siempre transitables y llanos.
  for (const c of CASTLE_SEEDS) {
    const idx = indexOf(c.q, c.r);
    tiles[idx].terrain = 'plains';
    for (const n of neighbors(tiles, idx)) {
      if (tiles[n].terrain === 'mountain' || tiles[n].terrain === 'water') tiles[n].terrain = 'hills';
    }
  }

  // Garantizar que todos los castillos están conectados con la capital del jugador.
  const start = indexOf(CASTLE_SEEDS[0].q, CASTLE_SEEDS[0].r);
  for (const c of CASTLE_SEEDS) {
    const target = indexOf(c.q, c.r);
    if (isReachable(tiles, start, target)) continue;
    const path = findPath(tiles, start, target, () => false);
    if (path) {
      for (const idx of path) {
        if (tiles[idx].terrain === 'mountain' || tiles[idx].terrain === 'water') {
          tiles[idx].terrain = rng.chance(0.5) ? 'hills' : 'plains';
        }
      }
    }
  }

  // Un segundo pase: a veces el pasillo tallado abre una componente nueva.
  for (const c of CASTLE_SEEDS) {
    const target = indexOf(c.q, c.r);
    if (isReachable(tiles, start, target)) continue;
    const path = findPath(tiles, start, target, () => false);
    if (path) for (const idx of path) if (tiles[idx].terrain === 'mountain' || tiles[idx].terrain === 'water') tiles[idx].terrain = 'plains';
  }

  const castles: Castle[] = CASTLE_SEEDS.map((seed) => {
    const tileIndex = indexOf(seed.q, seed.r);
    return {
      id: seed.id,
      name: seed.name,
      tile: tileIndex,
      faction: seed.faction,
      walls: seed.walls,
      market: 0,
      granary: 0,
      capital: seed.capital,
      guards:
        seed.faction === null
          ? seed.id === 'iron-crown'
            ? [
                { type: 'infantry', count: 2 },
                { type: 'archers', count: 2 },
              ]
            : [
                { type: 'infantry', count: 1 },
                { type: 'archers', count: 1 },
              ]
          : [{ type: 'infantry', count: 1 }],
      recruitedThisTurn: false,
      builtThisTurn: false,
    };
  });

  for (const c of castles) tiles[c.tile].castle = c.id;

  return { tiles, castles };
}

function isReachable(tiles: Tile[], from: number, to: number): boolean {
  if (from === to) return true;
  const seen = new Set<number>([from]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of neighbors(tiles, cur)) {
      if (seen.has(n)) continue;
      const terrain = tiles[n].terrain;
      if (terrain === 'mountain' || terrain === 'water') continue;
      if (n === to) return true;
      seen.add(n);
      queue.push(n);
    }
  }
  return false;
}

export function createFactions(options: NewGameOptions): Record<FactionId, Faction> {
  const playerName = (options.playerName ?? '').trim() || 'Reino de Aldoria';
  return {
    player: {
      id: 'player',
      name: playerName.slice(0, 28),
      color: '#3f7a4f',
      dark: '#1f3d29',
      light: '#a8d9b2',
      gold: 70,
      food: 40,
      wood: 20,
      isAI: false,
      personality: null,
      motto: 'La corona pesa, pero guía.',
      alive: true,
    },
    iron: {
      id: 'iron',
      name: 'Orden de Hierro',
      color: '#a83a3a',
      dark: '#5a1d1d',
      light: '#e5a3a3',
      gold: 65,
      food: 40,
      wood: 20,
      isAI: true,
      personality: 'aggressive',
      motto: 'El acero no negocia.',
      alive: true,
    },
    raven: {
      id: 'raven',
      name: 'Liga del Cuervo',
      color: '#b4862b',
      dark: '#664a12',
      light: '#eed28a',
      gold: 80,
      food: 45,
      wood: 15,
      isAI: true,
      personality: 'merchant',
      motto: 'Todo tiene un precio.',
      alive: true,
    },
    north: {
      id: 'north',
      name: 'Bastión del Norte',
      color: '#41659a',
      dark: '#22374f',
      light: '#a9c4e6',
      gold: 60,
      food: 45,
      wood: 25,
      isAI: true,
      personality: 'defensive',
      motto: 'La muralla no duerme.',
      alive: true,
    },
  };
}

export function domainTiles(tiles: Tile[], castleTile: number): number[] {
  return [castleTile, ...neighbors(tiles, castleTile)];
}

/** Bonus de recursos del dominio de un castillo según su terreno. */
export function castleYield(tiles: Tile[], castle: Castle): { gold: number; food: number; wood: number } {
  let gold = 4;
  let food = 3;
  let wood = 1;
  for (const idx of domainTiles(tiles, castle.tile)) {
    const t = tiles[idx];
    if (t.terrain === 'forest') wood += 1;
    else if (t.terrain === 'hills') gold += 1;
    else if (t.terrain === 'plains') food += 1;
    else if (t.terrain === 'water') food += 1;
  }
  if (castle.capital) gold += 1;
  if (castle.id === 'iron-crown') {
    gold += 2;
    food += 1;
  }
  gold += castle.market * 2;
  food += castle.granary * 2;
  return { gold, food, wood };
}

export function capitalTile(stateFaction: FactionId): number {
  const seed = CASTLE_SEEDS.find((c) => c.faction === stateFaction);
  if (!seed) return 0;
  return indexOf(seed.q, seed.r);
}

export function adjacentCastleCoords(q: number, r: number): { q: number; r: number }[] {
  return neighborCoords(q, r);
}
