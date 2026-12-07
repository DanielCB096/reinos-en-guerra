/**
 * Tipos y datos base de REINOS EN GUERRA.
 * El estado completo es JSON serializable: no contiene funciones, clases ni
 * referencias al DOM. Eso permite guardar, cargar y probar el motor sin UI.
 */

export type FactionId = 'player' | 'iron' | 'raven' | 'north';
export type AIPersonality = 'aggressive' | 'merchant' | 'defensive';
export type Difficulty = 'easy' | 'normal' | 'hard';

export type Terrain = 'plains' | 'forest' | 'hills' | 'mountain' | 'water';

export const UNIT_TYPES = ['infantry', 'archers', 'cavalry', 'siege'] as const;
export type UnitType = (typeof UNIT_TYPES)[number];

export const FACTION_IDS: FactionId[] = ['player', 'iron', 'raven', 'north'];
export const AI_IDS: FactionId[] = ['iron', 'raven', 'north'];

export interface UnitDef {
  name: string;
  plural: string;
  short: string;
  icon: string;
  cost: { gold: number; food: number; wood: number };
  atk: number;
  def: number;
  mp: number;
  upkeep: number;
  desc: string;
  siege?: boolean;
}

export const UNITS: Record<UnitType, UnitDef> = {
  infantry: {
    name: 'Lancero',
    plural: 'Lanceros',
    short: 'LAN',
    icon: '⚔',
    cost: { gold: 18, food: 8, wood: 0 },
    atk: 5,
    def: 6,
    mp: 2,
    upkeep: 1,
    desc: 'Barato y resistente. La columna vertebral de cualquier ejército.',
  },
  archers: {
    name: 'Arquero',
    plural: 'Arqueros',
    short: 'ARQ',
    icon: '🏹',
    cost: { gold: 24, food: 8, wood: 5 },
    atk: 7,
    def: 4,
    mp: 2,
    upkeep: 1,
    desc: 'Dispara antes del choque cuerpo a cuerpo. Frágil en primera línea.',
  },
  cavalry: {
    name: 'Jinete',
    plural: 'Jinetes',
    short: 'JIN',
    icon: '🐎',
    cost: { gold: 34, food: 14, wood: 0 },
    atk: 9,
    def: 5,
    mp: 3,
    upkeep: 2,
    desc: 'Rápido y letal en campo abierto. +20% de ataque en llanuras.',
  },
  siege: {
    name: 'Ariete',
    plural: 'Arietes',
    short: 'ARI',
    icon: '🪵',
    cost: { gold: 38, food: 12, wood: 20 },
    atk: 4,
    def: 3,
    mp: 1,
    upkeep: 2,
    siege: true,
    desc: 'Lento, pero +100% de ataque contra castillos. Escolta obligatoria.',
  },
};

export interface UnitStack {
  type: UnitType;
  count: number;
}

export interface Army {
  id: string;
  faction: FactionId;
  tile: number;
  units: UnitStack[];
  mp: number;
  /** Se usa para evitar más de un ataque por turno si en el futuro hay MP extra. */
  attacked: boolean;
}

export interface Castle {
  id: string;
  name: string;
  tile: number;
  faction: FactionId | null;
  walls: number;
  market: number;
  granary: number;
  capital: boolean;
  /** Solo castillos neutrales: guarnición que debe ser derrotada. */
  guards: UnitStack[];
  recruitedThisTurn: boolean;
  builtThisTurn: boolean;
}

export interface Tile {
  i: number;
  q: number;
  r: number;
  terrain: Terrain;
  castle: string | null;
}

export interface Faction {
  id: FactionId;
  name: string;
  color: string;
  dark: string;
  light: string;
  gold: number;
  food: number;
  wood: number;
  isAI: boolean;
  personality: AIPersonality | null;
  motto: string;
  alive: boolean;
}

export type LogKind = 'info' | 'combat' | 'economy' | 'event' | 'ai' | 'capture' | 'system';

export interface LogEntry {
  turn: number;
  kind: LogKind;
  faction: FactionId | null;
  text: string;
}

export interface EventOptionView {
  id: string;
  label: string;
  hint: string;
}

export interface PendingEvent {
  id: string;
  title: string;
  text: string;
  options: EventOptionView[];
}

export interface CombatRound {
  n: number;
  attackerLosses: UnitStack[];
  defenderLosses: UnitStack[];
}

export interface CombatResult {
  attackerFaction: FactionId;
  defenderFaction: FactionId | 'neutral';
  attackerName: string;
  defenderName: string;
  tile: number;
  rounds: CombatRound[];
  winner: 'attacker' | 'defender';
  attackerBefore: number;
  defenderBefore: number;
  attackerAfter: number;
  defenderAfter: number;
  attackerUnits: UnitStack[];
  defenderUnits: UnitStack[];
  castleCaptured: string | null;
  neutral: boolean;
}

export interface RankingRow {
  faction: FactionId;
  castles: number;
  score: number;
  armies: number;
}

export interface GameResult {
  winner: FactionId | 'draw';
  reason: string;
  ranking: RankingRow[];
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;
  turn: number;
  maxTurns: number;
  current: FactionId;
  phase: 'player' | 'ai' | 'ended';
  status: 'playing' | 'ended';
  factions: Record<FactionId, Faction>;
  tiles: Tile[];
  castles: Castle[];
  armies: Army[];
  log: LogEntry[];
  pendingEvent: PendingEvent | null;
  seenEvents: string[];
  result: GameResult | null;
  stats: {
    battlesWon: number;
    battlesLost: number;
    castlesCaptured: number;
    unitsLost: number;
    goldEarned: number;
  };
  settings: { difficulty: Difficulty };
  createdAt: number;
  /** Última acción realizada, para animaciones y guardado. */
  lastAction: string;
}

export const SAVE_VERSION = 1;
export const MAP_COLS = 13;
export const MAP_ROWS = 9;
export const MAX_ARMY_UNITS = 8;
export const MAX_TURNS = 30;

export interface NewGameOptions {
  seed?: number;
  playerName?: string;
  difficulty?: Difficulty;
}

export function emptyUnits(): UnitStack[] {
  return [];
}

export function getCount(units: UnitStack[], type: UnitType): number {
  return units.find((u) => u.type === type)?.count ?? 0;
}

export function totalUnits(units: UnitStack[]): number {
  return units.reduce((sum, u) => sum + u.count, 0);
}

export function armyPower(units: UnitStack[], mode: 'attack' | 'defense', multipliers = 1): number {
  return units.reduce(
    (sum, u) => sum + u.count * (mode === 'attack' ? UNITS[u.type].atk : UNITS[u.type].def) * multipliers,
    0,
  );
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function factionLabel(state: GameState, id: FactionId | 'neutral'): string {
  if (id === 'neutral') return 'Guarnición neutral';
  return state.factions[id]?.name ?? id;
}
