import { runAITurn } from './ai';
import { checkGameEnd, finishByScore, getRanking } from './endgame';
import { EVENTS, eventById, eventView } from './events';
import {
  addUnits,
  armiesOf,
  armyAt,
  beginFactionTurn,
  castlesOf,
  clampResources,
  factionPower,
  incomeOf,
  log,
  makeArmyId,
  refreshArmy,
} from './helpers';
import { Rng } from './rng';
import { generateTerrain, createFactions } from './map';
import {
  AI_IDS,
  MAX_TURNS,
  SAVE_VERSION,
  totalUnits,
  UNITS,
  type FactionId,
  type GameState,
  type NewGameOptions,
  type UnitStack,
  type UnitType,
} from './types';

function randomSeed(): number {
  const now = Date.now() >>> 0;
  return (now ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

function addStartingArmy(state: GameState, faction: FactionId, tile: number, units: UnitStack[]): void {
  const army = {
    id: makeArmyId(state, faction),
    faction,
    tile,
    units: units.map((u) => ({ ...u })),
    mp: 0,
    attacked: false,
  };
  refreshArmy(army);
  state.armies.push(army);
}

export function createGame(options: NewGameOptions = {}): GameState {
  const seed = options.seed ?? randomSeed();
  const { tiles, castles } = generateTerrain(seed);
  const factions = createFactions(options);
  const playerCapital = castles.find((c) => c.id === 'aldoria')!;

  const state: GameState = {
    version: SAVE_VERSION,
    seed,
    rng: new Rng(seed ^ 0x9e3779b9).state,
    turn: 1,
    maxTurns: MAX_TURNS,
    current: 'player',
    phase: 'player',
    status: 'playing',
    factions,
    tiles,
    castles,
    armies: [],
    log: [],
    pendingEvent: null,
    seenEvents: [],
    result: null,
    stats: {
      battlesWon: 0,
      battlesLost: 0,
      castlesCaptured: 0,
      unitsLost: 0,
      goldEarned: 0,
    },
    settings: { difficulty: options.difficulty ?? 'normal' },
    createdAt: Date.now(),
    lastAction: 'start',
  };

  addStartingArmy(state, 'player', playerCapital.tile, [
    { type: 'infantry', count: 2 },
    { type: 'archers', count: 1 },
  ]);
  addStartingArmy(state, 'iron', castles.find((c) => c.id === 'red-bastion')!.tile, [
    { type: 'infantry', count: 2 },
    { type: 'cavalry', count: 1 },
  ]);
  addStartingArmy(state, 'raven', castles.find((c) => c.id === 'raven-port')!.tile, [
    { type: 'infantry', count: 2 },
    { type: 'archers', count: 1 },
  ]);
  addStartingArmy(state, 'north', castles.find((c) => c.id === 'white-tower')!.tile, [
    { type: 'infantry', count: 2 },
    { type: 'archers', count: 1 },
  ]);

  log(state, 'system', null, 'Comienza la guerra por los Siete Castillos.');
  log(
    state,
    'system',
    null,
    'Objetivo: controla los 7 castillos o lidera la puntuación cuando termine el turno 30.',
  );
  log(
    state,
    'info',
    'player',
    `${factions.player.name}: selecciona tu ejército, muévete y recluta en tu castillo. La Corona de Hierro (centro) es la llave de la guerra.`,
  );

  beginFactionTurn(state, 'player');
  state.lastAction = 'start';
  return state;
}

export interface EndTurnResult {
  ok: boolean;
  message: string;
  income?: { gold: number; food: number; wood: number; upkeep: number; deserters: number };
}

/** Cierra el turno del jugador y resuelve en orden los tres reinos rivales. */
export function endTurn(state: GameState): EndTurnResult {
  if (state.status === 'ended') return { ok: false, message: 'La partida ha terminado.' };
  if (state.pendingEvent) return { ok: false, message: 'Debes resolver el evento pendiente.' };
  if (state.current !== 'player') return { ok: false, message: 'No es tu turno.' };

  state.phase = 'ai';
  for (const ai of AI_IDS) {
    if (state.result) break;
    runAITurn(state, ai);
  }

  if (state.result) {
    state.phase = 'ended';
    return { ok: true, message: 'La guerra ha terminado.' };
  }

  state.phase = 'player';
  state.current = 'player';
  state.turn++;

  if (state.turn > state.maxTurns) {
    finishByScore(state);
    return { ok: true, message: 'Se agotaron los turnos: se decide por puntos.' };
  }

  const income = beginFactionTurn(state, 'player');
  state.lastAction = 'turn';
  maybeTriggerEvent(state);
  checkGameEnd(state);
  return {
    ok: true,
    message: `Turno ${state.turn}.`,
    income,
  };
}

export function maybeTriggerEvent(state: GameState): void {
  if (state.status === 'ended' || state.pendingEvent) return;
  if (state.turn < 3 || state.turn % 3 !== 0) return;
  if (!state.factions.player.alive) return;

  const rng = new Rng(state.rng);
  const unseen = EVENTS.filter((e) => !state.seenEvents.includes(e.id) && (e.minTurn ?? 1) <= state.turn);
  const pool = unseen.length ? unseen : EVENTS.filter((e) => (e.minTurn ?? 1) <= state.turn);
  if (!pool.length) return;
  const def = pool[rng.int(pool.length)];
  state.rng = rng.state;
  state.pendingEvent = eventView(def);
  state.seenEvents.push(def.id);
  log(state, 'event', 'player', `Evento: ${def.title}.`);
}

export function eventOptionCost(eventId: string, optionId: string): { gold?: number; food?: number } {
  switch (`${eventId}:${optionId}`) {
    case 'merchant:buy':
    case 'spy:steal':
      return { gold: eventId === 'merchant' ? 40 : 20 };
    case 'plague:pay':
      return { gold: 28 };
    case 'oath:accept':
      return { gold: 32 };
    case 'bandits:pay':
      return { gold: 18 };
    case 'crown:emissaries':
      return { gold: 18 };
    case 'crown:challenge':
      return { gold: 10 };
    case 'deserters:hire':
      return { food: 14 };
    default:
      return {};
  }
}

function anchorCastle(state: GameState) {
  const capital = state.castles.find((c) => c.id === 'aldoria' && c.faction === 'player');
  if (capital) return capital;
  return castlesOf(state, 'player')[0] ?? null;
}

function addUnitsToCapital(state: GameState, type: UnitType, count: number): number {
  const castle = anchorCastle(state);
  if (!castle) return 0;
  let army = armyAt(state, castle.tile);
  if (army && army.faction !== 'player') return 0;
  if (!army) {
    army = {
      id: makeArmyId(state, 'player'),
      faction: 'player',
      tile: castle.tile,
      units: [],
      mp: 0,
      attacked: false,
    };
    state.armies.push(army);
  }
  const added = addUnits(army.units, type, count);
  return added;
}

function loseCompanyFromLargestArmy(state: GameState, faction: FactionId): boolean {
  const armies = armiesOf(state, faction).sort((a, b) => totalUnits(b.units) - totalUnits(a.units));
  const army = armies[0];
  if (!army) return false;
  const stack = army.units.find((u) => u.count > 0);
  if (!stack) return false;
  stack.count -= 1;
  if (stack.count <= 0) army.units.splice(army.units.indexOf(stack), 1);
  if (totalUnits(army.units) === 0) state.armies.splice(state.armies.indexOf(army), 1);
  return true;
}

function loseCompanyFromWeakestArmy(state: GameState, faction: FactionId): boolean {
  const armies = armiesOf(state, faction).sort((a, b) => totalUnits(a.units) - totalUnits(b.units));
  const army = armies[0];
  if (!army) return false;
  const stack = army.units[0];
  stack.count -= 1;
  if (stack.count <= 0) army.units.splice(0, 1);
  if (totalUnits(army.units) === 0) state.armies.splice(state.armies.indexOf(army), 1);
  return true;
}

export function resolveEvent(state: GameState, optionId: string): { ok: boolean; message: string } {
  if (!state.pendingEvent) return { ok: false, message: 'No hay evento pendiente.' };
  const ev = state.pendingEvent;
  const def = eventById(ev.id);
  const option = def?.options.find((o) => o.id === optionId);
  if (!def || !option) return { ok: false, message: 'Opción no válida.' };

  const player = state.factions.player;
  const cost = eventOptionCost(def.id, optionId);
  if ((cost.gold ?? 0) > player.gold) return { ok: false, message: 'No tienes oro suficiente.' };
  if ((cost.food ?? 0) > player.food) return { ok: false, message: 'No tienes trigo suficiente.' };

  let message = '';
  switch (`${def.id}:${optionId}`) {
    case 'harvest:food':
      player.food += 30;
      message = '+30 de trigo.';
      break;
    case 'harvest:gold':
      player.gold += 22;
      message = '+22 de oro.';
      break;
    case 'harvest:wood':
      player.wood += 16;
      message = '+16 de madera.';
      break;
    case 'merchant:buy':
      player.gold -= 40;
      addUnitsToCapital(state, 'cavalry', 2);
      message = '+2 jinetes en la capital.';
      break;
    case 'merchant:decline':
      player.food += 8;
      message = '+8 de trigo.';
      break;
    case 'plague:pay':
      player.gold -= 28;
      message = 'La fiebre se contuvo.';
      break;
    case 'plague:food':
      player.food = Math.max(0, player.food - 18);
      message = '−18 de trigo.';
      break;
    case 'plague:ignore':
      loseCompanyFromLargestArmy(state, 'player');
      message = 'Una compañía enfermó y desertó.';
      break;
    case 'spy:steal': {
      player.gold -= 20;
      const rivals = AI_IDS.filter((id) => state.factions[id].alive).sort((a, b) => state.factions[b].gold - state.factions[a].gold);
      const target = rivals[0];
      if (target) {
        const stolen = Math.min(35, state.factions[target].gold);
        state.factions[target].gold -= stolen;
        player.gold += stolen;
        message = `Robaste ${stolen} de oro a ${state.factions[target].name}.`;
      } else {
        message = 'No quedan rivales a los que espiar.';
      }
      break;
    }
    case 'spy:rangers':
      player.wood += 10;
      player.food += 6;
      message = '+10 de madera y +6 de trigo.';
      break;
    case 'spy:ignore':
      player.gold += 6;
      message = '+6 de oro.';
      break;
    case 'winter:food':
      player.food = Math.max(0, player.food - 14);
      message = '−14 de trigo.';
      break;
    case 'winter:gold':
      player.gold = Math.max(0, player.gold - 24);
      message = '−24 de oro.';
      break;
    case 'winter:army':
      loseCompanyFromWeakestArmy(state, 'player');
      message = 'Una compañía se disolvió para sobrevivir.';
      break;
    case 'oath:accept':
      player.gold -= 32;
      addUnitsToCapital(state, 'infantry', 2);
      message = '+2 lanceros en la capital.';
      break;
    case 'oath:decline':
      player.food += 7;
      message = '+7 de trigo.';
      break;
    case 'bandits:pay':
      player.gold -= 18;
      message = 'El comercio sigue fluyendo.';
      break;
    case 'bandits:fight':
      loseCompanyFromLargestArmy(state, 'player');
      player.gold += 12;
      message = 'La guardia dispersó a los bandidos: +12 de oro, una baja.';
      break;
    case 'bandits:ignore':
      player.gold = Math.max(0, player.gold - 12);
      message = '−12 de oro.';
      break;
    case 'crown:emissaries':
      player.gold -= 18;
      player.food += 16;
      player.wood += 10;
      message = '+16 de trigo y +10 de madera.';
      break;
    case 'crown:challenge':
      player.gold -= 10;
      addUnitsToCapital(state, 'infantry', 1);
      addUnitsToCapital(state, 'archers', 1);
      message = '+1 lancero y +1 arquero en la capital.';
      break;
    case 'crown:wait':
      player.gold += 8;
      message = '+8 de oro.';
      break;
    case 'deserters:hire':
      player.food -= 14;
      addUnitsToCapital(state, 'infantry', 1);
      addUnitsToCapital(state, 'archers', 1);
      message = '+1 lancero y +1 arquero en la capital.';
      break;
    case 'deserters:turn':
      player.gold += 20;
      message = '+20 de oro.';
      break;
    case 'stone:fortify': {
      const castle = anchorCastle(state);
      if (castle) castle.walls += 1;
      message = castle ? `Murallas de ${castle.name} reforzadas.` : 'No tienes castillos que fortificar.';
      break;
    }
    case 'stone:sell':
      player.gold += 24;
      message = '+24 de oro.';
      break;
    case 'stone:stock':
      player.wood += 18;
      message = '+18 de madera.';
      break;
    default:
      return { ok: false, message: 'Efecto no implementado.' };
  }

  clampResources(player);
  state.pendingEvent = null;
  log(state, 'event', 'player', `${def.title}: ${message}`);
  state.lastAction = 'event';
  return { ok: true, message };
}

export function getPlayerArmy(state: GameState, armyId: string) {
  return state.armies.find((a) => a.id === armyId && a.faction === 'player');
}

export function canAct(state: GameState): boolean {
  return state.status === 'playing' && state.current === 'player' && !state.pendingEvent;
}

export function incomePreview(state: GameState): { gold: number; food: number; wood: number } {
  const { gold, food, wood } = incomeOf(state, 'player');
  return { gold, food, wood };
}

export function unitCountAtCapital(state: GameState): number {
  const castle = anchorCastle(state);
  if (!castle) return 0;
  const army = armyAt(state, castle.tile);
  return army ? totalUnits(army.units) : 0;
}

export function factionSummary(state: GameState, id: FactionId): { castles: number; armies: number; power: number; gold: number } {
  return {
    castles: castlesOf(state, id).length,
    armies: armiesOf(state, id).length,
    power: Math.round(factionPower(state, id)),
    gold: state.factions[id].gold,
  };
}
