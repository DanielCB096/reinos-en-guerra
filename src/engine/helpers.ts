import { distance } from './hex';
import { castleYield } from './map';
import {
  AI_IDS,
  MAX_ARMY_UNITS,
  UNIT_TYPES,
  type Army,
  type Castle,
  type Faction,
  type FactionId,
  type GameState,
  type LogKind,
  type UnitStack,
  type UnitType,
  totalUnits,
} from './types';

export function log(state: GameState, kind: LogKind, faction: FactionId | null, text: string): void {
  state.log.push({ turn: state.turn, kind, faction, text });
  if (state.log.length > 180) state.log.splice(0, state.log.length - 180);
}

export function armyAt(state: GameState, tile: number): Army | undefined {
  return state.armies.find((a) => a.tile === tile);
}

export function castleAt(state: GameState, tile: number): Castle | undefined {
  return state.castles.find((c) => c.tile === tile);
}

export function castleById(state: GameState, id: string): Castle | undefined {
  return state.castles.find((c) => c.id === id);
}

export function castlesOf(state: GameState, faction: FactionId): Castle[] {
  return state.castles.filter((c) => c.faction === faction);
}

export function armiesOf(state: GameState, faction: FactionId): Army[] {
  return state.armies.filter((a) => a.faction === faction);
}

export interface PlayerThreat {
  castle: Castle;
  faction: FactionId;
  distance: number;
  enemyPower: number;
  defended: boolean;
}

/**
 * Amenazas creíbles contra castillos del jugador: un ejército rival a tres
 * casillas o menos con fuerza suficiente para superar la defensa actual.
 * Se usa para avisar en el mapa antes de que sea tarde.
 */
export function playerThreats(state: GameState): PlayerThreat[] {
  const threats: PlayerThreat[] = [];
  for (const castle of castlesOf(state, 'player')) {
    const fieldArmy = armyAt(state, castle.tile);
    const fieldPower = fieldArmy && fieldArmy.faction === 'player' ? unitPower(fieldArmy.units) : 0;
    const ownPower = fieldPower + unitPower(castle.guards);
    for (const enemy of state.armies) {
      if (enemy.faction === 'player' || !state.factions[enemy.faction].alive) continue;
      const d = distance(state.tiles, enemy.tile, castle.tile);
      if (d > 3) continue;
      const enemyPower = unitPower(enemy.units);
      if (enemyPower <= ownPower * 1.1) continue;
      threats.push({ castle, faction: enemy.faction, distance: d, enemyPower, defended: fieldPower > 0 });
    }
  }
  return threats.sort((a, b) => a.distance - b.distance || b.enemyPower - a.enemyPower);
}

export function threatWarning(state: GameState): string | null {
  const threat = playerThreats(state)[0];
  if (!threat) return null;
  const distanceLabel = threat.distance === 1 ? '1 casilla' : `${threat.distance} casillas`;
  return `${threat.castle.name} está amenazada: ${state.factions[threat.faction].name}, ${threat.enemyPower} de fuerza a ${distanceLabel}.`;
}

export function factionPower(state: GameState, faction: FactionId): number {
  return armiesOf(state, faction).reduce((sum, a) => sum + unitPower(a.units), 0);
}

export function unitPower(units: UnitStack[]): number {
  return units.reduce((sum, u) => sum + u.count * (u.type === 'siege' ? 5 : u.type === 'cavalry' ? 8 : 6), 0);
}

export function totalUpkeep(units: UnitStack[]): number {
  return units.reduce((sum, u) => sum + u.count * (u.type === 'cavalry' || u.type === 'siege' ? 2 : 1), 0);
}

export function addUnits(units: UnitStack[], type: UnitType, count: number): number {
  const existing = units.find((u) => u.type === type);
  const current = totalUnits(units);
  const space = Math.max(0, MAX_ARMY_UNITS - current);
  const added = Math.min(space, count);
  if (added <= 0) return 0;
  if (existing) existing.count += added;
  else units.push({ type, count: added });
  return added;
}

export function removeOneCompany(units: UnitStack[]): UnitType | null {
  for (const t of ['infantry', 'archers', 'cavalry', 'siege'] as UnitType[]) {
    const stack = units.find((u) => u.type === t && u.count > 0);
    if (stack) {
      stack.count -= 1;
      const idx = units.indexOf(stack);
      if (stack.count <= 0) units.splice(idx, 1);
      return t;
    }
  }
  return null;
}

export function maxMp(units: UnitStack[]): number {
  if (!units.length) return 0;
  let mp = 3;
  for (const u of units) {
    if (u.type === 'siege') mp = Math.min(mp, 1);
    else if (u.type === 'infantry' || u.type === 'archers') mp = Math.min(mp, 2);
  }
  return mp;
}

export function refreshArmy(army: Army): void {
  army.mp = maxMp(army.units);
  army.attacked = false;
}

/** Identificador único y determinista para un ejército nuevo. */
export function makeArmyId(state: GameState, faction: FactionId): string {
  let n = state.armies.length + 1;
  while (state.armies.some((a) => a.id === `army-${faction}-${n}`)) n++;
  return `army-${faction}-${n}`;
}

export function canAfford(faction: Faction, cost: { gold: number; food: number; wood: number }): boolean {
  return faction.gold >= cost.gold && faction.food >= cost.food && faction.wood >= cost.wood;
}

export function spend(faction: Faction, cost: { gold: number; food: number; wood: number }): boolean {
  if (!canAfford(faction, cost)) return false;
  faction.gold -= cost.gold;
  faction.food -= cost.food;
  faction.wood -= cost.wood;
  return true;
}

export function clampResources(faction: Faction): void {
  faction.gold = Math.max(0, faction.gold);
  faction.food = Math.max(0, faction.food);
  faction.wood = Math.max(0, faction.wood);
}

export function incomeOf(state: GameState, faction: FactionId): { gold: number; food: number; wood: number; castles: number } {
  const castles = castlesOf(state, faction);
  let gold = 0;
  let food = 0;
  let wood = 0;
  for (const castle of castles) {
    const y = castleYield(state.tiles, castle);
    gold += y.gold;
    food += y.food;
    wood += y.wood;
  }
  return { gold, food, wood, castles: castles.length };
}

/**
 * Inicio del turno de una facción: ingresos, mantenimiento, hambruna y refresco
 * de movimiento. Devuelve un resumen para la UI.
 */
export function beginFactionTurn(state: GameState, factionId: FactionId): {
  gold: number;
  food: number;
  wood: number;
  upkeep: number;
  deserters: number;
} {
  const faction = state.factions[factionId];
  for (const castle of castlesOf(state, factionId)) {
    castle.recruitedThisTurn = false;
    castle.builtThisTurn = false;
    // Leva local: cada castillo mantiene una pequeña guarnición que crece con las murallas.
    const garrisonCap = 1 + castle.walls;
    const missing = garrisonCap - totalUnits(castle.guards);
    if (missing > 0) addUnits(castle.guards, 'infantry', missing);
  }
  for (const army of armiesOf(state, factionId)) {
    refreshArmy(army);
  }

  const income = incomeOf(state, factionId);
  let upkeep = 0;
  for (const army of armiesOf(state, factionId)) upkeep += totalUpkeep(army.units);

  faction.gold += income.gold;
  faction.food += income.food;
  faction.wood += income.wood;
  let deserters = 0;

  if (faction.food < upkeep) {
    const deficit = upkeep - faction.food;
    faction.food = 0;
    let remaining = deficit;
    const armies = armiesOf(state, factionId).sort((a, b) => totalUnits(b.units) - totalUnits(a.units));
    while (remaining > 0) {
      const target = armies.find((a) => totalUnits(a.units) > 0);
      if (!target) break;
      const removed = removeOneCompany(target.units);
      if (!removed) break;
      remaining -= removed === 'cavalry' || removed === 'siege' ? 2 : 1;
      deserters++;
      if (totalUnits(target.units) === 0) {
        state.armies.splice(state.armies.indexOf(target), 1);
      }
    }
    if (deserters > 0) {
      log(
        state,
        'economy',
        factionId,
        `${faction.name}: el trigo no alcanzó. ${deserters} ${deserters === 1 ? 'compañía desertó' : 'compañías desertaron'}.`,
      );
    }
  } else {
    faction.food -= upkeep;
  }

  if (factionId === 'player') {
    state.stats.goldEarned += income.gold;
  }

  clampResources(faction);
  if (!castlesOf(state, factionId).length && !armiesOf(state, factionId).length) {
    faction.alive = false;
  }
  return { ...income, upkeep, deserters };
}

export function rivalFactions(state: GameState, faction: FactionId): FactionId[] {
  return [...AI_IDS, 'player' as FactionId].filter((id) => id !== faction && state.factions[id].alive);
}

export function armyLabel(state: GameState, army: Army): string {
  const f = state.factions[army.faction];
  const n = totalUnits(army.units);
  return `${n} ${n === 1 ? 'compañía' : 'compañías'} de ${f.name}`;
}

export function stackSummary(units: UnitStack[]): string {
  return UNIT_TYPES.filter((t) => units.some((u) => u.type === t && u.count > 0))
    .map((t) => {
      const c = units.find((u) => u.type === t)!.count;
      const names: Record<UnitType, string> = {
        infantry: 'lancero',
        archers: 'arquero',
        cavalry: 'jinete',
        siege: 'ariete',
      };
      return `${c} ${c === 1 ? names[t] : names[t] + 's'}`;
    })
    .join(', ');
}
