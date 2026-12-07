import { castleYield } from '../engine/map';
import { HEX_SIZE, HEX_WIDTH, TERRAIN_LABEL, hexCenter, hexPoints, neighbors } from '../engine/hex';
import { UNITS, type GameState, type UnitStack, type UnitType } from '../engine/types';
import { escapeHtml } from './util';

export interface MapViewOptions {
  selectedArmyId: string | null;
  selectedTile: number | null;
  reachable: number[];
  attackable: number[];
}

const COLS = 13;
const ROWS = 9;
const PAD = 34;

export function mapDimensions(): { width: number; height: number; viewBox: string } {
  const width = HEX_WIDTH * (COLS + 0.5) + PAD * 2;
  const height = HEX_SIZE * 1.5 * (ROWS - 1) + HEX_SIZE * 2 + PAD * 2 + 10;
  return { width, height, viewBox: `${-PAD} ${-PAD - HEX_SIZE / 2} ${width} ${height}` };
}

function terrainDecor(q: number, r: number, terrain: string): string {
  const c = hexCenter(q, r);
  const x = c.x;
  const y = c.y;
  switch (terrain) {
    case 'forest':
      return `
        <g class="decor forest" opacity="0.55">
          <path d="M ${x - 16} ${y + 12} L ${x - 9} ${y - 8} L ${x - 2} ${y + 12} Z" />
          <path d="M ${x + 3} ${y + 14} L ${x + 11} ${y - 12} L ${x + 19} ${y + 14} Z" />
          <path d="M ${x - 9} ${y - 8} L ${x - 9} ${y + 18} M ${x + 11} ${y - 12} L ${x + 11} ${y + 19}" stroke-width="2" />
        </g>`;
    case 'hills':
      return `
        <g class="decor hills" opacity="0.5">
          <path d="M ${x - 26} ${y + 10} Q ${x - 12} ${y - 16} ${x + 2} ${y + 10}" />
          <path d="M ${x - 4} ${y + 14} Q ${x + 10} ${y - 10} ${x + 24} ${y + 14}" />
        </g>`;
    case 'mountain':
      return `
        <g class="decor mountain" opacity="0.75">
          <path d="M ${x - 25} ${y + 14} L ${x - 7} ${y - 18} L ${x + 6} ${y + 1} L ${x + 14} ${y - 11} L ${x + 28} ${y + 14} Z" />
          <path d="M ${x - 12} ${y - 7} L ${x - 7} ${y - 18} L ${x - 2} ${y - 9}" stroke="#e8dfcf" stroke-width="2" fill="none" />
          <path d="M ${x + 10} ${y - 2} L ${x + 14} ${y - 11} L ${x + 18} ${y - 3}" stroke="#e8dfcf" stroke-width="2" fill="none" />
        </g>`;
    case 'water':
      return `
        <g class="decor water" opacity="0.7">
          <path d="M ${x - 24} ${y - 4} q 6 -5 12 0 t 12 0 t 12 0" />
          <path d="M ${x - 18} ${y + 8} q 6 -5 12 0 t 12 0 t 12 0" />
          <path d="M ${x - 24} ${y + 20} q 6 -5 12 0 t 12 0 t 12 0" />
        </g>`;
    default:
      return `
        <g class="decor plains" opacity="0.35">
          <path d="M ${x - 17} ${y + 14} l 2 -7 m 4 7 l 2 -6 m 12 7 l 2 -7 m 4 7 l 2 -6" />
        </g>`;
  }
}

function castleGlyph(
  x: number,
  y: number,
  color: string,
  dark: string,
  light: string,
  name: string,
  walls: number,
  capital: boolean,
  crown: boolean,
  tile: number,
): string {
  return `
    <g class="castle" data-tile="${tile}" transform="translate(${x} ${y - 2})">
      <ellipse cx="0" cy="27" rx="30" ry="9" fill="#000" opacity="0.25"/>
      <path d="M -19 20 L -19 -2 L -13 -2 L -13 -9 L -6 -9 L -6 -2 L 6 -2 L 6 -9 L 13 -9 L 13 -2 L 19 -2 L 19 20 Z"
        fill="${dark}" stroke="${light}" stroke-width="1.4"/>
      <path d="M -13 20 L -13 6 L 13 6 L 13 20 Z" fill="${color}" opacity="0.9"/>
      <path d="M -4 20 L -4 11 Q 0 7 4 11 L 4 20 Z" fill="#1b1712" opacity="0.85"/>
      <path d="M 0 -9 L 0 -28 L 17 -23 L 0 -18" fill="${color}" stroke="${light}" stroke-width="1.2"/>
      ${walls > 0 ? `<path d="M -24 14 L 24 14" stroke="${light}" stroke-width="3" opacity="0.9"/><text x="20" y="12" class="castle-badge">${walls}</text>` : ''}
      ${capital ? `<circle cx="-17" cy="-17" r="3" fill="#e8c56a"/>` : ''}
      ${crown ? `<text x="0" y="-30" text-anchor="middle" class="crown-mark">♛</text>` : ''}
      <text x="0" y="39" text-anchor="middle" class="castle-name">${escapeHtml(name)}</text>
    </g>`;
}

function armyGlyph(
  x: number,
  y: number,
  color: string,
  dark: string,
  light: string,
  count: number,
  dominant: UnitType | null,
  selected: boolean,
  tile: number,
): string {
  const icon = dominant ? UNITS[dominant].icon : '⚔';
  return `
    <g class="army-marker ${selected ? 'is-selected' : ''}" data-tile="${tile}" transform="translate(${x} ${y})">
      <path d="M 0 -18 L 17 -11 L 17 7 Q 17 21 0 27 Q -17 21 -17 7 L -17 -11 Z"
        fill="${color}" stroke="${selected ? '#ffe6a3' : light}" stroke-width="${selected ? 3 : 1.6}"/>
      <path d="M 0 -14 L 13 -9 L 13 6 Q 13 17 0 22 Q -13 17 -13 6 L -13 -9 Z" fill="${dark}" opacity="0.35"/>
      <text x="0" y="1" text-anchor="middle" class="army-count">${count}</text>
      <text x="0" y="14" text-anchor="middle" class="army-icon">${icon}</text>
    </g>`;
}

function dominantUnit(units: UnitStack[]): UnitType | null {
  let best: UnitType | null = null;
  let bestCount = 0;
  for (const u of units) {
    if (u.count > bestCount) {
      best = u.type;
      bestCount = u.count;
    }
  }
  return best;
}

export function mapMarkup(state: GameState, opts: MapViewOptions): string {
  const dims = mapDimensions();
  const reachable = new Set(opts.reachable);
  const attackable = new Set(opts.attackable);
  const ownerTint = new Map<number, string>();
  const ownerColor = new Map<number, string>();

  for (const castle of state.castles) {
    const faction = castle.faction ? state.factions[castle.faction] : null;
    const color = faction ? faction.color : '#7d7466';
    for (const idx of [castle.tile, ...neighbors(state.tiles, castle.tile)]) {
      ownerTint.set(idx, color);
      ownerColor.set(idx, faction ? faction.light : '#9d9385');
    }
  }

  const hexes = state.tiles
    .map((t) => {
      const c = hexCenter(t.q, t.r);
      const cls = [
        'hex',
        `terrain-${t.terrain}`,
        opts.selectedTile === t.i ? 'is-selected' : '',
        reachable.has(t.i) ? 'is-reachable' : '',
        attackable.has(t.i) ? 'is-attackable' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const tint = ownerTint.get(t.i);
      return `
        <g class="${cls}" data-tile="${t.i}">
          <polygon class="hex-fill" points="${hexPoints(t.q, t.r)}"></polygon>
          ${tint ? `<polygon class="hex-owner" points="${hexPoints(t.q, t.r)}" fill="${tint}" opacity="0.20"></polygon>` : ''}
          <polygon class="hex-edge" points="${hexPoints(t.q, t.r, HEX_SIZE - 2)}"></polygon>
          ${terrainDecor(t.q, t.r, t.terrain)}
        </g>`;
    })
    .join('');

  const castles = state.castles
    .map((castle) => {
      const t = state.tiles[castle.tile];
      const c = hexCenter(t.q, t.r);
      const faction = castle.faction ? state.factions[castle.faction] : null;
      return castleGlyph(
        c.x,
        c.y,
        faction ? faction.color : '#6f665a',
        faction ? faction.dark : '#3d382f',
        faction ? faction.light : '#b2a893',
        castle.name,
        castle.walls,
        castle.capital,
        castle.id === 'iron-crown',
        castle.tile,
      );
    })
    .join('');

  const armies = state.armies
    .map((army) => {
      const t = state.tiles[army.tile];
      const c = hexCenter(t.q, t.r);
      const castle = state.castles.some((k) => k.tile === army.tile);
      const f = state.factions[army.faction];
      return armyGlyph(
        c.x + (castle ? 22 : 0),
        c.y + (castle ? -25 : 0),
        f.color,
        f.dark,
        f.light,
        army.units.reduce((sum, u) => sum + u.count, 0),
        dominantUnit(army.units),
        opts.selectedArmyId === army.id,
        army.tile,
      );
    })
    .join('');

  const objectives = state.castles
    .filter((c) => c.id === 'iron-crown')
    .map((c) => {
      const t = state.tiles[c.tile];
      const center = hexCenter(t.q, t.r);
      return `<g class="objective-ring" transform="translate(${center.x} ${center.y})"><circle r="39" fill="none" stroke="#e0b85e" stroke-width="1.5" stroke-dasharray="4 6"/></g>`;
    })
    .join('');

  return `
    <svg id="map-svg" viewBox="${dims.viewBox}" role="img" aria-label="Mapa de los Siete Castillos">
      <defs>
        <radialGradient id="mapGlow" cx="50%" cy="45%" r="70%">
          <stop offset="0%" stop-color="#3a4a3b" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="#121714" stop-opacity="1"/>
        </radialGradient>
        <filter id="armyShadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity="0.55"/>
        </filter>
      </defs>
      <rect x="-2000" y="-2000" width="6000" height="6000" fill="url(#mapGlow)"/>
      <g id="map-layer">
        <g class="hexes">${hexes}</g>
        ${objectives}
        <g class="castles">${castles}</g>
        <g class="armies" filter="url(#armyShadow)">${armies}</g>
      </g>
    </svg>`;
}

export function tileTooltip(state: GameState, tileIndex: number): string {
  const t = state.tiles[tileIndex];
  if (!t) return '';
  const castle = state.castles.find((c) => c.tile === tileIndex);
  const army = state.armies.find((a) => a.tile === tileIndex);
  const parts: string[] = [];
  parts.push(`<div class="tt-title">${TERRAIN_LABEL[t.terrain]} <span>· ${t.q},${t.r}</span></div>`);

  if (castle) {
    const owner = castle.faction ? state.factions[castle.faction] : null;
    const y = castleYield(state.tiles, castle);
    parts.push(
      `<div class="tt-row"><b>${escapeHtml(castle.name)}</b> ${
        owner ? `<span style="color:${owner.light}">${escapeHtml(owner.name)}</span>` : '<span class="muted">Neutral</span>'
      }</div>`,
      `<div class="tt-row">+${y.gold} oro · +${y.food} trigo · +${y.wood} madera</div>`,
      `<div class="tt-row">Murallas ${castle.walls}/2 · Mercado ${castle.market}/2 · Granero ${castle.granary}/2</div>`,
    );
    if (castle.guards.length) {
      parts.push(`<div class="tt-row tt-guards">Guarnición: ${armyText(castle.guards)}</div>`);
    }
  }

  if (army) {
    const f = state.factions[army.faction];
    parts.push(
      `<div class="tt-row tt-army" style="border-color:${f.color}"><span style="color:${f.light}">${escapeHtml(f.name)}</span> · ${armyText(army.units)}</div>`,
      `<div class="tt-row">Movimiento ${army.mp} · ${army.mp > 0 ? 'puede actuar' : 'agotado'}</div>`,
    );
  }

  const controller = state.castles.find((c) => c.faction && [c.tile, ...neighbors(state.tiles, c.tile)].includes(tileIndex));
  if (controller && !castle) {
    const f = controller.faction ? state.factions[controller.faction] : null;
    parts.push(`<div class="tt-row muted">Dominio de ${escapeHtml(controller.name)}${f ? ` · ${escapeHtml(f.name)}` : ''}</div>`);
  }

  return parts.join('');
}

function armyText(units: UnitStack[]): string {
  return (
    units
      .filter((u) => u.count > 0)
      .map((u) => `${u.count}× ${UNITS[u.type].name.toLowerCase()}`)
      .join(' · ') || 'sin tropas'
  );
}
