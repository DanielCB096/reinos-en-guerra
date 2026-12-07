import { describeLosses, simulateCombat } from './combat';
import { checkGameEnd } from './endgame';
import {
  armyAt,
  armiesOf,
  canAfford,
  castleAt,
  castlesOf,
  log,
  makeArmyId,
  maxMp,
  spend,
  unitPower,
} from './helpers';
import { TERRAIN_COST, computeReachable, neighbors } from './hex';
import {
  MAX_ARMY_UNITS,
  UNITS,
  type Army,
  type Castle,
  type CombatResult,
  type FactionId,
  type GameState,
  type UnitType,
  type UnitStack,
  totalUnits,
} from './types';

export interface ActionResult {
  ok: boolean;
  message: string;
  combat?: CombatResult;
  captured?: string;
}

export type BuildingType = 'walls' | 'market' | 'granary';

export const BUILDINGS: Record<
  BuildingType,
  { name: string; icon: string; desc: string; base: { gold: number; wood: number } }
> = {
  walls: {
    name: 'Murallas',
    icon: '🛡',
    desc: '+15% de defensa por nivel a la guarnición del castillo.',
    base: { gold: 30, wood: 12 },
  },
  market: {
    name: 'Mercado',
    icon: '⚖',
    desc: '+2 de oro por turno y nivel.',
    base: { gold: 26, wood: 8 },
  },
  granary: {
    name: 'Granero',
    icon: '🌾',
    desc: '+2 de trigo por turno y nivel.',
    base: { gold: 22, wood: 12 },
  },
};

export function buildingCost(type: BuildingType, currentLevel: number): { gold: number; wood: number } {
  const base = BUILDINGS[type].base;
  const mult = 1 + currentLevel * 0.6;
  return { gold: Math.round(base.gold * mult), wood: Math.round(base.wood * mult) };
}

function enemyArmyAt(state: GameState, tile: number, faction: FactionId): Army | undefined {
  const army = armyAt(state, tile);
  return army && army.faction !== faction ? army : undefined;
}

function isPathBlocked(state: GameState, tile: number, faction: FactionId): boolean {
  if (enemyArmyAt(state, tile, faction)) return true;
  const castle = castleAt(state, tile);
  if (castle && castle.faction !== faction) return true;
  return false;
}

interface Route {
  path: number[];
  cost: number;
}

/** Dijkstra con coste de terreno, permitiendo entrar en el castillo objetivo. */
function cheapestRoute(state: GameState, army: Army, target: number): Route | null {
  const start = army.tile;
  if (start === target) return { path: [start], cost: 0 };
  const dist = new Map<number, number>([[start, 0]]);
  const prev = new Map<number, number>();
  const queue: number[] = [start];

  while (queue.length) {
    queue.sort((a, b) => (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity));
    const cur = queue.shift()!;
    const curCost = dist.get(cur)!;
    if (cur === target) break;

    for (const n of neighbors(state.tiles, cur)) {
      if (n !== target && isPathBlocked(state, n, army.faction)) continue;
      const step = TERRAIN_COST[state.tiles[n].terrain];
      if (!Number.isFinite(step)) continue;
      const next = curCost + step;
      const known = dist.get(n);
      if (known === undefined || next < known) {
        dist.set(n, next);
        prev.set(n, cur);
        queue.push(n);
      }
    }
  }

  if (!dist.has(target)) return null;
  const path = [target];
  let cur = target;
  while (cur !== start) {
    const p = prev.get(cur);
    if (p === undefined) return null;
    cur = p;
    path.unshift(cur);
  }
  return { path, cost: dist.get(target)! };
}

export function getReachableForArmy(
  state: GameState,
  armyId: string,
): { reachable: number[]; attackable: number[]; cost: Map<number, number> } {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army || army.mp <= 0 || state.status === 'ended') {
    return { reachable: [], attackable: [], cost: new Map() };
  }
  const isAttackTarget = (idx: number): boolean => {
    if (enemyArmyAt(state, idx, army.faction)) return true;
    const c = castleAt(state, idx);
    return !!(c && c.faction !== army.faction && c.guards.length > 0);
  };
  const reach = computeReachable(
    state.tiles,
    army.tile,
    army.mp,
    (idx) => isPathBlocked(state, idx, army.faction),
    isAttackTarget,
  );

  // Castillos enemigos sin guarnición son objetivos de captura al moverse.
  for (const n of neighbors(state.tiles, army.tile)) {
    const c = castleAt(state, n);
    if (!c || c.faction === army.faction) continue;
    if (c.faction === null && c.guards.length) continue;
    if (enemyArmyAt(state, n, army.faction)) continue;
    const route = cheapestRoute(state, army, n);
    if (route && route.cost <= army.mp && !reach.reachable.includes(n) && !reach.attackable.includes(n)) {
      reach.reachable.push(n);
      reach.cost.set(n, route.cost);
    }
  }

  return { reachable: reach.reachable, attackable: reach.attackable, cost: reach.cost };
}

function captureCastle(state: GameState, castle: Castle, faction: FactionId): void {
  const previous = castle.faction;
  const f = state.factions[faction];
  castle.faction = faction;
  castle.guards = [];
  castle.walls = Math.max(0, castle.walls - 1);
  castle.recruitedThisTurn = true;
  castle.builtThisTurn = true;

  log(state, 'capture', faction, `${f.name} captura ${castle.name}${previous ? `, arrebatándolo a ${state.factions[previous].name}` : ''}.`);
  if (faction === 'player') state.stats.castlesCaptured++;
  if (previous) {
    state.factions[previous].alive = castlesOf(state, previous).length > 0 || armiesOf(state, previous).length > 0;
  }
  state.lastAction = 'capture';
  checkGameEnd(state);
}

function applyCombatOutcome(
  state: GameState,
  attacker: Army,
  result: CombatResult,
  target: number,
  castle: Castle | null,
  defenderArmy: Army | undefined,
): void {
  attacker.units = result.attackerUnits;
  attacker.mp = 0;
  attacker.attacked = true;

  if (result.winner === 'attacker') {
    if (defenderArmy) {
      state.armies.splice(state.armies.indexOf(defenderArmy), 1);
    }
    if (castle && castle.faction === null) castle.guards = [];
    if (totalUnits(attacker.units) > 0) attacker.tile = target;
    if (attacker.faction === 'player') state.stats.battlesWon++;
    if (castle && castle.faction !== attacker.faction) captureCastle(state, castle, attacker.faction);
  } else {
    if (defenderArmy) {
      defenderArmy.units = result.defenderUnits;
      if (totalUnits(defenderArmy.units) === 0) state.armies.splice(state.armies.indexOf(defenderArmy), 1);
    } else if (castle) {
      castle.guards = result.defenderUnits;
    }
    if (attacker.faction === 'player') {
      state.stats.battlesLost++;
      state.stats.unitsLost += result.attackerBefore - result.attackerAfter;
    }
    if (totalUnits(attacker.units) === 0) {
      state.armies.splice(state.armies.indexOf(attacker), 1);
    }
  }

  const lost =
    result.winner === 'attacker'
      ? `El defensor pierde ${describeLosses(result.rounds.flatMap((r) => r.defenderLosses))}.`
      : `El atacante pierde ${describeLosses(result.rounds.flatMap((r) => r.attackerLosses))}.`;
  log(
    state,
    'combat',
    attacker.faction,
    `${result.attackerName} ataca ${result.defenderName}: ${result.winner === 'attacker' ? 'victoria' : 'derrota'}. ${lost}`,
  );
  state.lastAction = result.winner === 'attacker' ? 'victory' : 'defeat';
}

function attack(
  state: GameState,
  army: Army,
  target: number,
  castle: Castle | null,
  defenderArmy: Army | undefined,
): ActionResult {
  if (!neighbors(state.tiles, army.tile).includes(target)) {
    return { ok: false, message: 'Solo puedes atacar desde una casilla adyacente.' };
  }
  if (army.mp < 1) return { ok: false, message: 'Este ejército ya no tiene movimiento.' };

  const defenderUnits: UnitStack[] = defenderArmy ? defenderArmy.units : castle ? castle.guards : [];
  if (!defenderUnits.length) {
    return { ok: false, message: 'No hay defensores en ese castillo.' };
  }

  const result = simulateCombat(
    state,
    army.units,
    defenderUnits,
    army.faction,
    defenderArmy ? defenderArmy.faction : castle?.faction ?? 'neutral',
    target,
    castle,
    defenderArmy ? state.factions[defenderArmy.faction].name : castle ? `Guarnición de ${castle.name}` : undefined,
  );

  applyCombatOutcome(state, army, result, target, castle, defenderArmy);
  const ai = state.factions[army.faction];
  const verb = result.winner === 'attacker' ? 'ha vencido' : 'ha sido rechazado';
  return {
    ok: true,
    message: `${ai.name} ${verb} en ${castle ? castle.name : 'el campo'}.`,
    combat: result,
  };
}

/** Mueve un ejército a una casilla alcanzable o inicia un ataque adyacente. */
export function moveArmy(state: GameState, armyId: string, target: number): ActionResult {
  if (state.status === 'ended') return { ok: false, message: 'La partida ha terminado.' };
  const army = state.armies.find((a) => a.id === armyId);
  if (!army) return { ok: false, message: 'Ejército no encontrado.' };
  if (state.current !== army.faction) return { ok: false, message: 'No es el turno de este reino.' };
  if (army.mp <= 0) return { ok: false, message: 'Este ejército ya ha agotado su movimiento.' };
  if (target === army.tile) return { ok: false, message: 'El ejército ya está ahí.' };

  const targetArmy = armyAt(state, target);
  const castle = castleAt(state, target);

  if (targetArmy && targetArmy.faction !== army.faction) {
    return attack(state, army, target, castle ?? null, targetArmy);
  }
  if (castle && castle.faction === null && castle.guards.length > 0) {
    return attack(state, army, target, castle, undefined);
  }
  if (castle && castle.faction !== null && castle.faction !== army.faction && castle.guards.length > 0) {
    return attack(state, army, target, castle, undefined);
  }

  if (targetArmy && targetArmy.faction === army.faction) {
    if (totalUnits(targetArmy.units) + totalUnits(army.units) > MAX_ARMY_UNITS) {
      return { ok: false, message: `No puedes fusionar: el ejército superaría ${MAX_ARMY_UNITS} compañías.` };
    }
  }

  const route = cheapestRoute(state, army, target);
  if (!route) return { ok: false, message: 'No hay ruta transitable hasta esa casilla.' };
  if (route.cost > army.mp) return { ok: false, message: 'No queda movimiento suficiente para llegar.' };

  army.tile = target;
  army.mp = Math.max(0, army.mp - route.cost);
  state.lastAction = 'move';

  if (targetArmy && targetArmy.faction === army.faction) {
    for (const u of army.units) {
      const stack = targetArmy.units.find((s) => s.type === u.type);
      if (stack) stack.count += u.count;
      else targetArmy.units.push({ ...u });
    }
    targetArmy.mp = Math.min(targetArmy.mp, army.mp);
    state.armies.splice(state.armies.indexOf(army), 1);
    return { ok: true, message: 'Ejércitos fusionados.' };
  }

  if (castle && castle.faction !== army.faction) {
    captureCastle(state, castle, army.faction);
    if (state.result) {
      return { ok: true, message: `${castle.name} capturado. La guerra ha terminado.`, captured: castle.name };
    }
    return { ok: true, message: `${castle.name} capturado sin resistencia.`, captured: castle.name };
  }

  return { ok: true, message: 'Movimiento completado.' };
}

export function recruit(state: GameState, castleId: string, type: UnitType): ActionResult {
  if (state.status === 'ended') return { ok: false, message: 'La partida ha terminado.' };
  const castle = state.castles.find((c) => c.id === castleId);
  if (!castle || castle.faction === null) return { ok: false, message: 'Castillo no encontrado.' };
  if (state.current !== castle.faction) return { ok: false, message: 'No es el turno de este reino.' };
  if (castle.recruitedThisTurn) return { ok: false, message: 'Este castillo ya ha reclutado este turno.' };

  const faction = state.factions[castle.faction];
  const def = UNITS[type];
  if (!canAfford(faction, def.cost)) return { ok: false, message: 'Recursos insuficientes.' };

  const existing = state.armies.find((a) => a.tile === castle.tile && a.faction === castle.faction);
  if (existing && totalUnits(existing.units) >= MAX_ARMY_UNITS) {
    return { ok: false, message: `El ejército ya tiene ${MAX_ARMY_UNITS} compañías. Mueve tropas antes de reclutar.` };
  }

  spend(faction, def.cost);
  let army = existing;
  if (!army) {
    army = {
      id: makeArmyId(state, castle.faction),
      faction: castle.faction,
      tile: castle.tile,
      units: [],
      mp: 0,
      attacked: false,
    };
    state.armies.push(army);
  }
  army.units.push({ type, count: 1 });
  army.mp = Math.min(army.mp, maxMp(army.units));
  castle.recruitedThisTurn = true;
  log(state, 'economy', castle.faction, `${faction.name} recluta 1 ${def.name.toLowerCase()} en ${castle.name}.`);
  state.lastAction = 'recruit';
  return { ok: true, message: `${def.name} reclutado en ${castle.name}.` };
}

export function build(state: GameState, castleId: string, type: BuildingType): ActionResult {
  if (state.status === 'ended') return { ok: false, message: 'La partida ha terminado.' };
  const castle = state.castles.find((c) => c.id === castleId);
  if (!castle || castle.faction === null) return { ok: false, message: 'Castillo no encontrado.' };
  if (state.current !== castle.faction) return { ok: false, message: 'No es el turno de este reino.' };
  if (castle.builtThisTurn) return { ok: false, message: 'Este castillo ya ha construido este turno.' };

  const level = type === 'walls' ? castle.walls : type === 'market' ? castle.market : castle.granary;
  if (level >= 2) return { ok: false, message: `${BUILDINGS[type].name} ya está al máximo.` };

  const faction = state.factions[castle.faction];
  const cost = buildingCost(type, level);
  if (!canAfford(faction, { ...cost, food: 0 })) return { ok: false, message: 'Recursos insuficientes.' };

  spend(faction, { ...cost, food: 0 });
  if (type === 'walls') castle.walls++;
  else if (type === 'market') castle.market++;
  else castle.granary++;
  castle.builtThisTurn = true;
  log(
    state,
    'economy',
    castle.faction,
    `${faction.name} mejora ${BUILDINGS[type].name} en ${castle.name} (nivel ${level + 1}).`,
  );
  state.lastAction = 'build';
  return { ok: true, message: `${BUILDINGS[type].name} mejorada en ${castle.name}.` };
}

export function disbandArmy(state: GameState, armyId: string): ActionResult {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army) return { ok: false, message: 'Ejército no encontrado.' };
  if (state.current !== army.faction) return { ok: false, message: 'No es el turno de este reino.' };
  const castle = castleAt(state, army.tile);
  if (!castle || castle.faction !== army.faction) {
    return { ok: false, message: 'Solo puedes licenciar tropas dentro de tus castillos.' };
  }
  state.armies.splice(state.armies.indexOf(army), 1);
  state.lastAction = 'disband';
  return { ok: true, message: 'Ejército licenciado.' };
}

export function armyCombatValue(units: UnitStack[]): number {
  return unitPower(units);
}
