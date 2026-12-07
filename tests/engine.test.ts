import { describe, expect, it } from 'vitest';
import { build, getReachableForArmy, moveArmy, recruit } from '../src/engine/actions';
import { runAITurn } from '../src/engine/ai';
import { estimateCombat, simulateCombat } from '../src/engine/combat';
import { checkGameEnd } from '../src/engine/endgame';
import { castleAt, castlesOf } from '../src/engine/helpers';
import { neighbors } from '../src/engine/hex';
import { EVENTS, eventView } from '../src/engine/events';
import { maybeTriggerEvent, createGame, endTurn, eventOptionCost, resolveEvent } from '../src/engine/game';
import { generateTerrain } from '../src/engine/map';
import { deserialize, serialize } from '../src/engine/save';
import { Rng } from '../src/engine/rng';
import { beginFactionTurn, threatWarning } from '../src/engine/helpers';
import { totalUnits } from '../src/engine/types';

function newGame(seed = 1207) {
  return createGame({ seed, playerName: 'Reino de Prueba', difficulty: 'normal' });
}

describe('RNG', () => {
  it('es determinista para la misma semilla', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(new Set(seqA).size).toBeGreaterThan(15);
  });
});

describe('Mapa', () => {
  it('genera 117 casillas y 7 castillos sobre terreno transitable', () => {
    const { tiles, castles } = generateTerrain(1207);
    expect(tiles).toHaveLength(117);
    expect(castles).toHaveLength(7);
    for (const castle of castles) {
      const t = tiles[castle.tile];
      expect(['plains', 'forest', 'hills']).toContain(t.terrain);
      expect(t.castle).toBe(castle.id);
    }
  });

  it('es determinista y conecta las capitales', () => {
    const a = generateTerrain(99);
    const b = generateTerrain(99);
    expect(a.tiles.map((t) => t.terrain)).toEqual(b.tiles.map((t) => t.terrain));
    // La capital del jugador debe tener al menos 3 vecinos transitables.
    const capital = a.castles.find((c) => c.id === 'aldoria')!;
    const passable = neighbors(a.tiles, capital.tile).filter((i) => !['mountain', 'water'].includes(a.tiles[i].terrain));
    expect(passable.length).toBeGreaterThanOrEqual(3);
  });

  it('coloca castillos neutrales con guarnición', () => {
    const { castles } = generateTerrain(7);
    const neutral = castles.filter((c) => c.faction === null);
    expect(neutral).toHaveLength(3);
    expect(neutral.every((c) => c.guards.length > 0)).toBe(true);
  });
});

describe('Juego nuevo', () => {
  it('crea cuatro reinos, cuatro ejércitos y recursos iniciales', () => {
    const state = newGame();
    expect(state.turn).toBe(1);
    expect(state.status).toBe('playing');
    expect(state.armies).toHaveLength(4);
    expect(state.factions.player.name).toBe('Reino de Prueba');
    expect(state.factions.player.gold).toBeGreaterThan(60);
    expect(state.factions.player.food).toBeGreaterThan(30);
    expect(state.castles).toHaveLength(7);
    expect(state.tiles).toHaveLength(117);
  });

  it('misma semilla produce el mismo mapa', () => {
    const a = newGame(55);
    const b = newGame(55);
    expect(a.tiles.map((t) => t.terrain)).toEqual(b.tiles.map((t) => t.terrain));
    expect(a.castles.map((c) => c.tile)).toEqual(b.castles.map((c) => c.tile));
    expect(a.armies.map((x) => x.tile)).toEqual(b.armies.map((x) => x.tile));
  });
});

describe('Economía', () => {
  it('cobra mantenimiento y hace desertar si falta trigo', () => {
    const state = newGame();
    const playerArmy = state.armies.find((a) => a.faction === 'player')!;
    playerArmy.units = [
      { type: 'infantry', count: 6 },
      { type: 'cavalry', count: 2 },
    ];
    state.factions.player.food = 0;
    const before = totalUnits(playerArmy.units);
    const summary = beginFactionTurn(state, 'player');
    expect(summary.deserters).toBeGreaterThan(0);
    expect(state.factions.player.food).toBe(0);
    expect(totalUnits(state.armies.find((a) => a.id === playerArmy.id)?.units ?? [])).toBeLessThan(before);
  });

  it('produce ingresos de los castillos controlados', () => {
    const state = newGame();
    const goldBefore = state.factions.player.gold;
    const woodBefore = state.factions.player.wood;
    beginFactionTurn(state, 'player');
    expect(state.factions.player.gold).toBeGreaterThan(goldBefore);
    expect(state.factions.player.wood).toBeGreaterThan(woodBefore);
  });
});

describe('Movimiento y combate', () => {
  it('muestra destinos y mueve un ejército', () => {
    const state = newGame();
    const army = state.armies.find((a) => a.faction === 'player')!;
    const reach = getReachableForArmy(state, army.id);
    expect(reach.reachable.length).toBeGreaterThan(0);
    const destination = reach.reachable.find((i) => !castleAt(state, i));
    expect(destination).toBeDefined();
    const res = moveArmy(state, army.id, destination!);
    expect(res.ok).toBe(true);
    expect(army.tile).toBe(destination);
    expect(army.mp).toBeLessThan(2);
  });

  it('rechaza atacar a un enemigo no adyacente', () => {
    const state = newGame();
    const army = state.armies.find((a) => a.faction === 'player')!;
    const far = state.tiles.find((t) => Math.abs(t.i - army.tile) > 8 && !t.castle && !['mountain', 'water'].includes(t.terrain))!;
    const res = moveArmy(state, army.id, far.i);
    // Puede ser un movimiento válido si hay ruta; lo importante es que no haya combate.
    expect(res.combat).toBeUndefined();
  });

  it('resuelve un ataque adyacente y aplica bajas', () => {
    const state = newGame();
    const army = state.armies.find((a) => a.faction === 'player')!;
    army.units = [
      { type: 'infantry', count: 5 },
      { type: 'archers', count: 2 },
    ];
    army.mp = 2;
    const target = neighbors(state.tiles, army.tile).find((i) => !castleAt(state, i) && !['mountain', 'water'].includes(state.tiles[i].terrain))!;
    state.armies.push({
      id: 'enemy-test',
      faction: 'iron',
      tile: target,
      units: [{ type: 'infantry', count: 1 }],
      mp: 2,
      attacked: false,
    });
    const res = moveArmy(state, army.id, target);
    expect(res.ok).toBe(true);
    expect(res.combat).toBeDefined();
    expect(res.combat!.rounds.length).toBeGreaterThan(0);
    expect(state.factions.iron.alive).toBe(true);
  });

  it('simula combate con muros y terreno', () => {
    const state = newGame();
    const castle = state.castles.find((c) => c.id === 'iron-crown')!;
    const result = simulateCombat(
      state,
      [{ type: 'infantry', count: 5 }],
      castle.guards,
      'player',
      'neutral',
      castle.tile,
      castle,
    );
    expect(result.rounds.length).toBeGreaterThan(0);
    expect(result.attackerBefore).toBe(5);
    expect(result.defenderBefore).toBe(4);
  });

  it('estima la probabilidad de victoria sin consumir el RNG', () => {
    const state = newGame();
    const capital = state.castles.find((c) => c.id === 'aldoria')!;
    const rngBefore = state.rng;
    const strong = estimateCombat(
      state,
      [{ type: 'cavalry', count: 8 }],
      [{ type: 'infantry', count: 1 }],
      'player',
      'iron',
      capital.tile,
      null,
    );
    expect(strong.winChance).toBeGreaterThan(0.9);
    expect(strong.rating).toBe('clear');
    expect(state.rng).toBe(rngBefore);

    const crown = state.castles.find((c) => c.id === 'iron-crown')!;
    const weak = estimateCombat(
      state,
      [{ type: 'infantry', count: 1 }],
      crown.guards,
      'player',
      'neutral',
      crown.tile,
      crown,
    );
    expect(weak.winChance).toBeLessThan(0.5);
    expect(weak.modifiers.some((m) => m.includes('Murallas'))).toBe(true);

    const again = estimateCombat(
      state,
      [{ type: 'cavalry', count: 8 }],
      [{ type: 'infantry', count: 1 }],
      'player',
      'iron',
      capital.tile,
      null,
    );
    expect(again.winChance).toBe(strong.winChance);
    expect(again.attackerSurvivors).toBe(strong.attackerSurvivors);
  });
});

describe('Reclutamiento y construcción', () => {
  it('recluta una unidad y bloquea el segundo reclutamiento del turno', () => {
    const state = newGame();
    const capital = state.castles.find((c) => c.id === 'aldoria')!;
    const beforeGold = state.factions.player.gold;
    const beforeUnits = state.armies.find((a) => a.tile === capital.tile)!.units;
    const res = recruit(state, capital.id, 'infantry');
    expect(res.ok).toBe(true);
    expect(state.factions.player.gold).toBeLessThan(beforeGold);
    expect(totalUnits(beforeUnits)).toBe(4);
    const again = recruit(state, capital.id, 'infantry');
    expect(again.ok).toBe(false);
  });

  it('construye un mercado y sube su nivel', () => {
    const state = newGame();
    const capital = state.castles.find((c) => c.id === 'aldoria')!;
    const res = build(state, capital.id, 'market');
    expect(res.ok).toBe(true);
    expect(capital.market).toBe(1);
    expect(capital.builtThisTurn).toBe(true);
  });
});

describe('Captura y fin de partida', () => {
  it('captura un castillo neutral indefenso al entrar', () => {
    const state = newGame();
    const neutral = state.castles.find((c) => c.id === 'grey-ford')!;
    neutral.guards = [];
    const army = state.armies.find((a) => a.faction === 'player')!;
    const adjacent = neighbors(state.tiles, neutral.tile).find((i) => !['mountain', 'water'].includes(state.tiles[i].terrain))!;
    army.tile = adjacent;
    army.mp = 2;
    const res = moveArmy(state, army.id, neutral.tile);
    expect(res.ok).toBe(true);
    expect(neutral.faction).toBe('player');
  });

  it('ataca y captura un castillo enemigo defendido solo por guarnición', () => {
    const state = newGame();
    const target = state.castles.find((c) => c.id === 'red-bastion')!;
    target.guards = [{ type: 'infantry', count: 1 }];
    target.walls = 0;
    // Retiramos el ejército defensor para dejar solo la guarnición.
    state.armies = state.armies.filter((a) => a.tile !== target.tile);
    const army = state.armies.find((a) => a.faction === 'player')!;
    army.units = [
      { type: 'infantry', count: 6 },
      { type: 'cavalry', count: 2 },
    ];
    const adjacent = neighbors(state.tiles, target.tile).find((i) => !['mountain', 'water'].includes(state.tiles[i].terrain))!;
    army.tile = adjacent;
    army.mp = 2;
    const reach = getReachableForArmy(state, army.id);
    expect(reach.attackable).toContain(target.tile);
    const res = moveArmy(state, army.id, target.tile);
    expect(res.ok).toBe(true);
    expect(res.combat).toBeDefined();
    expect(target.faction).toBe('player');
  });

  it('la guarnición crece hasta el límite que marcan las murallas', () => {
    const state = newGame();
    const capital = state.castles.find((c) => c.id === 'aldoria')!;
    capital.walls = 2;
    capital.guards = [];
    beginFactionTurn(state, 'player');
    expect(totalUnits(capital.guards)).toBe(3);
  });

  it('avisa cuando un ejército rival amenaza la capital', () => {
    const state = newGame();
    const capital = state.castles.find((c) => c.id === 'aldoria')!;
    state.armies = state.armies.filter((a) => a.faction !== 'player');
    const adjacent = neighbors(state.tiles, capital.tile).find(
      (i) => !castleAt(state, i) && !['mountain', 'water'].includes(state.tiles[i].terrain),
    )!;
    state.armies.push({
      id: 'raid-test',
      faction: 'iron',
      tile: adjacent,
      units: [{ type: 'cavalry', count: 4 }],
      mp: 2,
      attacked: false,
    });
    const warning = threatWarning(state);
    expect(warning).toContain('Aldoria');
    expect(warning).toContain('Orden de Hierro');
  });

  it('declara victoria al controlar todos los castillos', () => {
    const state = newGame();
    for (const c of state.castles) c.faction = 'player';
    checkGameEnd(state);
    expect(state.status).toBe('ended');
    expect(state.result?.winner).toBe('player');
  });
});

describe('Guardado', () => {
  it('serializa y restaura el estado sin pérdida', () => {
    const state = newGame();
    state.factions.player.gold = 123;
    const raw = serialize(state);
    const loaded = deserialize(raw);
    expect(loaded.factions.player.gold).toBe(123);
    expect(loaded.tiles).toHaveLength(117);
    expect(loaded.castles).toHaveLength(7);
    expect(JSON.stringify(loaded.armies)).toBe(JSON.stringify(state.armies));
  });

  it('rechaza archivos que no son partidas', () => {
    expect(() => deserialize('{"game":"otro"}')).toThrow();
  });
});

describe('Eventos', () => {
  it('dispara un evento en el turno 3', () => {
    const state = newGame();
    state.turn = 3;
    maybeTriggerEvent(state);
    expect(state.pendingEvent).not.toBeNull();
    expect(state.seenEvents.length).toBeGreaterThan(0);
    expect(state.pendingEvent!.options.length).toBeGreaterThanOrEqual(2);
  });

  it('aplica la opción elegida y cierra el evento', () => {
    const state = newGame();
    state.turn = 3;
    state.pendingEvent = eventView(EVENTS.find((e) => e.id === 'harvest')!);
    const foodBefore = state.factions.player.food;
    const res = resolveEvent(state, 'food');
    expect(res.ok).toBe(true);
    expect(state.factions.player.food).toBe(foodBefore + 30);
    expect(state.pendingEvent).toBeNull();
  });

  it('no permite pagar un evento sin recursos', () => {
    const state = newGame();
    state.pendingEvent = eventView(EVENTS.find((e) => e.id === 'merchant')!);
    state.factions.player.gold = 0;
    const res = resolveEvent(state, 'buy');
    expect(res.ok).toBe(false);
    expect(state.pendingEvent).not.toBeNull();
  });
});

describe('IA y partida completa', () => {
  it('ejecuta un turno de IA sin errores', () => {
    const state = newGame();
    runAITurn(state, 'iron');
    expect(state.current).toBe('iron');
    expect(state.log.some((l) => l.kind === 'ai' && l.faction === 'iron')).toBe(true);
  });

  it('completa una partida de 30 turnos sin excepciones', () => {
    const state = newGame(2024);
    let guard = 0;
    while (state.status === 'playing' && guard++ < 80) {
      if (state.pendingEvent) {
        const ev = state.pendingEvent;
        const player = state.factions.player;
        const option =
          ev.options.find((o) => {
            const cost = eventOptionCost(ev.id, o.id);
            return (cost.gold ?? 0) <= player.gold && (cost.food ?? 0) <= player.food;
          }) ?? ev.options[0];
        const res = resolveEvent(state, option.id);
        expect(res.ok).toBe(true);
        continue;
      }
      endTurn(state);
    }
    expect(state.status).toBe('ended');
    expect(state.result).not.toBeNull();
    expect(state.result!.ranking).toHaveLength(4);
    expect(state.turn).toBeLessThanOrEqual(state.maxTurns + 1);
    expect(state.result!.ranking[0].score).toBeGreaterThan(0);
    expect(castlesOf(state, 'player').length + 1).toBeGreaterThan(0);
  });

  it('mantiene invariantes básicos tras varios turnos', () => {
    const state = newGame(777);
    for (let i = 0; i < 8 && state.status === 'playing'; i++) {
      if (state.pendingEvent) {
        const ev = state.pendingEvent;
        const player = state.factions.player;
        const option =
          ev.options.find((o) => {
            const cost = eventOptionCost(ev.id, o.id);
            return (cost.gold ?? 0) <= player.gold && (cost.food ?? 0) <= player.food;
          }) ?? ev.options[0];
        resolveEvent(state, option.id);
      } else {
        endTurn(state);
      }
      for (const army of state.armies) {
        expect(army.units.length).toBeGreaterThan(0);
        expect(army.tile).toBeGreaterThanOrEqual(0);
        expect(army.tile).toBeLessThan(117);
        expect(totalUnits(army.units)).toBeLessThanOrEqual(8);
      }
      for (const c of state.castles) {
        expect(c.tile).toBeGreaterThanOrEqual(0);
        expect(c.tile).toBeLessThan(117);
      }
    }
  });
});
