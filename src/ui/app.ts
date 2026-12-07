import {
  BUILDINGS,
  buildingCost,
  disbandArmy,
  getReachableForArmy,
  moveArmy,
  recruit,
  build,
  type ActionResult,
  type BuildingType,
} from '../engine/actions';
import { describeLosses, estimateCombat, terrainDefense, type CombatEstimate } from '../engine/combat';
import { checkGameEnd, getRanking } from '../engine/endgame';
import {
  armiesOf,
  armyAt,
  canAfford,
  castlesOf,
  incomeOf,
  threatWarning,
  unitPower,
} from '../engine/helpers';
import { createGame, endTurn, eventOptionCost, resolveEvent } from '../engine/game';
import { clearSave, deserialize, loadFromStorage, saveInfo, saveToStorage, serialize } from '../engine/save';
import { TERRAIN_LABEL, neighbors } from '../engine/hex';
import {
  MAX_ARMY_UNITS,
  UNITS,
  UNIT_TYPES,
  type CombatResult,
  type Difficulty,
  type FactionId,
  type GameState,
  type UnitStack,
  type UnitType,
  totalUnits,
} from '../engine/types';
import { soundEnabled, sfx, toggleSound } from './audio';
import { mapMarkup, tileTooltip } from './mapView';
import { escapeHtml, formatDate } from './util';

type Screen = 'menu' | 'game';
type MenuMode = 'main' | 'new' | 'help' | 'credits';
type Modal =
  | { type: 'help' }
  | { type: 'pause' }
  | { type: 'combat'; data: CombatResult }
  | { type: 'attack'; data: { armyId: string; tile: number } }
  | null;

const root = document.querySelector<HTMLDivElement>('#app')!;

let screen: Screen = 'menu';
let menuMode: MenuMode = 'main';
let state: GameState | null = null;
let selectedArmyId: string | null = null;
let selectedTile: number | null = null;
let reach = { reachable: [] as number[], attackable: [] as number[], cost: new Map<number, number>() };
let modal: Modal = null;
let resultDismissed = false;
let busy = false;
let mapZoom = 1;
let mapPanX = 0;
let mapPanY = 0;
let tooltipTile: number | null = null;
let drag: { x: number; y: number; panX: number; panY: number; moved: boolean } | null = null;
let suppressClick = false;
let toastTimer: number | null = null;

/* ------------------------------------------------------------------ */
/* Iconos                                                              */
/* ------------------------------------------------------------------ */

const ICONS = {
  gold: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="#d8b25e" stroke="#8a6420" stroke-width="1.5"/><circle cx="12" cy="12" r="5" fill="none" stroke="#f4dfa4" stroke-width="1.2"/><path d="M12 8v8M9.5 10.5c0-1 1-1.8 2.5-1.8s2.5.8 2.5 1.8-1 1.8-2.5 1.8-2.5.8-2.5 1.8 1 1.8 2.5 1.8 2.5-.8 2.5-1.8" fill="none" stroke="#6d4d12" stroke-width="1.1"/></svg>`,
  food: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V6" stroke="#c9a44f" stroke-width="2"/><path d="M12 8c-3 0-4-1.5-4-4 2.8 0 4 1.5 4 4Zm0 0c3 0 4-1.5 4-4-2.8 0-4 1.5-4 4Zm0 5c-3 0-4-1.5-4-4 2.8 0 4 1.5 4 4Zm0 0c3 0 4-1.5 4-4-2.8 0-4 1.5-4 4Z" fill="#d8b25e"/></svg>`,
  wood: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="7" rx="3" transform="rotate(-12 12 12)" fill="#8b5e34" stroke="#4d321c" stroke-width="1.3"/><ellipse cx="20" cy="10" rx="2.4" ry="1.6" fill="#c08a52" stroke="#4d321c" stroke-width="1"/><path d="M5 13.5c4-1 10-1 14 0" stroke="#5f3d22" stroke-width="1" fill="none"/></svg>`,
  castle: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V8h3v2h3V6h4v4h3V8h3v13H4Z" fill="#c9a45a" stroke="#5c431c" stroke-width="1.2"/><path d="M10 21v-6h4v6" fill="#1b1712"/></svg>`,
  crown: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 4.5 8l5 4L12 5l2.5 7 5-4L21 18H3Z" fill="#d8b25e" stroke="#7a5620" stroke-width="1.2"/><path d="M4 20h16" stroke="#7a5620" stroke-width="2"/></svg>`,
  scroll: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 0 2 2H8a2 2 0 0 1-2-2V4Z" fill="#d9c79a" stroke="#6d5a34" stroke-width="1.2"/><path d="M9 8h8M9 11h8M9 14h5" stroke="#6d5a34" stroke-width="1.2"/></svg>`,
  sword: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 3 10 13l-2-2L18 1l2 2Z" fill="#c9a45a" stroke="#5c431c" stroke-width="1"/><path d="m8 11-4 4 1 1-1 3 3-1 1 1 4-4" fill="#b9b2a4" stroke="#5c431c" stroke-width="1.2"/></svg>`,
};

function icon(name: keyof typeof ICONS): string {
  return `<span class="ico">${ICONS[name]}</span>`;
}

/* ------------------------------------------------------------------ */
/* Render principal                                                    */
/* ------------------------------------------------------------------ */

export function boot(): void {
  render();
  bindEvents();
}

function render(): void {
  if (screen === 'menu') {
    root.innerHTML = menuMarkup();
  } else if (state) {
    root.innerHTML = gameMarkup();
    applyMapTransform();
    if (state.pendingEvent) sfxOnceEvent();
  }
  if (state?.pendingEvent) {
    // El modal se pinta dentro del markup del juego.
  }
}

let lastEventSeen = '';

function sfxOnceEvent(): void {
  if (!state?.pendingEvent) return;
  if (lastEventSeen !== state.pendingEvent.id + state.turn) {
    lastEventSeen = state.pendingEvent.id + state.turn;
    sfx('event');
  }
}

/* ------------------------------------------------------------------ */
/* Menú                                                                */
/* ------------------------------------------------------------------ */

function menuMarkup(): string {
  if (menuMode === 'new') return newGameMarkup();
  if (menuMode === 'help') return helpPageMarkup();
  if (menuMode === 'credits') return creditsMarkup();

  const info = saveInfo();
  return `
    <div class="menu-screen">
      <div class="menu-grain"></div>
      <div class="menu-shield left"></div>
      <div class="menu-shield right"></div>
      <main class="menu-content">
        <div class="eyebrow">Crónica de los Siete Castillos</div>
        <div class="title-crown">${ICONS.crown}</div>
        <h1 class="game-title"><span>REINOS</span><span>EN GUERRA</span></h1>
        <p class="tagline">Siete castillos. Tres rivales. Una corona.</p>
        <p class="menu-intro">
          Dirige tu reino, recluta ejércitos, administra el trigo y conquista los castillos
          antes de que la guerra devore tus murallas.
        </p>
        <div class="menu-actions">
          ${
            info
              ? `<button class="btn btn-primary btn-large" data-action="continue-game">
                   <span class="btn-kicker">Continuar</span>
                   <span class="btn-main">${escapeHtml(info.name)} · Turno ${info.turn}</span>
                   <span class="btn-sub">${formatDate(info.savedAt)}</span>
                 </button>`
              : ''
          }
          <button class="btn ${info ? 'btn-secondary' : 'btn-primary btn-large'}" data-action="new-game">
            <span class="btn-kicker">${info ? 'Nueva guerra' : 'Comenzar'}</span>
            <span class="btn-main">Forjar un reino</span>
            <span class="btn-sub">Partida de 30 turnos · 4 reinos</span>
          </button>
          <div class="menu-row">
            <button class="btn btn-ghost" data-action="menu-help">Cómo jugar</button>
            <button class="btn btn-ghost" data-action="menu-credits">Créditos</button>
          </div>
        </div>
        <div class="menu-lore">
          <div><b>Jugador</b><span>Reino de Aldoria</span><i>La corona pesa, pero guía.</i></div>
          <div><b>Rival</b><span>Orden de Hierro</span><i>El acero no negocia.</i></div>
          <div><b>Rival</b><span>Liga del Cuervo</span><i>Todo tiene un precio.</i></div>
          <div><b>Rival</b><span>Bastión del Norte</span><i>La muralla no duerme.</i></div>
        </div>
      </main>
      <footer class="menu-footer">
        <span>v1.0 · Estrategia por turnos</span>
        <span>Funciona sin conexión · Guardado local</span>
      </footer>
    </div>`;
}

function newGameMarkup(): string {
  return `
    <div class="menu-screen alt">
      <main class="menu-content form-content">
        <div class="eyebrow">Prepara la guerra</div>
        <h1 class="sub-title">Forja tu reino</h1>
        <p class="menu-intro">Elige el nombre de tu corona, una semilla si quieres repetir un mapa y la dureza de tus rivales.</p>
        <form class="new-game-form" id="new-game-form">
          <label class="field">
            <span>Nombre del reino</span>
            <input id="kingdom-name" name="kingdom" maxlength="28" value="Reino de Aldoria" autocomplete="off" />
          </label>
          <label class="field">
            <span>Semilla del mapa <em>opcional</em></span>
            <input id="seed" name="seed" inputmode="numeric" placeholder="Ej. 1207" autocomplete="off" />
          </label>
          <fieldset class="difficulty-field">
            <legend>Dificultad</legend>
            <label class="diff-card">
              <input type="radio" name="difficulty" value="easy" />
              <span><b>Fácil</b><small>Las IAs atacan con más cautela y cometen errores.</small></span>
            </label>
            <label class="diff-card selected">
              <input type="radio" name="difficulty" value="normal" checked />
              <span><b>Normal</b><small>Rivales competentes, sin ventajas ocultas.</small></span>
            </label>
            <label class="diff-card">
              <input type="radio" name="difficulty" value="hard" />
              <span><b>Difícil</b><small>Las IAs buscan tu debilidad sin piedad.</small></span>
            </label>
          </fieldset>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary btn-large">Comenzar la guerra</button>
            <button type="button" class="btn btn-ghost" data-action="menu-back">Volver</button>
          </div>
        </form>
      </main>
    </div>`;
}

function helpPageMarkup(): string {
  return `
    <div class="menu-screen alt">
      <main class="menu-content help-content">
        <div class="eyebrow">Manual de campaña</div>
        <h1 class="sub-title">Cómo jugar</h1>
        ${helpBodyMarkup()}
        <button class="btn btn-primary" data-action="menu-back">Volver al menú</button>
      </main>
    </div>`;
}

function helpBodyMarkup(): string {
  return `
    <div class="help-grid">
      <section class="help-card">
        <h3>${icon('crown')} El objetivo</h3>
        <p>Controla los <b>7 castillos</b> o lidera la puntuación cuando termine el <b>turno 30</b>. Si pierdes todos tus castillos y ejércitos, la guerra acaba para ti.</p>
      </section>
      <section class="help-card">
        <h3>${icon('sword')} Mover y atacar</h3>
        <p>Selecciona un ejército tuyo. Los hexágonos <span class="gold-word">dorados</span> son movimientos posibles; los <span class="red-word">rojos</span> son ataques adyacentes. Atacar consume todo el movimiento del ejército.</p>
      </section>
      <section class="help-card">
        <h3>${icon('food')} Economía</h3>
        <p>Cada castillo produce oro, trigo y madera según su terreno. Las tropas consumen trigo cada turno: si falta, desertan. Los castillos sin ejército pueden ser capturados.</p>
      </section>
      <section class="help-card">
        <h3>${icon('castle')} Reclutar y construir</h3>
        <p>Cada castillo permite <b>un reclutamiento</b> y <b>una construcción</b> por turno. Murallas defienden, mercado da oro y granero da trigo.</p>
      </section>
      <section class="help-card wide">
        <h3>Composición del ejército</h3>
        <table class="unit-table">
          <thead><tr><th>Unidad</th><th>Coste</th><th>Ataque</th><th>Defensa</th><th>Mov.</th><th>Nota</th></tr></thead>
          <tbody>
            ${UNIT_TYPES.map((t) => {
              const u = UNITS[t];
              return `<tr><td><b>${u.name}</b></td><td>${u.cost.gold}o ${u.cost.food}t${u.cost.wood ? ` ${u.cost.wood}m` : ''}</td><td>${u.atk}</td><td>${u.def}</td><td>${u.mp}</td><td>${u.desc}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </section>
      <section class="help-card wide">
        <h3>Terreno y control</h3>
        <p>Bosques y colinas defienden mejor; montañas y ríos son intransitables. El dominio de un castillo (su hexágono y los seis vecinos) produce recursos. La <b>Corona de Hierro</b>, en el centro del mapa, da oro y trigo extra: es el premio estratégico de la partida.</p>
      </section>
      <section class="help-card wide">
        <h3>Atajos</h3>
        <p><kbd>Enter</kbd> termina el turno · <kbd>Esc</kbd> cierra ventanas o cancela la selección · Rueda del ratón y arrastre para explorar el mapa.</p>
      </section>
    </div>`;
}

function creditsMarkup(): string {
  return `
    <div class="menu-screen alt">
      <main class="menu-content help-content">
        <div class="eyebrow">Detrás de la corona</div>
        <h1 class="sub-title">Créditos</h1>
        <div class="credits-card">
          <p><b>REINOS EN GUERRA</b> es un juego de estrategia por turnos de alcance compacto: una partida completa, sistemas legibles y decisiones con consecuencias.</p>
          <p><b>Desarrollo y diseño técnico:</b> DeepSeek / OpenCode.</p>
          <p><b>Dirección de producto y revisión:</b> ChatGPT.</p>
          <p><b>Propiedad y decisión final:</b> Daniel.</p>
          <p class="muted">Mapa, interfaz y sonido generados por el propio juego. Sin recursos externos, sin conexión, sin cuentas.</p>
        </div>
        <button class="btn btn-primary" data-action="menu-back">Volver al menú</button>
      </main>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Pantalla de juego                                                   */
/* ------------------------------------------------------------------ */

function gameMarkup(): string {
  if (!state) return '';
  const player = state.factions.player;
  const income = incomeOf(state, 'player');
  const upkeep = armiesOf(state, 'player').reduce(
    (sum, a) => sum + a.units.reduce((s, u) => s + u.count * (u.type === 'cavalry' || u.type === 'siege' ? 2 : 1), 0),
    0,
  );
  const playerCastles = castlesOf(state, 'player').length;
  const threat = threatWarning(state);
  const turnLabel = state.status === 'ended' ? 'Guerra terminada' : `Turno ${state.turn} / ${state.maxTurns}`;

  return `
    <div class="game-shell ${state.status === 'ended' ? 'is-over' : ''}">
      <header class="topbar">
        <div class="brand-mini">
          <span class="mini-crown">${ICONS.crown}</span>
          <div><b>REINOS</b><span>EN GUERRA</span></div>
        </div>
        <div class="player-block" style="--faction:${player.color};--faction-light:${player.light}">
          <span class="banner-dot"></span>
          <div class="player-name">
            <b>${escapeHtml(player.name)}</b>
            <small>${player.motto}</small>
          </div>
        </div>
        <div class="resources">
          <div class="res-chip" title="Oro: se usa para reclutar y construir">${icon('gold')}<span><b>${player.gold}</b><small>+${income.gold}</small></span></div>
          <div class="res-chip" title="Trigo: mantenimiento de tropas y reclutamiento">${icon('food')}<span><b>${player.food}</b><small>+${income.food} · −${upkeep}</small></span></div>
          <div class="res-chip" title="Madera: asedio y construcciones">${icon('wood')}<span><b>${player.wood}</b><small>+${income.wood}</small></span></div>
          <div class="res-chip castles-chip" title="Castillos bajo tu corona">${icon('castle')}<span><b>${playerCastles}/7</b><small>castillos</small></span></div>
        </div>
        <div class="turn-chip">
          <small>${turnLabel}</small>
          <b>${state.phase === 'ai' ? 'Los reinos se mueven…' : state.status === 'ended' ? 'Fin' : 'Tu turno'}</b>
        </div>
        <nav class="top-actions">
          <button class="icon-btn" data-action="toggle-sound" title="${soundEnabled() ? 'Silenciar sonido' : 'Activar sonido'}" aria-label="Alternar sonido">${soundEnabled() ? '♪' : '✕'}</button>
          <button class="icon-btn" data-action="open-help" title="Cómo jugar" aria-label="Cómo jugar">?</button>
          <button class="icon-btn" data-action="open-pause" title="Menú de partida" aria-label="Menú de partida">☰</button>
        </nav>
      </header>

      <main class="game-main">
        <aside class="panel panel-left">
          <div class="panel-scroll">
            ${leftPanelMarkup()}
          </div>
        </aside>

        <section class="map-area" id="map-area">
          <div class="map-toolbar">
            <div class="map-title">${icon('scroll')} <span>Mapa de los Siete Castillos</span></div>
            <div class="zoom-controls">
              <button class="icon-btn small" data-action="zoom-out" aria-label="Alejar">−</button>
              <span id="zoom-label">${Math.round(mapZoom * 100)}%</span>
              <button class="icon-btn small" data-action="zoom-in" aria-label="Acercar">+</button>
              <button class="icon-btn small" data-action="zoom-reset" aria-label="Centrar mapa">⌂</button>
            </div>
          </div>
          <div class="map-frame">
            ${mapMarkup(state, {
              selectedArmyId,
              selectedTile,
              reachable: reach.reachable,
              attackable: reach.attackable,
            })}
            <div id="map-tooltip" class="map-tooltip hidden"></div>
            <div class="map-legend">
              <span><i class="swatch plains"></i>Llanura</span>
              <span><i class="swatch forest"></i>Bosque</span>
              <span><i class="swatch hills"></i>Colinas</span>
              <span><i class="swatch mountain"></i>Montaña</span>
              <span><i class="swatch water"></i>Río</span>
            </div>
            ${
              busy
                ? `<div class="map-busy"><div class="busy-sigil">${ICONS.crown}</div><b>Los reinos se mueven…</b><span>La crónica se escribirá al final del turno.</span></div>`
                : ''
            }
          </div>
          <div class="map-status">
            <span class="status-hint">${statusHint()}</span>
            <span class="status-keys"><kbd>Enter</kbd> fin de turno · <kbd>Esc</kbd> cancelar</span>
          </div>
          ${threat ? `<div class="threat-banner" role="status">${icon('sword')}<span>${escapeHtml(threat)}</span></div>` : ''}
        </section>

        <aside class="panel panel-right">
          <div class="panel-head">
            <h2>${icon('scroll')} Crónica</h2>
            <span class="turn-pill">T${state.turn}</span>
          </div>
          <div class="rank-mini">
            ${getRanking(state)
              .map(
                (r, i) => `<div class="rank-row ${r.faction === 'player' ? 'is-player' : ''}" style="--faction:${state!.factions[r.faction].color}">
                  <span class="rank-pos">${i + 1}</span>
                  <span class="rank-dot"></span>
                  <span class="rank-name">${escapeHtml(state!.factions[r.faction].name)}</span>
                  <span class="rank-castles">${r.castles}⌂</span>
                  <b>${r.score}</b>
                </div>`,
              )
              .join('')}
          </div>
          <div class="chronicle" id="chronicle">
            ${[...state.log]
              .reverse()
              .slice(0, 70)
              .map((entry) => {
                const f = entry.faction ? state!.factions[entry.faction] : null;
                return `<div class="log-entry kind-${entry.kind}">
                  <span class="log-turn">T${entry.turn}</span>
                  <span class="log-dot" style="background:${f ? f.color : '#8b7f68'}"></span>
                  <span class="log-text">${entry.kind === 'ai' ? '<em class="ai-tag">IA</em> ' : ''}${escapeHtml(entry.text)}</span>
                </div>`;
              })
              .join('')}
          </div>
          <div class="panel-foot">
            <button class="btn btn-ghost small-btn" data-action="save-now">Guardar</button>
            <span class="autosave-note">Autoguardado activo</span>
          </div>
        </aside>
      </main>

      <footer class="bottom-bar">
        <div class="objective-mini">
          ${icon('crown')}
          <div>
            <b>${objectiveText()}</b>
            <small>${objectiveSub()}</small>
          </div>
        </div>
        ${
          state.result
            ? `<button class="btn btn-secondary" data-action="show-result">Ver resultado</button>`
            : `<button class="btn btn-primary end-turn ${busy || state.pendingEvent ? 'is-disabled' : ''}" data-action="end-turn" ${busy || state.pendingEvent ? 'disabled' : ''}>
                <span>Fin del turno</span>
                <small>Enter · los tres reinos rivales actuarán</small>
              </button>`
        }
      </footer>
      ${modalMarkup()}
    </div>`;
}

function statusHint(): string {
  if (!state) return '';
  if (state.pendingEvent) return 'Un evento reclama tu decisión.';
  if (state.result) return 'La guerra ha terminado. Revisa el resultado final.';
  if (state.phase === 'ai') return 'Los reinos rivales están actuando…';
  const army = state.armies.find((a) => a.id === selectedArmyId);
  if (army) {
    if (army.mp <= 0) return 'Este ejército ya ha agotado su movimiento. Selecciona otro o termina el turno.';
    if (reach.attackable.length) return 'Hexágonos rojos: ataque. Dorados: movimiento. Elige un destino.';
    return 'Hexágonos dorados: destinos posibles. Haz clic para mover.';
  }
  return 'Selecciona un ejército o un castillo para ver sus opciones.';
}

function objectiveText(): string {
  if (!state) return '';
  const owned = castlesOf(state, 'player').length;
  return `Objetivo: ${owned}/7 castillos`;
}

function objectiveSub(): string {
  if (!state) return '';
  const crown = state.castles.find((c) => c.id === 'iron-crown');
  const owner = crown?.faction ? state.factions[crown.faction].name : 'guarnición neutral';
  return `Corona de Hierro: ${owner} · la guerra termina en el turno ${state.maxTurns}.`;
}

/* ------------------------------------------------------------------ */
/* Panel izquierdo                                                     */
/* ------------------------------------------------------------------ */

function leftPanelMarkup(): string {
  if (!state) return '';
  const army = state.armies.find((a) => a.id === selectedArmyId);
  const tile = selectedTile !== null ? state.tiles[selectedTile] : null;

  if (army) return armyPanelMarkup(army) + (tile ? castleActionsMarkup(tile.i) : '');
  if (tile) return tilePanelMarkup(tile.i);
  return overviewMarkup();
}

function companyLabel(count: number): string {
  return `${count} ${count === 1 ? 'compañía' : 'compañías'}`;
}

function unitRows(units: UnitStack[]): string {
  return UNIT_TYPES.filter((t) => units.some((u) => u.type === t))
    .map((t) => {
      const count = units.find((u) => u.type === t)!.count;
      return `<div class="unit-row"><span class="unit-glyph">${UNITS[t].short}</span><span>${UNITS[t].plural}</span><b>${count}</b></div>`;
    })
    .join('');
}

function armyPanelMarkup(army: NonNullable<GameState['armies'][number]>): string {
  if (!state) return '';
  const f = state.factions[army.faction];
  const mpPips = Array.from({ length: 3 }, (_, i) => `<i class="${i < army.mp ? 'on' : ''}"></i>`).join('');
  const tile = state.tiles[army.tile];
  const castle = state.castles.find((c) => c.tile === army.tile);
  const isPlayer = army.faction === 'player';
  const canActNow = isPlayer && state.current === 'player' && !state.pendingEvent && state.status === 'playing';

  return `
    <section class="card faction-card" style="--faction:${f.color};--faction-light:${f.light};--faction-dark:${f.dark}">
      <div class="card-eyebrow">${isPlayer ? 'Tu ejército' : 'Ejército rival'}</div>
      <div class="card-title"><span class="banner-dot"></span><h2>${escapeHtml(f.name)}</h2></div>
      <div class="army-meta">
        <span class="badge">${tile.q},${tile.r} · ${TERRAIN_LABEL[tile.terrain]}</span>
        <span class="badge">Fuerza ${Math.round(unitPower(army.units))}</span>
      </div>
      <div class="unit-list">${unitRows(army.units)}</div>
      <div class="mp-row"><span>Movimiento</span><span class="pips">${mpPips}</span><b>${army.mp}</b></div>
      ${castle && isPlayer && castle.faction === 'player' ? `<p class="hint-line">Acampado en ${escapeHtml(castle.name)}. Puedes reclutar o construir abajo.</p>` : ''}
      ${!isPlayer ? `<p class="hint-line">Selecciona un ejército tuyo adyacente para atacar.</p>` : ''}
      ${isPlayer && canActNow && army.mp > 0 ? `<p class="hint-line gold">Haz clic en un hexágono dorado para moverte o en uno rojo para atacar.</p>` : ''}
      ${isPlayer && canActNow && army.mp <= 0 ? `<p class="hint-line">Sin movimiento. Termina el turno o usa otro ejército.</p>` : ''}
      <div class="card-actions">
        <button class="btn btn-ghost small-btn" data-action="deselect">Cerrar ficha</button>
        ${isPlayer && canActNow ? `<button class="btn btn-ghost small-btn danger" data-action="disband" data-army="${army.id}">Licenciar</button>` : ''}
      </div>
    </section>`;
}

function tilePanelMarkup(tileIndex: number): string {
  if (!state) return '';
  const t = state.tiles[tileIndex];
  const castle = state.castles.find((c) => c.tile === tileIndex);
  const army = state.armies.find((a) => a.tile === tileIndex);
  const controller = state.castles.find((c) => c.faction && [c.tile, ...neighbors(state!.tiles, c.tile)].includes(tileIndex));

  return `
    <section class="card tile-card">
      <div class="card-eyebrow">Casilla ${t.q},${t.r}</div>
      <div class="card-title"><h2>${TERRAIN_LABEL[t.terrain]}</h2></div>
      ${castle ? castleSummaryMarkup(castle.id) : ''}
      ${army ? `<p class="hint-line">Hay ${companyLabel(army.units.reduce((s, u) => s + u.count, 0))} de ${escapeHtml(state.factions[army.faction].name)}.</p>` : ''}
      ${!castle && controller ? `<p class="hint-line">Dominio de ${escapeHtml(controller.name)}.</p>` : ''}
      ${!castle && !army ? '<p class="hint-line">Terreno libre. Muévete hasta aquí para preparar tu próxima ofensiva.</p>' : ''}
      ${castleActionsMarkup(tileIndex)}
    </section>`;
}

function castleSummaryMarkup(castleId: string): string {
  if (!state) return '';
  const castle = state.castles.find((c) => c.id === castleId);
  if (!castle) return '';
  const owner = castle.faction ? state.factions[castle.faction] : null;
  const income = incomeOf(state, castle.faction ?? 'player');
  return `
    <div class="castle-summary">
      <div class="castle-color" style="background:${owner ? owner.color : '#6f665a'}"></div>
      <div>
        <b>${escapeHtml(castle.name)}</b>
        <span>${owner ? escapeHtml(owner.name) : 'Neutral'}</span>
      </div>
    </div>
    <div class="stat-grid">
      <span>Murallas <b>${castle.walls}</b></span>
      <span>Mercado <b>${castle.market}</b></span>
      <span>Granero <b>${castle.granary}</b></span>
    </div>
    ${
      owner
        ? `<p class="hint-line">El castillo aporta recursos por su dominio. Este reino tiene ${income.castles} castillos.</p>`
        : `<p class="hint-line">Guarnición: ${companyLabel(castle.guards.reduce((s, u) => s + u.count, 0))}. Ataca desde una casilla adyacente.</p>`
    }`;
}

function castleActionsMarkup(tileIndex: number): string {
  if (!state) return '';
  const castle = state.castles.find((c) => c.tile === tileIndex);
  if (!castle || castle.faction !== 'player') return '';
  const canActNow = state.current === 'player' && !state.pendingEvent && state.status === 'playing';
  const army = armyAt(state, castle.tile);
  const space = !army || army.faction !== 'player' ? MAX_ARMY_UNITS : MAX_ARMY_UNITS - totalUnits(army.units);
  const income = incomeOf(state, 'player');
  const castleIncome = state.castles
    .filter((c) => c.faction === 'player')
    .map((c) => c.name)
    .includes(castle.name)
    ? income
    : null;

  return `
    <section class="card actions-card">
      <div class="card-eyebrow">${icon('castle')} ${escapeHtml(castle.name)}</div>
      <p class="muted small">Un reclutamiento y una construcción por turno. Espacio en el ejército: ${Math.max(0, space)}/${MAX_ARMY_UNITS}.</p>
      <h3>Reclutar</h3>
      <div class="recruit-grid">
        ${UNIT_TYPES.map((type) => {
          const u = UNITS[type];
          const cost = u.cost;
          const ok = canActNow && !castle.recruitedThisTurn && canAfford(state!.factions.player, cost) && space > 0;
          return `<button class="unit-btn ${ok ? '' : 'is-disabled'}" data-action="recruit" data-castle="${castle.id}" data-unit="${type}" ${ok ? '' : 'disabled'} title="${escapeHtml(u.desc)}">
            <span class="unit-glyph">${u.short}</span>
            <span class="unit-btn-main">${u.name}</span>
            <span class="unit-btn-cost">${u.cost.gold}o ${u.cost.food}t${u.cost.wood ? ` ${u.cost.wood}m` : ''}</span>
          </button>`;
        }).join('')}
      </div>
      <h3>Construir</h3>
      <div class="build-grid">
        ${(['walls', 'market', 'granary'] as BuildingType[]).map((type) => {
          const level = type === 'walls' ? castle.walls : type === 'market' ? castle.market : castle.granary;
          const cost = buildingCost(type, level);
          const maxed = level >= 2;
          const ok = canActNow && !castle.builtThisTurn && !maxed && canAfford(state!.factions.player, { ...cost, food: 0 });
          return `<button class="build-btn ${ok ? '' : 'is-disabled'}" data-action="build" data-castle="${castle.id}" data-building="${type}" ${ok ? '' : 'disabled'} title="${escapeHtml(BUILDINGS[type].desc)}">
            <span>${BUILDINGS[type].icon}</span>
            <span><b>${BUILDINGS[type].name}</b><small>Nivel ${level}/2 · ${cost.gold}o ${cost.wood}m</small></span>
          </button>`;
        }).join('')}
      </div>
      ${castle.recruitedThisTurn ? '<p class="hint-line">Este castillo ya reclutó este turno.</p>' : ''}
      ${castle.builtThisTurn ? '<p class="hint-line">Este castillo ya construyó este turno.</p>' : ''}
      ${!canActNow ? '<p class="hint-line">Espera a que vuelva a ser tu turno.</p>' : ''}
      ${castleIncome ? `<p class="hint-line muted">Ingresos totales del reino: +${castleIncome.gold} oro · +${castleIncome.food} trigo · +${castleIncome.wood} madera.</p>` : ''}
    </section>`;
}

function overviewMarkup(): string {
  if (!state) return '';
  const player = state.factions.player;
  const myCastles = castlesOf(state, 'player');
  const myArmies = armiesOf(state, 'player');
  return `
    <section class="card faction-card player-overview" style="--faction:${player.color};--faction-light:${player.light};--faction-dark:${player.dark}">
      <div class="card-eyebrow">Tu reino</div>
      <div class="card-title"><span class="banner-dot"></span><h2>${escapeHtml(player.name)}</h2></div>
      <p class="motto">“${escapeHtml(player.motto)}”</p>
      <div class="stat-grid big">
        <span>Castillos <b>${myCastles.length}/7</b></span>
        <span>Ejércitos <b>${myArmies.length}</b></span>
        <span>Fuerza <b>${Math.round(myArmies.reduce((s, a) => s + unitPower(a.units), 0))}</b></span>
      </div>
      <h3>Tus castillos</h3>
      <div class="list-links">
        ${myCastles
          .map(
            (c) => `<button class="list-link" data-tile="${c.tile}"><span class="dot" style="background:${player.color}"></span>${escapeHtml(c.name)}<small>${state!.tiles[c.tile].terrain}</small></button>`,
          )
          .join('') || '<p class="muted small">Sin castillos. La guerra pende de un hilo.</p>'}
      </div>
      <h3>Tus ejércitos</h3>
      <div class="list-links">
        ${myArmies
          .map((a) => {
            const t = state!.tiles[a.tile];
            return `<button class="list-link" data-select-army="${a.id}"><span class="dot" style="background:${player.color}"></span>${companyLabel(totalUnits(a.units))}<small>${t.q},${t.r} · ${a.mp} mov.</small></button>`;
          })
          .join('') || '<p class="muted small">No queda ningún ejército en pie.</p>'}
      </div>
      ${state.turn <= 2 ? `<div class="tip-box"><b>Primer turno</b><p>Selecciona tu ejército, ocupa el hexágono dorado y termina el turno. Recluta en Aldoria cuando tengas oro.</p></div>` : ''}
      <p class="hint-line muted">Haz clic en el mapa o en las listas para inspeccionar.</p>
    </section>`;
}

/* ------------------------------------------------------------------ */
/* Modales                                                             */
/* ------------------------------------------------------------------ */

function modalMarkup(): string {
  if (!state) return '';
  if (state.pendingEvent) return eventModalMarkup();
  if (modal?.type === 'attack') return attackModalMarkup(modal.data);
  if (modal?.type === 'combat') return combatModalMarkup(modal.data);
  if (state.result && !resultDismissed) return gameOverModalMarkup();
  if (modal?.type === 'help') return helpModalMarkup();
  if (modal?.type === 'pause') return pauseModalMarkup();
  return '';
}

function overlay(content: string, extra = ''): string {
  return `<div class="modal-overlay ${extra}" role="dialog" aria-modal="true"><div class="modal-card">${content}</div></div>`;
}

function eventModalMarkup(): string {
  if (!state?.pendingEvent) return '';
  const ev = state.pendingEvent;
  const player = state.factions.player;
  return overlay(`
    <div class="modal-head event-head">
      <div class="event-seal">${ICONS.crown}</div>
      <div class="modal-eyebrow">Evento de reino</div>
      <h2>${escapeHtml(ev.title)}</h2>
    </div>
    <p class="event-text">${escapeHtml(ev.text)}</p>
    <div class="event-resources">
      <span>${icon('gold')} ${player.gold}</span><span>${icon('food')} ${player.food}</span><span>${icon('wood')} ${player.wood}</span>
    </div>
    <div class="event-options">
      ${ev.options
        .map((opt) => {
          const cost = eventOptionCost(ev.id, opt.id);
          const affordable = (cost.gold ?? 0) <= player.gold && (cost.food ?? 0) <= player.food;
          return `<button class="event-option ${affordable ? '' : 'is-disabled'}" data-action="event-option" data-option="${opt.id}" ${affordable ? '' : 'disabled'}>
            <span class="event-option-label">${escapeHtml(opt.label)}</span>
            <span class="event-option-hint">${escapeHtml(opt.hint)}</span>
            ${cost.gold || cost.food ? `<span class="event-cost">${cost.gold ? `${cost.gold} oro` : ''}${cost.food ? `${cost.food} trigo` : ''}</span>` : ''}
          </button>`;
        })
        .join('')}
    </div>
    <p class="modal-note">Tu decisión se aplica de inmediato. No puedes cerrar este evento sin elegir.</p>
  `, 'event-overlay');
}

function attackModalMarkup(data: { armyId: string; tile: number }): string {
  if (!state) return '';
  const ctx = attackContext(state, data.armyId, data.tile);
  if (!ctx) return '';
  const targetName = ctx.castle
    ? ctx.castle.name
    : ctx.defenderFaction === 'neutral'
      ? 'Ejército enemigo'
      : state.factions[ctx.defenderFaction].name;
  const pct = Math.round(ctx.estimate.winChance * 100);
  const tone = ratingTone(ctx.estimate.rating);
  return overlay(`
    <div class="modal-head">
      <div class="modal-eyebrow">Antes de la batalla</div>
      <h2>${ctx.castle ? `¿Tomar ${escapeHtml(ctx.castle.name)}?` : '¿Presentar batalla?'}</h2>
      <p>${escapeHtml(state.factions[ctx.army.faction].name)} contra ${escapeHtml(targetName)}</p>
    </div>
    <div class="combat-summary">
      <div><small>Atacante</small><b>${ctx.mine}</b><span>${companyLabel(totalUnits(ctx.army.units))}</span></div>
      <div class="combat-vs">⚔</div>
      <div><small>Defensor</small><b>${ctx.theirs}</b><span>${companyLabel(totalUnits(ctx.defenderUnits))}</span></div>
    </div>
    <div class="estimate-band ${tone}">
      <b>${pct} %</b>
      <span>probabilidad estimada de victoria · ${ratingLabel(ctx.estimate.rating)}</span>
    </div>
    ${ctx.estimate.modifiers.length ? `<ul class="estimate-mods">${ctx.estimate.modifiers.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul>` : ''}
    <p class="modal-note">El ataque consume el movimiento restante. La estimación no garantiza el resultado: el combate se resuelve por rondas.</p>
    <div class="modal-actions">
      <button class="btn btn-primary" data-action="confirm-attack">Atacar</button>
      <button class="btn btn-ghost" data-action="cancel-attack">Cancelar</button>
    </div>
  `, 'attack-overlay');
}

function combatModalMarkup(result: CombatResult): string {
  const iWon = result.attackerFaction === 'player' && result.winner === 'attacker';
  const iLost = result.attackerFaction === 'player' && result.winner === 'defender';
  const attackerLosses = result.rounds.flatMap((r) => r.attackerLosses);
  const defenderLosses = result.rounds.flatMap((r) => r.defenderLosses);
  return overlay(`
    <div class="modal-head combat-head ${result.winner === 'attacker' ? 'victory-head' : 'defeat-head'}">
      <div class="modal-eyebrow">${result.castleCaptured ? 'Castillo capturado' : 'Batalla campal'}</div>
      <h2>${iWon ? 'Victoria' : iLost ? 'Derrota' : result.winner === 'attacker' ? 'El atacante vence' : 'La defensa resiste'}</h2>
      <p>${escapeHtml(result.attackerName)} vs ${escapeHtml(result.defenderName)}</p>
    </div>
    <div class="combat-summary">
      <div><small>Atacante</small><b>${result.attackerAfter}</b><span>de ${companyLabel(result.attackerBefore)}</span></div>
      <div class="combat-vs">⚔</div>
      <div><small>Defensor</small><b>${result.defenderAfter}</b><span>de ${companyLabel(result.defenderBefore)}</span></div>
    </div>
    <div class="combat-rounds">
      ${result.rounds
        .map(
          (r) => `<div class="combat-round">
            <span class="round-n">R${r.n}</span>
            <span class="loss-def">${describeLosses(r.defenderLosses)}</span>
            <span class="loss-sep">/</span>
            <span class="loss-atk">${describeLosses(r.attackerLosses)}</span>
          </div>`,
        )
        .join('')}
    </div>
    <div class="combat-totals">
      <span>Bajas atacante: <b>${describeLosses(attackerLosses)}</b></span>
      <span>Bajas defensor: <b>${describeLosses(defenderLosses)}</b></span>
    </div>
    ${result.castleCaptured ? `<p class="capture-note">${icon('crown')} El castillo ha cambiado de manos.</p>` : ''}
    <button class="btn btn-primary wide-btn" data-action="close-modal">Continuar</button>
  `, 'combat-overlay');
}

function gameOverModalMarkup(): string {
  if (!state?.result) return '';
  const r = state.result;
  const pWon = r.winner === 'player';
  const draw = r.winner === 'draw';
  const winnerName = r.winner === 'draw' ? 'Nadie' : state.factions[r.winner].name;
  return overlay(`
    <div class="modal-head gameover-head ${pWon ? 'victory-head' : draw ? '' : 'defeat-head'}">
      <div class="modal-eyebrow">Crónica final</div>
      <h2>${pWon ? '¡La corona es tuya!' : draw ? 'Empate en el trono' : 'El trono se ha perdido'}</h2>
      <p>${escapeHtml(r.reason)}</p>
    </div>
    <div class="final-ranking">
      ${r.ranking
        .map(
          (row, i) => `<div class="final-row ${row.faction === 'player' ? 'is-player' : ''}" style="--faction:${state!.factions[row.faction].color}">
            <span class="rank-pos">${i + 1}</span>
            <span class="rank-dot"></span>
            <span class="rank-name">${escapeHtml(state!.factions[row.faction].name)}</span>
            <span class="rank-castles">${row.castles} castillos</span>
            <b>${row.score}</b>
          </div>`,
        )
        .join('')}
    </div>
    <div class="final-stats">
      <span>Victorias en batalla <b>${state.stats.battlesWon}</b></span>
      <span>Castillos tomados <b>${state.stats.castlesCaptured}</b></span>
      <span>Compañías perdidas <b>${state.stats.unitsLost}</b></span>
      <span>Oro recaudado <b>${state.stats.goldEarned}</b></span>
    </div>
    <p class="final-winner">${pWon ? 'Has unificado los Siete Castillos.' : draw ? 'La guerra termina en tablas.' : `Vencedor: ${escapeHtml(winnerName)}.`}</p>
    <div class="modal-actions">
      <button class="btn btn-primary" data-action="new-game">Nueva partida</button>
      <button class="btn btn-ghost" data-action="menu-back">Volver al menú</button>
      <button class="btn btn-ghost" data-action="close-result">Ver el mapa</button>
    </div>
  `, 'gameover-overlay');
}

function helpModalMarkup(): string {
  return overlay(`
    <div class="modal-head"><div class="modal-eyebrow">Manual de campaña</div><h2>Cómo jugar</h2></div>
    <div class="modal-scroll">${helpBodyMarkup()}</div>
    <button class="btn btn-primary wide-btn" data-action="close-modal">Entendido</button>
  `);
}

function pauseModalMarkup(): string {
  return overlay(`
    <div class="modal-head"><div class="modal-eyebrow">Partida en curso</div><h2>MENÚ DE GUERRA</h2></div>
    <div class="pause-actions">
      <button class="btn btn-primary" data-action="close-modal">Continuar la partida</button>
      <button class="btn btn-secondary" data-action="save-now">Guardar ahora</button>
      <div class="pause-row">
        <button class="btn btn-ghost" data-action="export-save">Exportar partida</button>
        <label class="btn btn-ghost file-label">Importar partida<input type="file" id="import-file" accept=".json,application/json" /></label>
      </div>
      <button class="btn btn-ghost" data-action="open-help">Cómo jugar</button>
      <button class="btn btn-ghost" data-action="toggle-sound">${soundEnabled() ? 'Silenciar sonido' : 'Activar sonido'}</button>
      <button class="btn btn-ghost danger" data-action="abandon">Abandonar partida</button>
    </div>
    <p class="modal-note">El progreso se guarda automáticamente después de cada acción.</p>
  `);
}

/* ------------------------------------------------------------------ */
/* Acciones                                                            */
/* ------------------------------------------------------------------ */

function handleAction(action: string, el: HTMLElement): void {
  sfx('click');
  switch (action) {
    case 'new-game':
      if (screen === 'game' && state && state.status === 'playing') {
        modal = { type: 'pause' };
        render();
      } else {
        screen = 'menu';
        menuMode = 'new';
        render();
      }
      break;
    case 'menu-back':
      screen = 'menu';
      menuMode = 'main';
      modal = null;
      render();
      break;
    case 'menu-help':
      menuMode = 'help';
      render();
      break;
    case 'menu-credits':
      menuMode = 'credits';
      render();
      break;
    case 'continue-game': {
      const loaded = loadFromStorage();
      if (!loaded) {
        showToast('No se pudo cargar la partida guardada.', 'error');
        return;
      }
      state = loaded;
      screen = 'game';
      modal = null;
      selectedArmyId = null;
      selectedTile = null;
      reportMissingPlayerAssets();
      render();
      break;
    }
    case 'end-turn':
      doEndTurn();
      break;
    case 'save-now':
      autosave();
      showToast(`Partida guardada (turno ${state?.turn ?? 1}).`, 'ok');
      break;
    case 'export-save':
      exportSave();
      break;
    case 'open-help':
      if (!state?.pendingEvent) {
        modal = { type: 'help' };
        render();
      }
      break;
    case 'open-pause':
      if (!state?.pendingEvent) {
        modal = { type: 'pause' };
        render();
      }
      break;
    case 'close-modal':
      modal = null;
      if (state?.result) resultDismissed = false;
      render();
      break;
    case 'confirm-attack': {
      if (!state || modal?.type !== 'attack') return;
      const { armyId, tile } = modal.data;
      modal = null;
      const res = moveArmy(state, armyId, tile);
      handleMoveResult(res);
      break;
    }
    case 'cancel-attack':
      modal = null;
      render();
      break;
    case 'close-result':
      resultDismissed = true;
      render();
      break;
    case 'show-result':
      resultDismissed = false;
      render();
      break;
    case 'toggle-sound': {
      const on = toggleSound();
      showToast(on ? 'Sonido activado.' : 'Sonido silenciado.', 'info');
      render();
      break;
    }
    case 'zoom-in':
      mapZoom = Math.min(1.8, mapZoom + 0.12);
      applyMapTransform();
      break;
    case 'zoom-out':
      mapZoom = Math.max(0.62, mapZoom - 0.12);
      applyMapTransform();
      break;
    case 'zoom-reset':
      mapZoom = 1;
      mapPanX = 0;
      mapPanY = 0;
      applyMapTransform();
      break;
    case 'recruit': {
      if (!state) return;
      const castleId = el.dataset.castle!;
      const unit = el.dataset.unit as UnitType;
      const res = recruit(state, castleId, unit);
      if (res.ok) {
        sfx('recruit');
        const army = state.armies.find((a) => a.tile === state!.castles.find((c) => c.id === castleId)?.tile && a.faction === 'player');
        if (army) {
          selectedArmyId = army.id;
          selectedTile = army.tile;
        }
        recomputeReach();
        autosave();
        showToast(res.message, 'ok');
        render();
      } else {
        sfx('error');
        showToast(res.message, 'error');
      }
      break;
    }
    case 'build': {
      if (!state) return;
      const castleId = el.dataset.castle!;
      const building = el.dataset.building as BuildingType;
      const res = build(state, castleId, building);
      if (res.ok) {
        sfx('build');
        autosave();
        showToast(res.message, 'ok');
        render();
      } else {
        sfx('error');
        showToast(res.message, 'error');
      }
      break;
    }
    case 'disband': {
      if (!state) return;
      const res = disbandArmy(state, el.dataset.army!);
      if (res.ok) {
        selectedArmyId = null;
        reach = { reachable: [], attackable: [], cost: new Map() };
        autosave();
        showToast(res.message, 'ok');
        render();
      } else {
        showToast(res.message, 'error');
      }
      break;
    }
    case 'deselect':
      selectedArmyId = null;
      selectedTile = null;
      reach = { reachable: [], attackable: [], cost: new Map() };
      render();
      break;
    case 'event-option': {
      if (!state) return;
      const res = resolveEvent(state, el.dataset.option!);
      if (res.ok) {
        sfx('event');
        autosave();
        showToast(res.message, 'ok');
        render();
      } else {
        sfx('error');
        showToast(res.message, 'error');
      }
      break;
    }
    case 'abandon': {
      if (!window.confirm('¿Abandonar la partida actual? Se borrará el guardado.')) return;
      clearSave();
      state = null;
      screen = 'menu';
      menuMode = 'main';
      modal = null;
      selectedArmyId = null;
      selectedTile = null;
      render();
      break;
    }
    default:
      break;
  }
}

function doEndTurn(): void {
  if (!state || busy || state.pendingEvent || state.status === 'ended') return;
  busy = true;
  selectedArmyId = null;
  selectedTile = null;
  reach = { reachable: [], attackable: [], cost: new Map() };
  render();
  window.setTimeout(() => {
    if (!state) return;
    const res = endTurn(state);
    busy = false;
    if (res.ok) {
      if (state.status === 'ended' && state.result) {
        sfx(state.result.winner === 'player' ? 'victory' : state.result.winner === 'draw' ? 'turn' : 'defeat');
      } else {
        sfx('turn');
      }
      if (res.income) {
        const extra = res.income.deserters
          ? ` ${companyLabel(res.income.deserters)} ${res.income.deserters === 1 ? 'desertó' : 'desertaron'} por falta de trigo.`
          : '';
        showToast(`Turno ${state.turn}. +${res.income.gold} oro · +${res.income.food} trigo · +${res.income.wood} madera.${extra}`, res.income.deserters ? 'warn' : 'ok');
      }
      autosave();
    } else {
      sfx('error');
      showToast(res.message, 'error');
    }
    render();
  }, 420);
}

function handleTileClick(tileIndex: number): void {
  if (!state) return;
  if (busy) return;
  if (state.pendingEvent) {
    selectedTile = tileIndex;
    render();
    return;
  }
  const playerArmyHere = state.armies.find((a) => a.tile === tileIndex && a.faction === 'player');
  const selected = state.armies.find((a) => a.id === selectedArmyId);

  if (selected && selected.tile !== tileIndex && state.current === 'player') {
    if (reach.attackable.includes(tileIndex)) {
      modal = { type: 'attack', data: { armyId: selected.id, tile: tileIndex } };
      sfx('select');
      render();
      return;
    }
    if (reach.reachable.includes(tileIndex)) {
      const res = moveArmy(state, selected.id, tileIndex);
      handleMoveResult(res);
      return;
    }
  }

  if (playerArmyHere) {
    selectedArmyId = playerArmyHere.id;
    selectedTile = tileIndex;
    recomputeReach();
    sfx('select');
    render();
    return;
  }

  const enemyArmy = state.armies.find((a) => a.tile === tileIndex);
  const castle = state.castles.find((c) => c.tile === tileIndex);
  selectedTile = tileIndex;
  if (!enemyArmy && !castle) selectedArmyId = null;
  else if (enemyArmy && enemyArmy.faction !== 'player') selectedArmyId = null;
  else if (castle && castle.faction !== 'player') selectedArmyId = null;
  recomputeReach();
  sfx('select');
  render();
}

function handleMoveResult(res: ActionResult): void {
  if (!state) return;
  if (!res.ok) {
    sfx('error');
    showToast(res.message, 'error');
    return;
  }
  if (res.combat) {
    modal = { type: 'combat', data: res.combat };
    sfx(res.combat.winner === 'attacker' ? 'victory' : 'defeat');
    if (res.combat.castleCaptured) window.setTimeout(() => sfx('capture'), 350);
  } else {
    sfx(res.captured ? 'capture' : 'move');
    showToast(res.message, 'ok');
  }
  const stillThere = state.armies.find((a) => a.id === selectedArmyId);
  if (stillThere) {
    selectedTile = stillThere.tile;
    recomputeReach();
  } else {
    selectedArmyId = null;
    selectedTile = null;
    reach = { reachable: [], attackable: [], cost: new Map() };
  }
  autosave();
  render();
}

function recomputeReach(): void {
  if (!state || !selectedArmyId) {
    reach = { reachable: [], attackable: [], cost: new Map() };
    return;
  }
  const army = state.armies.find((a) => a.id === selectedArmyId);
  if (!army || army.faction !== 'player' || state.current !== 'player' || state.pendingEvent) {
    reach = { reachable: [], attackable: [], cost: new Map() };
    return;
  }
  reach = getReachableForArmy(state, selectedArmyId);
}

/* ------------------------------------------------------------------ */
/* Mapa: zoom, arrastre, tooltip                                       */
/* ------------------------------------------------------------------ */

function applyMapTransform(): void {
  const layer = document.getElementById('map-layer');
  if (layer) {
    layer.style.transformOrigin = 'center';
    layer.style.transformBox = 'fill-box';
    layer.style.transform = `translate(${mapPanX}px, ${mapPanY}px) scale(${mapZoom})`;
  }
  const label = document.getElementById('zoom-label');
  if (label) label.textContent = `${Math.round(mapZoom * 100)}%`;
}

function attackContext(state: GameState, armyId: string, tileIndex: number) {
  const army = state.armies.find((a) => a.id === armyId);
  if (!army) return null;
  const defenderArmy = state.armies.find((a) => a.tile === tileIndex && a.faction !== army.faction);
  const castle = state.castles.find((c) => c.tile === tileIndex);
  const defenderUnits = defenderArmy ? defenderArmy.units : castle?.guards ?? [];
  if (!defenderUnits.length) return null;
  const defenderFaction: FactionId | 'neutral' = defenderArmy ? defenderArmy.faction : castle?.faction ?? 'neutral';
  const estimate = estimateCombat(
    state,
    army.units,
    defenderUnits,
    army.faction,
    defenderFaction,
    tileIndex,
    castle ?? null,
  );
  const defMult = castle ? terrainDefense(state.tiles[tileIndex], castle) : 1;
  return {
    army,
    castle,
    defenderUnits,
    defenderFaction,
    estimate,
    mine: Math.round(unitPower(army.units)),
    theirs: Math.round(unitPower(defenderUnits) * defMult),
  };
}

function ratingLabel(rating: CombatEstimate['rating']): string {
  switch (rating) {
    case 'clear':
      return 'Victoria clara';
    case 'favorable':
      return 'Ligera ventaja';
    case 'even':
      return 'Duelo incierto';
    case 'risky':
      return 'Arriesgado';
    default:
      return 'Muy desfavorable';
  }
}

function ratingTone(rating: CombatEstimate['rating']): 'good' | 'even' | 'bad' {
  if (rating === 'clear' || rating === 'favorable') return 'good';
  if (rating === 'even') return 'even';
  return 'bad';
}

function previewAttack(state: GameState, armyId: string, tile: number): string {
  if (!reach.attackable.includes(tile)) return '';
  const ctx = attackContext(state, armyId, tile);
  if (!ctx) return '';
  const pct = Math.round(ctx.estimate.winChance * 100);
  const tone = ratingTone(ctx.estimate.rating);
  const mods = ctx.estimate.modifiers
    .slice(0, 3)
    .map((m) => `<li>${escapeHtml(m)}</li>`)
    .join('');
  return `<div class="tt-preview">
    <span>Fuerza ${ctx.mine} vs ${ctx.theirs} · ${pct} % victoria</span>
    <b class="${tone}">${ratingLabel(ctx.estimate.rating)}</b>
    ${mods ? `<ul class="tt-mods">${mods}</ul>` : ''}
  </div>`;
}

function bindEvents(): void {
  root.addEventListener('click', (e) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const target = e.target as HTMLElement;
    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (actionEl) {
      e.preventDefault();
      handleAction(actionEl.dataset.action!, actionEl);
      return;
    }
    const armyBtn = target.closest<HTMLElement>('[data-select-army]');
    if (armyBtn) {
      e.preventDefault();
      const id = armyBtn.dataset.selectArmy!;
      const army = state?.armies.find((a) => a.id === id);
      if (army) {
        selectedArmyId = id;
        selectedTile = army.tile;
        recomputeReach();
        sfx('select');
        render();
      }
      return;
    }
    const tileEl = target.closest<HTMLElement>('[data-tile]');
    if (tileEl && screen === 'game') {
      handleTileClick(Number(tileEl.dataset.tile));
    }
  });

  root.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    if (form.id !== 'new-game-form') return;
    e.preventDefault();
    const data = new FormData(form);
    const name = String(data.get('kingdom') ?? '').trim();
    const seedRaw = String(data.get('seed') ?? '').trim();
    const seed = seedRaw ? Math.abs(parseInt(seedRaw, 10)) || undefined : undefined;
    const difficulty = (String(data.get('difficulty') ?? 'normal') as Difficulty) ?? 'normal';
    startNewGame(name, seed, difficulty);
  });

  root.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (input.id === 'import-file') {
      const file = input.files?.[0];
      if (!file) return;
      void importSave(file);
    }
    if (input.name === 'difficulty') {
      document.querySelectorAll('.diff-card').forEach((el) => el.classList.remove('selected'));
      input.closest('.diff-card')?.classList.add('selected');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (screen !== 'game') return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Enter') {
      if (!modal && !state?.pendingEvent && !state?.result) {
        e.preventDefault();
        doEndTurn();
      }
    } else if (e.key === 'Escape') {
      if (state?.pendingEvent) return;
      if (modal) {
        modal = null;
        if (state?.result) resultDismissed = false;
        render();
      } else {
        selectedArmyId = null;
        selectedTile = null;
        reach = { reachable: [], attackable: [], cost: new Map() };
        render();
      }
    }
  });

  const mapArea = () => document.getElementById('map-area');
  root.addEventListener('pointerdown', (e) => {
    const area = mapArea();
    if (!area || !(e.target as HTMLElement).closest('#map-svg')) return;
    drag = { x: e.clientX, y: e.clientY, panX: mapPanX, panY: mapPanY, moved: false };
  });
  root.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) {
        mapPanX = drag.panX + dx;
        mapPanY = drag.panY + dy;
        applyMapTransform();
      }
      return;
    }
    const tileEl = (e.target as HTMLElement).closest<HTMLElement>('[data-tile]');
    if (!tileEl || !state) {
      hideTooltip();
      return;
    }
    const index = Number(tileEl.dataset.tile);
    if (index !== tooltipTile) {
      tooltipTile = index;
      const tip = document.getElementById('map-tooltip');
      if (tip) {
        tip.innerHTML = tileTooltip(state, index) + previewAttack(state, selectedArmyId ?? '', index);
        const cost = reach.cost.get(index);
        if (cost !== undefined) tip.innerHTML += `<div class="tt-cost">Coste de movimiento: ${cost}</div>`;
        tip.classList.remove('hidden');
      }
    }
    positionTooltip(e);
  });
  root.addEventListener('pointerup', () => {
    if (drag?.moved) suppressClick = true;
    drag = null;
  });
  root.addEventListener('pointerleave', () => hideTooltip());
  root.addEventListener(
    'wheel',
    (e) => {
      if (!(e.target as HTMLElement).closest('#map-svg')) return;
      e.preventDefault();
      mapZoom = Math.max(0.62, Math.min(1.8, mapZoom + (e.deltaY < 0 ? 0.08 : -0.08)));
      applyMapTransform();
    },
    { passive: false },
  );
}

function positionTooltip(e: PointerEvent): void {
  const tip = document.getElementById('map-tooltip');
  if (!tip) return;
  const padding = 16;
  const width = tip.offsetWidth || 260;
  const height = tip.offsetHeight || 120;
  let x = e.clientX + 16;
  let y = e.clientY + 16;
  if (x + width > window.innerWidth - padding) x = e.clientX - width - 16;
  if (y + height > window.innerHeight - padding) y = e.clientY - height - 16;
  tip.style.left = `${Math.max(padding, x)}px`;
  tip.style.top = `${Math.max(padding, y)}px`;
}

function hideTooltip(): void {
  tooltipTile = null;
  document.getElementById('map-tooltip')?.classList.add('hidden');
}

/* ------------------------------------------------------------------ */
/* Partida: inicio, guardado, importación                              */
/* ------------------------------------------------------------------ */

function startNewGame(name: string, seed: number | undefined, difficulty: Difficulty): void {
  state = createGame({ playerName: name, seed, difficulty });
  screen = 'game';
  menuMode = 'main';
  modal = null;
  resultDismissed = false;
  mapZoom = 1;
  mapPanX = 0;
  mapPanY = 0;
  selectedArmyId = state.armies.find((a) => a.faction === 'player')?.id ?? null;
  selectedTile = selectedArmyId ? state.armies.find((a) => a.id === selectedArmyId)!.tile : null;
  recomputeReach();
  autosave();
  sfx('event');
  showToast(`La guerra comienza. Semilla ${state.seed}.`, 'ok');
  render();
}

function autosave(): void {
  if (!state) return;
  saveToStorage(state);
}

function exportSave(): void {
  if (!state) return;
  try {
    const blob = new Blob([serialize(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reinos-en-guerra-turno-${state.turn}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Partida exportada.', 'ok');
  } catch {
    showToast('No se pudo exportar la partida.', 'error');
  }
}

async function importSave(file: File): Promise<void> {
  try {
    const text = await file.text();
    const loaded = deserialize(text);
    state = loaded;
    screen = 'game';
    modal = null;
    resultDismissed = false;
    selectedArmyId = null;
    selectedTile = null;
    reach = { reachable: [], attackable: [], cost: new Map() };
    autosave();
    render();
    showToast('Partida importada correctamente.', 'ok');
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Archivo de partida no válido.', 'error');
  }
}

function reportMissingPlayerAssets(): void {
  if (!state) return;
  if (state.status === 'playing' && !castlesOf(state, 'player').length && !armiesOf(state, 'player').length) {
    checkGameEnd(state);
  }
}

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */

export function showToast(text: string, kind: 'ok' | 'error' | 'info' | 'warn' = 'info'): void {
  const existing = document.getElementById('toast');
  existing?.remove();
  const el = document.createElement('div');
  el.id = 'toast';
  el.className = `toast toast-${kind}`;
  el.textContent = text;
  document.body.appendChild(el);
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.add('toast-out');
    window.setTimeout(() => el.remove(), 350);
  }, 3200);
}
