import { createGame, endTurn, resolveEvent } from '../src/engine/game';
import { castlesOf, armiesOf } from '../src/engine/helpers';
import { FACTION_IDS, totalUnits } from '../src/engine/types';

const seed = Number(process.argv[2] ?? 1207);
const state = createGame({ seed, playerName: 'Simulación', difficulty: 'normal' });

let guard = 0;
while (state.status === 'playing' && guard++ < 80) {
  if (state.pendingEvent) {
    resolveEvent(state, state.pendingEvent.options[0].id);
    continue;
  }
  endTurn(state);
}

const lines: string[] = [];
lines.push(`Semilla ${seed} · turno ${state.turn} · estado ${state.status}`);
if (state.result) {
  lines.push(`Ganador: ${state.result.winner} · ${state.result.reason}`);
  for (const row of state.result.ranking) {
    lines.push(`  ${row.faction.padEnd(7)} castillos=${row.castles} puntuación=${row.score} ejércitos=${row.armies}`);
  }
}
for (const id of FACTION_IDS) {
  const f = state.factions[id];
  lines.push(
    `${id.padEnd(7)} vivo=${f.alive} castillos=${castlesOf(state, id).length} ejércitos=${armiesOf(state, id)
      .map((a) => `${totalUnits(a.units)}@${a.tile}`)
      .join(',')} oro=${f.gold} trigo=${f.food} madera=${f.wood}`,
  );
}
lines.push('--- Últimas crónicas ---');
for (const entry of state.log.slice(-25)) {
  lines.push(`T${entry.turn} [${entry.kind}] ${entry.faction ?? '-'}: ${entry.text}`);
}
console.log(lines.join('\n'));
