import { armiesOf, castlesOf, factionPower, log } from './helpers';
import { FACTION_IDS, type FactionId, type GameState, type RankingRow } from './types';

export function scoreFaction(state: GameState, faction: FactionId): RankingRow {
  const castles = castlesOf(state, faction).length;
  const f = state.factions[faction];
  const score =
    castles * 120 +
    factionPower(state, faction) * 2 +
    f.gold +
    Math.floor(f.food / 2) +
    Math.floor(f.wood / 2);
  return { faction, castles, score, armies: armiesOf(state, faction).length };
}

export function getRanking(state: GameState): RankingRow[] {
  return FACTION_IDS.map((id) => scoreFaction(state, id)).sort((a, b) => b.score - a.score);
}

export function gameOver(state: GameState, winner: FactionId | 'draw', reason: string): void {
  if (state.status === 'ended') return;
  state.status = 'ended';
  state.phase = 'ended';
  state.result = { winner, reason, ranking: getRanking(state) };
  const name = winner === 'draw' ? 'Nadie' : state.factions[winner].name;
  log(state, 'system', null, `Fin de la partida: ${name}. ${reason}`);
}

/** Comprueba eliminación, control total y derrota del jugador. */
export function checkGameEnd(state: GameState): boolean {
  if (state.status === 'ended') return true;

  for (const id of FACTION_IDS) {
    const f = state.factions[id];
    if (f.alive && castlesOf(state, id).length === 0 && armiesOf(state, id).length === 0) {
      f.alive = false;
      log(state, 'system', null, `${f.name} ha sido eliminado de la guerra.`);
    }
  }

  const alive = FACTION_IDS.filter((id) => state.factions[id].alive);
  const totalCastles = state.castles.length;

  const ownerAll = FACTION_IDS.find((id) => castlesOf(state, id).length === totalCastles);
  if (ownerAll) {
    gameOver(
      state,
      ownerAll,
      ownerAll === 'player'
        ? 'Has unificado todos los castillos bajo tu corona.'
        : `${state.factions[ownerAll].name} domina todos los castillos.`,
    );
    return true;
  }

  if (alive.length === 1 && alive[0] === 'player') {
    gameOver(state, 'player', 'Ningún rival puede disputarte el trono.');
    return true;
  }

  if (!state.factions.player.alive) {
    const ranking = getRanking(state).filter((r) => r.faction !== 'player');
    gameOver(
      state,
      ranking[0] ? ranking[0].faction : 'draw',
      'Tu reino ha caído: no quedan castillos ni ejércitos bajo tu bandera.',
    );
    return true;
  }

  return false;
}

export function finishByScore(state: GameState): void {
  const ranking = getRanking(state);
  const first = ranking[0];
  const second = ranking[1];
  if (second && second.score === first.score) {
    gameOver(state, 'draw', 'La guerra termina sin un vencedor claro: empate en la puntuación final.');
    return;
  }
  gameOver(
    state,
    first.faction,
    `La guerra termina tras ${state.maxTurns} turnos. ${state.factions[first.faction].name} lidera con ${first.score} puntos de gloria.`,
  );
}
