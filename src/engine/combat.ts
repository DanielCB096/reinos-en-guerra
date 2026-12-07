import { Rng } from './rng';
import {
  UNIT_TYPES,
  type Castle,
  type CombatResult,
  type CombatRound,
  type FactionId,
  type GameState,
  type Tile,
  type UnitStack,
  type UnitType,
  totalUnits,
  getCount,
} from './types';

interface Side {
  units: UnitStack[];
  atkMult: number;
  defMult: number;
}

function cloneUnits(units: UnitStack[]): UnitStack[] {
  return units.filter((u) => u.count > 0).map((u) => ({ ...u }));
}

function removeCasualties(
  units: UnitStack[],
  damage: number,
  rng: Rng,
): { units: UnitStack[]; lost: UnitStack[] } {
  const result = cloneUnits(units);
  const lostMap = new Map<UnitType, number>();
  let remaining = Math.max(0, damage);

  // Las unidades más baratas y numerosas caen primero; la artillería, al final.
  const order: UnitType[] = ['infantry', 'archers', 'cavalry', 'siege'];
  while (remaining >= 10) {
    const type = order.find((t) => (result.find((u) => u.type === t)?.count ?? 0) > 0);
    if (!type) break;
    const stack = result.find((u) => u.type === type)!;
    stack.count -= 1;
    lostMap.set(type, (lostMap.get(type) ?? 0) + 1);
    remaining -= 10;
  }
  if (remaining > 0 && rng.chance(remaining / 10)) {
    const type = order.find((t) => (result.find((u) => u.type === t)?.count ?? 0) > 0);
    if (type) {
      const stack = result.find((u) => u.type === type)!;
      stack.count -= 1;
      lostMap.set(type, (lostMap.get(type) ?? 0) + 1);
    }
  }

  const lost: UnitStack[] = [...lostMap.entries()].map(([type, count]) => ({ type, count }));
  return { units: result.filter((u) => u.count > 0), lost };
}

function power(units: UnitStack[], mode: 'atk' | 'def'): number {
  return units.reduce((sum, u) => sum + u.count * (mode === 'atk' ? STATS[u.type].atk : STATS[u.type].def), 0);
}

const STATS = {
  infantry: { atk: 5, def: 6 },
  archers: { atk: 7, def: 4 },
  cavalry: { atk: 9, def: 5 },
  siege: { atk: 4, def: 3 },
} as const;

export function terrainDefense(tile: Tile, castle: Castle | null): number {
  let mult = 1;
  if (tile.terrain === 'forest') mult *= 1.1;
  if (tile.terrain === 'hills') mult *= 1.2;
  if (castle && castle.walls > 0) mult *= 1 + castle.walls * 0.15;
  return mult;
}

/**
 * Resuelve un combate por rondas y devuelve el resultado sin aplicar la
 * ocupación del territorio (eso lo decide game.ts).
 */
export function simulateCombat(
  state: GameState,
  attacker: UnitStack[],
  defender: UnitStack[],
  attackerFaction: FactionId,
  defenderFaction: FactionId | 'neutral',
  tileIndex: number,
  castle: Castle | null,
  defenderName?: string,
): CombatResult {
  const rng = new Rng(state.rng);
  const tile = state.tiles[tileIndex];
  const rounds: CombatRound[] = [];

  const atkCav = getCount(attacker, 'cavalry');
  const atkSiege = getCount(attacker, 'siege');
  const attackingCastle = !!castle && castle.faction !== attackerFaction;

  const attackerSide: Side = {
    units: cloneUnits(attacker),
    atkMult: (tile.terrain === 'plains' ? 1 + atkCav * 0.02 : 1) * (attackingCastle ? 1 + atkSiege * 0.12 : 1),
    defMult: 1,
  };
  const defenderSide: Side = {
    units: cloneUnits(defender),
    atkMult: 1,
    defMult: terrainDefense(tile, castle),
  };

  const beforeAttacker = totalUnits(attacker);
  const beforeDefender = totalUnits(defender);

  for (let n = 1; n <= 8; n++) {
    if (!totalUnits(attackerSide.units) || !totalUnits(defenderSide.units)) break;

    const atkArchers = getCount(attackerSide.units, 'archers');
    const defArchers = getCount(defenderSide.units, 'archers');
    const atkPower = power(attackerSide.units, 'atk') * attackerSide.atkMult;
    const defPower = power(defenderSide.units, 'def') * defenderSide.defMult;

    const atkDamage =
      (atkPower * 0.38 + atkArchers * 3) * (0.86 + rng.next() * 0.28);
    const defDamage =
      (defPower * 0.38 + defArchers * 3) * (0.86 + rng.next() * 0.28);

    const atkHit = removeCasualties(attackerSide.units, defDamage, rng);
    const defHit = removeCasualties(defenderSide.units, atkDamage, rng);
    attackerSide.units = atkHit.units;
    defenderSide.units = defHit.units;

    rounds.push({
      n,
      attackerLosses: atkHit.lost,
      defenderLosses: defHit.lost,
    });
  }

  state.rng = rng.state;

  const attackerAlive = totalUnits(attackerSide.units);
  const defenderAlive = totalUnits(defenderSide.units);
  const winner: 'attacker' | 'defender' = attackerAlive > 0 && defenderAlive === 0 ? 'attacker' : 'defender';

  return {
    attackerFaction,
    defenderFaction,
    attackerName: state.factions[attackerFaction]?.name ?? 'Atacante',
    defenderName:
      defenderName ?? (defenderFaction === 'neutral' ? 'Guarnición' : state.factions[defenderFaction]?.name ?? 'Defensor'),
    tile: tileIndex,
    rounds,
    winner,
    attackerBefore: beforeAttacker,
    defenderBefore: beforeDefender,
    attackerAfter: attackerAlive,
    defenderAfter: defenderAlive,
    attackerUnits: cloneUnits(attackerSide.units),
    defenderUnits: cloneUnits(defenderSide.units),
    castleCaptured: winner === 'attacker' && castle ? castle.id : null,
    neutral: defenderFaction === 'neutral',
  };
}

export interface CombatEstimate {
  /** Probabilidad estimada de que el atacante gane (0–1). */
  winChance: number;
  attackerSurvivors: number;
  defenderSurvivors: number;
  rounds: number;
  rating: 'clear' | 'favorable' | 'even' | 'risky' | 'desperate';
  modifiers: string[];
}

/**
 * Estima el resultado de un combate sin tocar el estado real: clona el RNG en
 * estados desechables y simula varias veces con la misma composición.
 * La UI lo usa para dar probabilidad y modificadores antes de atacar.
 */
export function estimateCombat(
  state: GameState,
  attacker: UnitStack[],
  defender: UnitStack[],
  attackerFaction: FactionId,
  defenderFaction: FactionId | 'neutral',
  tileIndex: number,
  castle: Castle | null,
  samples = 64,
): CombatEstimate {
  const tile = state.tiles[tileIndex];
  const seedRng = new Rng(state.rng);
  let wins = 0;
  let attackerSurvivors = 0;
  let defenderSurvivors = 0;
  let rounds = 0;

  for (let i = 0; i < samples; i++) {
    // El clon comparte casillas y facciones (solo lectura) pero tiene su RNG.
    const ghost = { ...state, rng: seedRng.int(0xffffffff) } as GameState;
    const result = simulateCombat(
      ghost,
      attacker,
      defender,
      attackerFaction,
      defenderFaction,
      tileIndex,
      castle,
    );
    if (result.winner === 'attacker') wins++;
    attackerSurvivors += result.attackerAfter;
    defenderSurvivors += result.defenderAfter;
    rounds += result.rounds.length;
  }

  const winChance = wins / samples;
  const rating: CombatEstimate['rating'] =
    winChance >= 0.78
      ? 'clear'
      : winChance >= 0.58
        ? 'favorable'
        : winChance >= 0.4
          ? 'even'
          : winChance >= 0.2
            ? 'risky'
            : 'desperate';

  const modifiers: string[] = [];
  if (tile.terrain === 'forest') modifiers.push('Bosque: defensa +10 %');
  if (tile.terrain === 'hills') modifiers.push('Colinas: defensa +20 %');
  if (castle && castle.walls > 0) modifiers.push(`Murallas ${castle.walls}: defensa +${castle.walls * 15} %`);
  const cavalry = getCount(attacker, 'cavalry');
  if (tile.terrain === 'plains' && cavalry > 0) modifiers.push(`Caballería ${cavalry}: ataque +${cavalry * 2} %`);
  const siege = getCount(attacker, 'siege');
  if (castle && castle.faction !== attackerFaction && siege > 0) {
    modifiers.push(`Arietes ${siege}: ataque +${siege * 12} %`);
  }
  const fieldArmy = state.armies.some((a) => a.tile === tileIndex && a.faction !== attackerFaction);
  if (castle && !fieldArmy) modifiers.push('Solo guarnición: sin ejército de campo');

  return {
    winChance,
    attackerSurvivors: Math.round(attackerSurvivors / samples),
    defenderSurvivors: Math.round(defenderSurvivors / samples),
    rounds: Math.round(rounds / samples),
    rating,
    modifiers,
  };
}

export function describeLosses(losses: UnitStack[]): string {
  if (!losses.length) return 'sin bajas';
  return losses
    .map((l) => `${l.count} ${l.count === 1 ? UNIT_NAME_SINGULAR[l.type] : UNIT_NAME_PLURAL[l.type]}`)
    .join(', ');
}

export const UNIT_NAME_SINGULAR: Record<UnitType, string> = {
  infantry: 'lancero',
  archers: 'arquero',
  cavalry: 'jinete',
  siege: 'ariete',
};

export const UNIT_NAME_PLURAL: Record<UnitType, string> = {
  infantry: 'lanceros',
  archers: 'arqueros',
  cavalry: 'jinetes',
  siege: 'arietes',
};

export function armyStrengthLabel(units: UnitStack[]): string {
  const parts: string[] = [];
  for (const t of UNIT_TYPES) {
    const c = getCount(units, t);
    if (c) parts.push(`${c}×${UNIT_NAME_SINGULAR[t]}`);
  }
  return parts.join(' · ') || 'sin tropas';
}
