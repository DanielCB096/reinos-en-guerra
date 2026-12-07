import { runAITurn } from '../src/engine/ai';
import { eventOptionCost, createGame, endTurn, resolveEvent } from '../src/engine/game';
import { castlesOf } from '../src/engine/helpers';
import { CASTLE_SEEDS } from '../src/engine/map';
import type { GameState } from '../src/engine/types';

interface Row {
  seed: number;
  firstNeutral: number | null;
  firstNeutralOwner: string | null;
  capitalLost: number | null;
  neutralWallsHeld: number;
  turns: number;
}

function playSeed(seed: number): Row {
  const state: GameState = createGame({ seed, playerName: 'Bot', difficulty: 'normal' });
  const neutralIds = CASTLE_SEEDS.filter((c) => c.faction === null).map((c) => c.id);
  let firstNeutral: number | null = null;
  let firstNeutralOwner: string | null = null;
  let capitalLost: number | null = null;
  let neutralWallsHeld = 0;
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

    if (firstNeutral === null) {
      const taken = state.castles.find((c) => neutralIds.includes(c.id) && c.faction !== null);
      if (taken) {
        firstNeutral = state.turn;
        firstNeutralOwner = taken.faction;
      }
    }
    const capital = state.castles.find((c) => c.id === 'aldoria')!;
    if (capitalLost === null && capital.faction !== 'player') {
      capitalLost = state.turn;
    }
    neutralWallsHeld = state.castles.filter((c) => neutralIds.includes(c.id) && c.faction !== null && c.walls > 0).length;
  }
  return { seed, firstNeutral, firstNeutralOwner, capitalLost, neutralWallsHeld, turns: state.turn };
}

const seeds = Array.from({ length: 30 }, (_, i) => 1000 + i);
const rows = seeds.map(playSeed);
const firsts = rows.filter((r) => r.firstNeutral !== null).map((r) => r.firstNeutral!);
const owners: Record<string, number> = {};
for (const r of rows) owners[r.firstNeutralOwner ?? 'ninguno'] = (owners[r.firstNeutralOwner ?? 'ninguno'] ?? 0) + 1;
const playerCapitalLosses = rows.filter((r) => r.capitalLost !== null).length;
console.log(`Primera conquista neutral: media T${(firsts.reduce((a, b) => a + b, 0) / firsts.length).toFixed(1)}, min T${Math.min(...firsts)}, max T${Math.max(...firsts)}`);
console.log(`Quién toma el primer neutral: ${JSON.stringify(owners)}`);
console.log(`Capital del jugador perdida en ${playerCapitalLosses}/${rows.length} partidas`);
for (const r of rows) {
  console.log(
    `  semilla ${r.seed}: neutral T${r.firstNeutral ?? '-'} (${r.firstNeutralOwner ?? '-'}), capital T${r.capitalLost ?? '-'}, fin T${r.turns}, neutros con muros ${r.neutralWallsHeld}`,
  );
}
