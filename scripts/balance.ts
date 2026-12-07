import { runAITurn } from '../src/engine/ai';
import { eventOptionCost, createGame, endTurn, resolveEvent } from '../src/engine/game';
import { castlesOf } from '../src/engine/helpers';
import { FACTION_IDS, totalUnits } from '../src/engine/types';

interface Outcome {
  seed: number;
  turns: number;
  winner: string;
  playerCastles: number;
  playerUnits: number;
  scores: Record<string, number>;
}

function playSeed(seed: number): Outcome {
  const state = createGame({ seed, playerName: 'Bot', difficulty: 'normal' });
  let guard = 0;
  while (state.status === 'playing' && guard++ < 80) {
    if (state.pendingEvent) {
      const player = state.factions.player;
      const option =
        state.pendingEvent.options.find((o) => {
          const cost = eventOptionCost(state.pendingEvent!.id, o.id);
          return (cost.gold ?? 0) <= player.gold && (cost.food ?? 0) <= player.food;
        }) ?? state.pendingEvent.options[0];
      resolveEvent(state, option.id);
      continue;
    }
    runAITurn(state, 'player');
    state.current = 'player';
    state.phase = 'player';
    endTurn(state);
  }
  const scores: Record<string, number> = {};
  for (const row of state.result?.ranking ?? []) scores[row.faction] = row.score;
  return {
    seed,
    turns: state.turn,
    winner: state.result?.winner ?? 'none',
    playerCastles: castlesOf(state, 'player').length,
    playerUnits: state.armies
      .filter((a) => a.faction === 'player')
      .reduce((sum, a) => sum + totalUnits(a.units), 0),
    scores,
  };
}

const seeds = Array.from({ length: 30 }, (_, i) => 1000 + i);
const outcomes = seeds.map(playSeed);
const wins = outcomes.filter((o) => o.winner === 'player').length;
const byWinner: Record<string, number> = {};
for (const o of outcomes) byWinner[o.winner] = (byWinner[o.winner] ?? 0) + 1;
const avgTurns = outcomes.reduce((s, o) => s + o.turns, 0) / outcomes.length;

console.log(`Partidas: ${outcomes.length}`);
console.log(`Victorias del jugador-bot: ${wins} (${((wins / outcomes.length) * 100).toFixed(0)}%)`);
console.log(`Reparto de victorias: ${JSON.stringify(byWinner)}`);
console.log(`Duración media: ${avgTurns.toFixed(1)} turnos`);
for (const o of outcomes.slice(0, 10)) {
  console.log(`  semilla ${o.seed}: ${o.winner} en T${o.turns}, castillos=${o.playerCastles}, tropas=${o.playerUnits}`);
}
const players = outcomes.filter((o) => o.scores.player !== undefined).map((o) => o.scores.player);
console.log(`Puntuación media del jugador: ${(players.reduce((a, b) => a + b, 0) / players.length).toFixed(0)}`);
console.log(`Facción viva: ${FACTION_IDS.map((id) => `${id}`).join(', ')}`);
