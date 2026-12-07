# Arquitectura — REINOS EN GUERRA

## Resumen

Aplicación web **Vite + TypeScript** sin framework. El juego se divide en dos capas:

- **Motor puro** (`src/engine/`): funciones y datos JSON. No importa nada del DOM ni del navegador. Se puede ejecutar en Node, en pruebas y en el navegador.
- **Interfaz** (`src/ui/`): renderiza el estado, captura eventos y llama a acciones del motor. No contiene reglas.

El estado completo vive en un único objeto `GameState` serializable. La UI es una proyección de ese estado: cada acción del motor devuelve un resultado y la pantalla se vuelve a pintar.

```
main.ts
  └─ ui/app.ts ── render() ── ui/mapView.ts (SVG)
       │
       ├─ engine/game.ts ── endTurn, eventos
       ├─ engine/actions.ts ── mover/atacar/reclutar/construir
       ├─ engine/save.ts ── JSON + localStorage
       └─ engine/ai.ts ── turnos rivales
```

---

## Modelo de estado

`GameState` (`src/engine/types.ts`) contiene:

| Campo | Uso |
| --- | --- |
| `version` | Versión del esquema de guardado |
| `seed`, `rng` | Reproducibilidad determinista |
| `turn`, `maxTurns` | Reloj de la partida |
| `current`, `phase`, `status` | Control de turnos y fin |
| `factions` | Recursos, colores, personalidad y estado vital |
| `tiles` | 117 casillas con terreno y castillo |
| `castles` | Dueño, murallas, mercado, granero y guarnición |
| `armies` | Ejércitos, unidades, casilla y movimiento |
| `log` | Crónica limitada a 180 entradas |
| `pendingEvent`, `seenEvents` | Evento activo e historial |
| `result`, `stats` | Resultado final y métricas |
| `settings`, `createdAt`, `lastAction` | Metadatos |

No hay funciones, clases, `Map`, `Set` ni referencias al DOM dentro del estado. Las únicas estructuras auxiliares (`Map` de costes) se crean y consumen dentro de una acción.

---

## Determinismo

- **RNG:** `mulberry32` en `src/engine/rng.ts`. El estado del generador es un número (`state.rng`) y se guarda en la partida.
- **Mapa:** generado a partir de la semilla; mismas semillas producen el mismo terreno, castillos y posiciones iniciales.
- **Combate:** crea un `Rng` a partir de `state.rng`, lo avanza y lo escribe de vuelta. No usa `Math.random()`.
- **IA:** no usa aleatoriedad; ordena candidatos por valor heurístico.

Esto permite pruebas reproducibles y partidas repetibles con la misma semilla.

---

## Módulos del motor

### `types.ts`
Tipos, constantes (`MAP_COLS`, `MAP_ROWS`, `MAX_TURNS`, `MAX_ARMY_UNITS`, `SAVE_VERSION`), definiciones de unidades y utilidades puras (`totalUnits`, `getCount`).

### `rng.ts`
Generador determinista con métodos `next()`, `int(n)`, `chance(p)` y `pick(array)`.

### `hex.ts`
Coordenadas *odd-r*, vecinos, distancia cúbica, costes de terreno, `computeReachable` (Dijkstra con bloqueos y objetivos de ataque) y `findPath`.

### `terrain.ts`
Crecimiento de clusters de terreno por semilla, respetando casillas reservadas.

### `map.ts`
- `CASTLE_SEEDS`: posiciones y dueños iniciales de los siete castillos.
- `generateTerrain(seed)`: terreno + castillos + guarniciones iniciales.
- `createFactions(options)`: nombres, colores, recursos y personalidades.
- `castleYield`: ingresos por dominio y mejoras.

### `combat.ts`
`simulateCombat` devuelve un `CombatResult` sin mutar el estado salvo el RNG. Aplica modificadores de terreno, murallas, caballería y arietes. `terrainDefense` se comparte con la vista previa de ataque. `estimateCombat` simula 64 combates sobre clones desechables para calcular probabilidad de victoria, supervivientes y modificadores sin tocar la partida real.

### `events.ts`
Catálogo declarativo de 10 eventos y `eventView` para serializar el evento activo.

### `helpers.ts`
Utilidades compartidas: búsqueda de ejércitos/castillos, ingresos, mantenimiento, deserción, guarniciones, IDs de ejército, registro de crónica, `beginFactionTurn`, `playerThreats` y `threatWarning`.

### `actions.ts`
- `getReachableForArmy`: destinos y objetivos de ataque.
- `moveArmy`: movimiento, fusión, ataque, captura.
- `attack`: combate y aplicación del resultado.
- `recruit`, `build`, `disbandArmy`.

### `ai.ts`
Heurísticas por personalidad:
- `chooseTarget`: castillos y ejércitos cercanos, ponderados por distancia, valor y posibilidad de victoria.
- `tryBuild` / `tryRecruit`: inversión económica.
- `tryMoveArmy`: avance, ataque o repliegue.
- `runAITurn`: inicio de turno + decisiones.

### `endgame.ts`
Puntuación, ranking, eliminación, control total, derrota del jugador y cierre por turnos.

### `game.ts`
- `createGame`: mapa, facciones, ejércitos iniciales, primer turno del jugador.
- `endTurn`: resuelve las tres IAs, avanza el turno, aplica ingresos y dispara eventos.
- `maybeTriggerEvent`, `resolveEvent`, `eventOptionCost`.
- Utilidades de resumen para la UI.

### `save.ts`
- `serialize` / `deserialize` con validación de estructura y versión.
- `saveToStorage`, `loadFromStorage`, `clearSave`, `hasSave`, `saveInfo`.
- Clave `reinos-en-guerra:save:v1`.

---

## Flujo de un turno

```
Jugador pulsa Fin del turno
  └─ ui/app.ts doEndTurn()
       ├─ busy = true, render()
       └─ setTimeout 420 ms
            └─ engine/game.ts endTurn(state)
                 ├─ phase = 'ai'
                 ├─ runAITurn(iron), runAITurn(raven), runAITurn(north)
                 ├─ si hay resultado → phase = 'ended'
                 ├─ turn++, phase = 'player'
                 ├─ si turn > 30 → finishByScore
                 ├─ beginFactionTurn(player)  (ingresos, mantenimiento, guarnición)
                 ├─ maybeTriggerEvent
                 └─ checkGameEnd
            └─ ui: toast de ingresos, autosave, render()
```

El retardo de 420 ms es puramente de presentación: da tiempo a leer la crónica antes de que termine el turno. La lógica es síncrona y testeable.

---

## Interfaz

### `ui/app.ts`
Controlador único:

- Estado de pantalla: `menu` / `game`.
- Modales: ayuda, pausa, confirmación de ataque, combate, evento y fin de partida.
- Selección de ejército y casilla; cálculo de alcance y estimación previa al ataque.
- Delegación de eventos en `#app` mediante `data-action`, `data-tile`, `data-select-army`.
- Zoom/arrastre del mapa; tooltips.
- Autoguardado tras cada acción.
- Atajos `Enter` y `Esc`.

No usa framework ni renderizado virtual: reconstruye el HTML de la pantalla y aplica la transformación del mapa. Con 117 casillas y 4 ejércitos el coste es despreciable.

### `ui/mapView.ts`
Genera el SVG:

- hexágonos con clase de terreno y `data-tile`;
- tinte de dominio;
- castillos con muros, capital y corona;
- marcadores de ejército con `data-tile` (clics y tooltips funcionan sobre ellos);
- anillo animado de la Corona de Hierro.

### `ui/audio.ts`
Efectos cortos sintetizados con WebAudio (`click`, `select`, `move`, `combat`, `victory`, `capture`, `event`…). Preferencia de sonido persistida y botón de silencio.

### `ui/util.ts`
Escapado HTML y formato de fechas.

---

## Persistencia

El guardado es el JSON de `GameState` con un envoltorio de metadatos:

```json
{
  "game": "reinos-en-guerra",
  "version": 1,
  "savedAt": 1790000000000,
  "state": { "...": "GameState" }
}
```

`deserialize` valida:

- que el texto sea JSON;
- que el envoltorio sea del juego correcto;
- que la versión coincida;
- que existan las cuatro facciones;
- que haya 117 casillas y 7 castillos;
- coherencia básica de índices.

Un archivo inválido lanza un error legible que la UI muestra como toast.

---

## Pruebas y simulación

- `tests/engine.test.ts`: 28 pruebas de RNG, mapa, economía, movimiento, combate, estimación, captura, guarniciones, amenazas, guardado, eventos, IA y partida completa.
- `scripts/sim.ts`: partida IA vs IA con semilla y volcado de crónicas.
- `scripts/balance.ts`: 30 partidas con un jugador-bot que usa las heurísticas de la IA, para estimar equilibrio y duración.
- `scripts/openings.ts`: 30 partidas para medir la primera conquista neutral y la pérdida de la capital.

---

## Decisiones técnicas

- **Sin framework:** menos dependencias, control total del DOM y bundle pequeño (~86 KB JS, ~33 KB CSS).
- **SVG en vez de canvas:** interacción por elementos, tooltips nativos y estilos CSS sencillos.
- **Estado plano:** guardar/cargar trivial; ninguna reconstrucción de clases.
- **Acciones que mutan el estado:** evita duplicar el estado en cada acción y mantiene el motor pequeño; las pruebas crean un estado nuevo por caso.
- **Autoguardado tras cada acción:** el coste es un `JSON.stringify` de ~100 KB; suficiente para este alcance.
- **Sin recursos externos:** el juego funciona sin red y sin cuentas.

---

## Límites conocidos

- Una sola partida guardada a la vez (se sobrescribe).
- No hay migración de guardados de versiones futuras; se rechaza una versión distinta.
- El mapa es fijo en tamaño y número de castillos.
- La IA es heurística, no busca en árbol; puede tomar decisiones conservadoras en tablas complejas.
- El combate es determinista respecto al RNG guardado, pero no incluye moral, huida ni asedios prolongados.
- La estimación previa al ataque simula 64 combates con el RNG actual; es orientativa y no garantiza el resultado del combate que se jugará después.
