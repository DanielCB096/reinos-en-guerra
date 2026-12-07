import { neighbors } from './hex';
import type { Rng } from './rng';
import type { Terrain, Tile } from './types';

/** Hace crecer un cluster orgánico de terreno desde varias semillas. */
export function growTerrainClusters(
  tiles: Tile[],
  seeds: number[],
  terrain: Terrain,
  rng: Rng,
  minSize: number,
  maxSize: number,
  reserved: Set<number>,
): Tile[] {
  const target = seeds.length === 0 ? 0 : minSize + rng.int(maxSize - minSize + 1);
  const frontier: number[] = [];
  let placed = 0;

  for (const seed of seeds) {
    if (reserved.has(seed)) continue;
    if (tiles[seed].terrain !== 'plains') continue;
    tiles[seed].terrain = terrain;
    placed++;
    frontier.push(seed);
  }

  let guard = 0;
  while (placed < target && frontier.length && guard++ < 200) {
    const from = rng.pick(frontier);
    const options = neighbors(tiles, from).filter(
      (n) => !reserved.has(n) && tiles[n].terrain === 'plains',
    );
    if (!options.length) {
      frontier.splice(frontier.indexOf(from), 1);
      continue;
    }
    const next = rng.pick(options);
    tiles[next].terrain = terrain;
    placed++;
    frontier.push(next);
  }

  return tiles;
}
