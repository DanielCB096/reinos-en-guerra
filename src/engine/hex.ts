import { MAP_COLS, MAP_ROWS, type Tile, type Terrain } from './types';

export interface Axial {
  q: number;
  r: number;
}

export const HEX_SIZE = 46;
export const HEX_WIDTH = Math.sqrt(3) * HEX_SIZE;
export const HEX_HEIGHT = 2 * HEX_SIZE;

export function indexOf(q: number, r: number): number {
  return r * MAP_COLS + q;
}

export function inBounds(q: number, r: number): boolean {
  return q >= 0 && q < MAP_COLS && r >= 0 && r < MAP_ROWS;
}

export function tileAt(tiles: Tile[], q: number, r: number): Tile | null {
  if (!inBounds(q, r)) return null;
  return tiles[indexOf(q, r)] ?? null;
}

/** Coordenadas con filas impares desplazadas (odd-r offset). */
export function neighborCoords(q: number, r: number): Axial[] {
  const odd = r & 1;
  const deltas = odd
    ? [
        [1, 0],
        [1, -1],
        [0, -1],
        [-1, 0],
        [0, 1],
        [1, 1],
      ]
    : [
        [1, 0],
        [0, -1],
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, 1],
      ];
  return deltas.filter(([dq, dr]) => inBounds(q + dq, r + dr)).map(([dq, dr]) => ({ q: q + dq, r: r + dr }));
}

export function neighbors(tiles: Tile[], index: number): number[] {
  const t = tiles[index];
  if (!t) return [];
  return neighborCoords(t.q, t.r).map((c) => indexOf(c.q, c.r));
}

export function distance(tiles: Tile[], a: number, b: number): number {
  const ta = tiles[a];
  const tb = tiles[b];
  if (!ta || !tb) return Infinity;
  return hexDistance(ta, tb);
}

export function hexDistance(a: Axial, b: Axial): number {
  // Convertir offset odd-r a axial cúbico.
  const aq = a.q - (a.r - (a.r & 1)) / 2;
  const bq = b.q - (b.r - (b.r & 1)) / 2;
  const dq = aq - bq;
  const dr = a.r - b.r;
  const ds = -dq - dr;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

export function hexCenter(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_WIDTH * (q + 0.5 * (r & 1)),
    y: HEX_SIZE * 1.5 * r,
  };
}

export function hexPoints(q: number, r: number, size = HEX_SIZE): string {
  const c = hexCenter(q, r);
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(c.x + size * Math.cos(angle)).toFixed(2)},${(c.y + size * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export const TERRAIN_LABEL: Record<Terrain, string> = {
  plains: 'Llanura',
  forest: 'Bosque',
  hills: 'Colinas',
  mountain: 'Montaña',
  water: 'Río',
};

export const TERRAIN_COST: Record<Terrain, number> = {
  plains: 1,
  forest: 2,
  hills: 2,
  mountain: Infinity,
  water: Infinity,
};

export function isPassable(terrain: Terrain): boolean {
  return terrain !== 'mountain' && terrain !== 'water';
}

export interface ReachResult {
  /** Coste mínimo de movimiento desde el origen. */
  cost: Map<number, number>;
  /** Tiles alcanzables y libres (o con ejército aliado fusionable). */
  reachable: number[];
  /** Tiles con enemigo adyacentes que se pueden atacar con el MP restante. */
  attackable: number[];
}

/**
 * Dijkstra de movimiento. Los enemigos bloquean el paso y se exponen aparte
 * como objetivos atacables.
 */
export function computeReachable(
  tiles: Tile[],
  start: number,
  mp: number,
  isBlocked: (index: number) => boolean,
  isAttackTarget: (index: number) => boolean,
): ReachResult {
  const cost = new Map<number, number>([[start, 0]]);
  const open: number[] = [start];
  const attackable = new Set<number>();

  while (open.length) {
    open.sort((a, b) => (cost.get(a) ?? Infinity) - (cost.get(b) ?? Infinity));
    const current = open.shift()!;
    const currentCost = cost.get(current)!;
    if (currentCost >= mp) continue;

    for (const n of neighbors(tiles, current)) {
      const t = tiles[n];
      if (!t) continue;
      const step = TERRAIN_COST[t.terrain];
      if (!Number.isFinite(step)) continue;
      const nextCost = currentCost + step;
      if (nextCost > mp) continue;

      if (isAttackTarget(n)) {
        attackable.add(n);
        continue;
      }
      if (isBlocked(n)) continue;
      const known = cost.get(n);
      if (known === undefined || nextCost < known) {
        cost.set(n, nextCost);
        open.push(n);
      }
    }
  }

  const reachable = [...cost.keys()]
    .filter((i) => i !== start && !isBlocked(i) && !isAttackTarget(i))
    .sort((a, b) => (cost.get(a) ?? 0) - (cost.get(b) ?? 0));
  return { cost, reachable, attackable: [...attackable] };
}

/** Ruta más corta ignorando coste de terreno (para la IA y para trazar rutas). */
export function findPath(
  tiles: Tile[],
  from: number,
  to: number,
  isBlocked: (index: number) => boolean,
): number[] | null {
  if (from === to) return [from];
  const prev = new Map<number, number>();
  const seen = new Set<number>([from]);
  const queue: number[] = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of neighbors(tiles, cur)) {
      if (seen.has(n)) continue;
      if (isBlocked(n) && n !== to) continue;
      seen.add(n);
      prev.set(n, cur);
      if (n === to) {
        const path = [to];
        let p = to;
        while (p !== from) {
          p = prev.get(p)!;
          path.unshift(p);
        }
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}
