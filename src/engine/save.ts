import { SAVE_VERSION, type GameState } from './types';

export const SAVE_KEY = 'reinos-en-guerra:save:v1';

export interface SaveEnvelope {
  game: 'reinos-en-guerra';
  version: number;
  savedAt: number;
  state: GameState;
}

export function serialize(state: GameState): string {
  const envelope: SaveEnvelope = {
    game: 'reinos-en-guerra',
    version: SAVE_VERSION,
    savedAt: Date.now(),
    state,
  };
  return JSON.stringify(envelope);
}

export function deserialize(raw: string): GameState {
  const data = JSON.parse(raw) as Partial<SaveEnvelope>;
  if (!data || data.game !== 'reinos-en-guerra') throw new Error('El archivo no es una partida de Reinos en Guerra.');
  if (typeof data.version !== 'number') throw new Error('Partida sin versión.');
  if (data.version > SAVE_VERSION) throw new Error('La partida pertenece a una versión más nueva del juego.');
  const state = data.state as GameState | undefined;
  if (!state || !Array.isArray(state.tiles) || !Array.isArray(state.castles) || !Array.isArray(state.armies)) {
    throw new Error('Partida incompleta o dañada.');
  }
  if (!state.factions || !state.factions.player) throw new Error('La partida no contiene reinos.');
  // Normalización defensiva para partidas guardadas antes de un cambio menor.
  state.pendingEvent ??= null;
  state.seenEvents ??= [];
  state.stats ??= { battlesWon: 0, battlesLost: 0, castlesCaptured: 0, unitsLost: 0, goldEarned: 0 };
  state.settings ??= { difficulty: 'normal' };
  state.log ??= [];
  return state;
}

export function saveToStorage(state: GameState): boolean {
  try {
    localStorage.setItem(SAVE_KEY, serialize(state));
    return true;
  } catch {
    return false;
  }
}

export function loadFromStorage(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return deserialize(raw);
  } catch {
    return null;
  }
}

export function hasSave(): boolean {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* sin almacenamiento disponible */
  }
}

export function saveInfo(): { turn: number; name: string; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveEnvelope;
    return {
      turn: data.state.turn,
      name: data.state.factions.player.name,
      savedAt: data.savedAt,
    };
  } catch {
    return null;
  }
}
