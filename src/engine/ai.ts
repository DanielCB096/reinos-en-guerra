import { buildingCost, build, getReachableForArmy, moveArmy, recruit, type BuildingType } from './actions';
import {
  armiesOf,
  armyAt,
  beginFactionTurn,
  castleAt,
  castlesOf,
  log,
  unitPower,
} from './helpers';
import { distance } from './hex';
import {
  UNITS,
  type Army,
  type Castle,
  type Difficulty,
  type FactionId,
  type GameState,
  type UnitType,
  totalUnits,
} from './types';

const PERSONALITY: Record<string, { attackRatio: number; recruit: UnitType[]; build: BuildingType }> = {
  aggressive: { attackRatio: 0.95, recruit: ['cavalry', 'infantry', 'archers'], build: 'walls' },
  merchant: { attackRatio: 1.25, recruit: ['archers', 'infantry', 'cavalry'], build: 'market' },
  defensive: { attackRatio: 1.45, recruit: ['infantry', 'archers', 'cavalry'], build: 'walls' },
};

const DIFFICULTY_MOD: Record<Difficulty, number> = { easy: 0.16, normal: 0, hard: -0.1 };

function defensePower(state: GameState, tile: number): { power: number; name: string; isArmy: boolean } {
  const a = armyAt(state, tile);
  if (a) return { power: unitPower(a.units), name: state.factions[a.faction].name, isArmy: true };
  const c = castleAt(state, tile);
  if (c) return { power: unitPower(c.guards), name: `Guarnición de ${c.name}`, isArmy: false };
  return { power: 0, name: 'nada', isArmy: false };
}

function frontlineCastle(state: GameState, faction: FactionId): Castle | null {
  const own = castlesOf(state, faction);
  if (!own.length) return null;
  const enemies = state.castles.filter((c) => c.faction !== faction);
  let best: Castle | null = null;
  let bestDist = Infinity;
  for (const c of own) {
    for (const e of enemies) {
      const d = distance(state.tiles, c.tile, e.tile);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
  }
  return best;
}

function tryBuild(state: GameState, faction: FactionId, personality: string): void {
  const f = state.factions[faction];
  const frontier = frontlineCastle(state, faction);
  if (!frontier) return;
  const candidates: Castle[] = [frontier, ...castlesOf(state, faction).filter((c) => c !== frontier)];
  let budgetUsed = 0;

  for (const castle of candidates) {
    if (budgetUsed >= 1) break;
    if (castle.builtThisTurn) continue;

    let type: BuildingType = PERSONALITY[personality].build;
    if (personality === 'merchant' && castle.market >= 2) type = 'granary';
    if (personality === 'aggressive' && f.food < 20) type = 'granary';
    if (personality === 'defensive' && castle.walls >= 2 && f.food < 25) type = 'granary';

    const level = type === 'walls' ? castle.walls : type === 'market' ? castle.market : castle.granary;
    if (level >= 2) continue;

    const cost = buildingCost(type, level);
    const reserve = personality === 'merchant' ? 18 : 26;
    if (f.gold < cost.gold + reserve || f.wood < cost.wood) continue;

    const result = build(state, castle.id, type);
    if (result.ok) {
      budgetUsed++;
      log(state, 'ai', faction, `${f.name} construye ${type === 'walls' ? 'murallas' : type === 'market' ? 'un mercado' : 'un granero'} en ${castle.name} (prepara la guerra a su manera).`);
    }
  }
}

function tryRecruit(state: GameState, faction: FactionId, personality: string): void {
  const f = state.factions[faction];
  const prefer = PERSONALITY[personality].recruit;
  let recruited = 0;

  for (const castle of castlesOf(state, faction)) {
    if (recruited >= 2) break;
    if (castle.recruitedThisTurn) continue;
    const existing = armyAt(state, castle.tile);
    if (existing && existing.faction !== faction) continue;
    if (existing && totalUnits(existing.units) >= 8) continue;

    const type = prefer.find((t) => {
      const cost = UNITS[t].cost;
      return f.gold >= cost.gold + 12 && f.food >= cost.food + 12;
    });
    if (!type) continue;

    const res = recruit(state, castle.id, type);
    if (res.ok) {
      recruited++;
      log(state, 'ai', faction, `${f.name} recluta ${UNITS[type].plural.toLowerCase()} en ${castle.name} (refuerza su posición).`);
    }
  }
}

interface Target {
  tile: number;
  reason: string;
}

function chooseTarget(state: GameState, army: Army, personality: string, difficulty: Difficulty): Target | null {
  const f = state.factions[army.faction];
  const ratio = PERSONALITY[personality].attackRatio + DIFFICULTY_MOD[difficulty];
  const myPower = unitPower(army.units);
  const candidates: { tile: number; reason: string; value: number }[] = [];

  for (const castle of state.castles) {
    if (castle.faction === army.faction) continue;
    const d = distance(state.tiles, army.tile, castle.tile);
    if (d > 12) continue;
    const def = unitPower(castle.guards);
    const wallsPenalty = 1 + castle.walls * 0.12;
    const armyDef = armyAt(state, castle.tile);
    const enemyPower = armyDef && armyDef.faction !== army.faction ? unitPower(armyDef.units) : def;
    const canTake = myPower > enemyPower * ratio * wallsPenalty;
    // En la apertura las IAs no cruzan medio mapa para saquear un capital:
    // primero compiten por los castillos neutrales cercanos.
    const priority = castle.id === 'iron-crown' ? 1.25 : castle.faction === null ? 1.0 : 1.1;
    const earlyPenalty = castle.faction !== null && state.turn <= 6 && d > 4 ? 0.5 : 1;
    candidates.push({
      tile: castle.tile,
      reason:
        castle.faction === null
          ? `quiere arrebatar ${castle.name} a su guarnición`
          : canTake
            ? `ve débil ${castle.name} y busca una conquista`
            : `presiona hacia ${castle.name} para ganar terreno`,
      value: (canTake ? 30 : 8) * priority * earlyPenalty - d,
    });
  }

  for (const other of state.armies) {
    if (other.faction === army.faction) continue;
    if (other.faction === 'player' && state.factions.player.alive === false) continue;
    const d = distance(state.tiles, army.tile, other.tile);
    if (d > 6) continue;
    const enemyPower = unitPower(other.units);
    const canBeat = myPower > enemyPower * (ratio + 0.05);
    candidates.push({
      tile: other.tile,
      reason: canBeat
        ? `detecta un ejército rival débil cerca de ${state.tiles[other.tile].q},${state.tiles[other.tile].r}`
        : `quiere hostigar al ejército rival cercano`,
      value: (canBeat ? 24 : 4) - d * 1.4,
    });
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.value - a.value);
  return { tile: candidates[0].tile, reason: candidates[0].reason };
}

function tryMoveArmy(state: GameState, army: Army, personality: string, difficulty: Difficulty): void {
  const target = chooseTarget(state, army, personality, difficulty);
  const myCastle = castleAt(state, army.tile);
  const myPower = unitPower(army.units);

  // No abandonar un castillo propio frente a una amenaza superior inmediata.
  if (myCastle && myCastle.faction === army.faction) {
    const threat = state.armies.find(
      (o) => o.faction !== army.faction && distance(state.tiles, o.tile, army.tile) <= 2 && unitPower(o.units) > myPower * 1.15,
    );
    if (threat && target && target.tile !== threat.tile) return;
  }

  if (!target) return;

  const d = distance(state.tiles, army.tile, target.tile);
  const def = defensePower(state, target.tile);
  const ratio = PERSONALITY[personality].attackRatio + DIFFICULTY_MOD[difficulty];
  const castle = castleAt(state, target.tile);
  const terrainPenalty = castle ? 1 + castle.walls * 0.12 : 1;
  const adjacent = d === 1;

  if (adjacent) {
    if (myPower > def.power * ratio * terrainPenalty) {
      log(state, 'ai', army.faction, `${state.factions[army.faction].name} ataca ${def.name}: ${myPower} de fuerza contra ${Math.round(def.power)}. ${target.reason}.`);
      const res = moveArmy(state, army.id, target.tile);
      if (!res.ok) {
        log(state, 'ai', army.faction, `${state.factions[army.faction].name} duda y se repliega: ${res.message}`);
      }
      return;
    }
    return;
  }

  const reach = getReachableForArmy(state, army.id);
  if (!reach.reachable.length) return;
  let bestTile = -1;
  let bestDist = d;
  for (const tile of reach.reachable) {
    if (tile === target.tile) continue;
    const nd = distance(state.tiles, tile, target.tile);
    if (nd < bestDist) {
      bestDist = nd;
      bestTile = tile;
    }
  }
  if (bestTile >= 0) {
    const res = moveArmy(state, army.id, bestTile);
    if (res.ok && !res.combat) {
      log(state, 'ai', army.faction, `${state.factions[army.faction].name} avanza: ${target.reason}.`);
    }
  }
}

/** Ejecuta por completo el turno de una IA. */
export function runAITurn(state: GameState, factionId: FactionId): void {
  if (state.status === 'ended') return;
  const f = state.factions[factionId];
  if (!f.alive) return;

  state.current = factionId;
  state.phase = 'ai';
  const summary = beginFactionTurn(state, factionId);
  if (summary.upkeep > 0 && factionId === 'iron' && state.turn % 4 === 0) {
    log(state, 'economy', factionId, `${f.name} mantiene ${summary.upkeep} de trigo en tropas.`);
  }
  if (state.result) return;

  const personality = f.personality ?? 'defensive';
  tryBuild(state, factionId, personality);
  tryRecruit(state, factionId, personality);

  const armies = [...armiesOf(state, factionId)];
  for (const army of armies) {
    if (!state.armies.includes(army)) continue;
    if (army.mp <= 0) continue;
    tryMoveArmy(state, army, personality, state.settings.difficulty);
  }
}
