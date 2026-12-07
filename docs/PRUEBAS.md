# Pruebas y verificación

Fecha de cierre de v1.0: 30 de noviembre de 2026.

---

## 1. Pruebas automatizadas

Comando: `npm test`  
Resultado: **28/28 en verde** (`tests/engine.test.ts`).

| Bloque | Casos |
| --- | --- |
| RNG | Secuencia determinista y variedad |
| Mapa | 117 casillas, 7 castillos transitables, determinismo, capitales conectadas, 3 neutrales con guarnición |
| Juego nuevo | 4 facciones, 4 ejércitos, recursos iniciales, misma semilla = mismo mapa |
| Economía | Mantenimiento, deserción sin trigo, ingresos por castillos |
| Movimiento | Destinos alcanzables, movimiento válido, rechazo de ataques no adyacentes |
| Combate | Ataque adyacente con bajas, simulación contra guarnición neutral con muros, estimación de victoria sin consumir RNG |
| Reclutamiento | Recluta y bloquea el segundo reclutamiento; construye mercado |
| Captura | Castillo neutral indefenso; castillo enemigo con guarnición; crecimiento de guarnición; aviso de amenaza a la capital |
| Fin de partida | Victoria al controlar los 7 castillos |
| Guardado | Ida y vuelta sin pérdida; rechazo de archivo ajeno |
| Eventos | Disparo en turno 3; aplicación de opción; bloqueo sin recursos |
| IA | Turno de IA sin errores; partida completa de 30 turnos; invariantes tras 8 turnos |

### Cobertura funcional relevante

- El estado sobrevive a `serialize` → `deserialize` con ejércitos y castillos idénticos.
- Una partida completa con la IA jugando los cuatro bandos termina siempre en `ended` con ranking de 4 filas, incluso si el evento pendiente tiene una opción cara: la prueba elige una opción asequible, como hace la interfaz.
- Los ejércitos nunca superan 8 compañías ni quedan vacíos en el estado.
- Las casillas de ejército y castillo siempre están en rango.
- `estimateCombat` no modifica `state.rng` y devuelve el mismo resultado con el mismo estado.

---

## 2. Verificación de tipos y build

```powershell
npx tsc --noEmit   # sin errores
npm run build      # OK, 21 módulos
```

Salida del build:

```
dist/index.html                 0.62 kB
dist/assets/index-*.css        34.52 kB (gzip 8.73 kB)
dist/assets/index-*.js         89.86 kB (gzip 29.05 kB)
```

---

## 3. Simulación de equilibrio

Comando: `npm run balance` (30 semillas, jugador-bot con las heurísticas de la IA, dificultad normal).

Resultado de la última medición (tras el ajuste de apertura):

| Métrica | Valor |
| --- | --- |
| Victorias del jugador-bot | 18/30 (60 %) |
| Victorias del Bastión del Norte | 7 |
| Victorias de la Liga del Cuervo | 3 |
| Victorias de la Orden de Hierro | 2 |
| Duración media | 28,4 turnos |
| Puntuación media del jugador | 904 |

Interpretación: el jugador-bot queda en el límite alto de la horquilla aceptada (40–60 %). El Bastión del Norte es el rival más duro porque su personalidad defensiva acumula murallas y llega con vida al cierre por puntuación. El bot no planifica a largo plazo; un humano debería rendir igual o mejor. Se acepta para «normal», pendiente de partidas humanas.

### Ritmo de apertura

Comando: `npm run openings` (30 semillas).

| Métrica | Antes del ajuste | Después |
| --- | --- | --- |
| Primera conquista neutral | turno medio 15,3 | turno medio 4,7 |
| Capital del jugador perdida | 22/30 partidas | 11/30 partidas |
| Turno típico de pérdida | 5–7 | 8–18 (casos tardíos hasta 31) |

El ajuste hace que las IAs compitan por los castillos neutrales en los primeros turnos en lugar de cruzar medio mapa para saquear una capital indefensa. La tensión se mantiene, pero el jugador recibe tiempo para reaccionar.

### Simulación IA vs IA

`npm run sim 1207` con jugador pasivo termina en derrota del jugador en el turno 6. Es el comportamiento esperado: un jugador que no actúa pierde. No se usa como métrica de equilibrio.

---

## 4. Verificación manual en navegador

Servidor de desarrollo: `npm run dev` → `http://localhost:5173/`.

| Comprobación | Resultado |
| --- | --- |
| Menú principal, lore y botones | OK |
| Formulario de nueva partida (nombre, semilla, dificultad) | OK |
| Creación de partida y render del mapa SVG | OK |
| Ejército preseleccionado y destinos dorados | OK |
| Movimiento a casilla dorada y actualización de MP | OK |
| Panel de castillo con reclutamiento y construcción | OK |
| Reclutamiento y descuento de recursos | OK |
| Fin de turno, ingresos y crónica de la IA | OK |
| Evento de turno 3 con opciones y coste | OK |
| Modal previo al ataque: fuerza, % de victoria, modificadores | OK |
| Cancelar ataque no altera el estado | OK |
| Confirmar ataque abre el parte de combate y captura el castillo | OK |
| Banda de amenaza con ejército rival a 1 casilla | OK |
| Menú de pausa: guardar, ayuda, sonido | OK |
| Guardado, recarga y continuación desde el menú | OK |
| Ranking y puntuación en vivo | OK |
| Sin errores en consola | OK |
| Layout a 1050 × 900 y responsive básico | OK |

### Prueba del build de producción

Se sirvió `dist/` con `vite preview` en un puerto distinto para no compartir `localStorage` con la partida del usuario. Comprobaciones:

- carga del menú y creación de partida;
- guardado automático;
- recarga de página y continuación desde el menú;
- guardado y restauración de recursos, turno y ejército.

> Nota: la prueba manual se hizo sobre una partida real; las capturas muestran turno 4, recursos actualizados, ejército con lancero y ariete, crónica de la IA y ranking de cuatro reinos.

---

## 5. Pruebas de borde revisadas

| Caso | Comportamiento |
| --- | --- |
| Reclutar sin oro/trigo/madera | Botón deshabilitado; motor devuelve mensaje |
| Reclutar dos veces en el mismo castillo | Bloqueado por `recruitedThisTurn` |
| Construir al nivel 2 | Bloqueado |
| Atacar sin movimiento | Mensaje «sin movimiento» |
| Atacar a distancia | Solo se permite desde adyacente |
| Cancelar el modal de ataque | No se consume movimiento ni se resuelve combate |
| Confirmar el modal de ataque | Se resuelve una sola vez y se abre el parte de combate |
| Evento con primera opción no asequible | La interfaz deshabilita esa opción y permite elegir otra; la prueba usa la primera asequible |
| Mover a casilla inalcanzable | Mensaje de ruta/movimiento insuficiente |
| Fusionar ejércitos por encima de 8 | Rechazado |
| Castillos enemigos con guarnición | Atacables y capturables (corregido) |
| Importar JSON inválido | Error mostrado, partida actual intacta |
| Resolver evento sin recursos | Opción deshabilitada y motor rechaza |
| Perder todos los castillos y ejércitos | Fin de partida con derrota |
| Controlar los 7 castillos | Fin de partida con victoria |
| Turno 30 alcanzado | Cierre por puntuación y posible empate |

---

## 6. Limitaciones de la verificación

- No hay pruebas end-to-end automatizadas de la UI (se verificó manualmente y con inspección del DOM).
- La estimación previa al ataque es una simulación de 64 combates con el RNG actual; no promete el resultado exacto del combate que se jugará después.
- La exportación descarga un archivo; se validó el mismo serializador con pruebas de ida y vuelta, no el diálogo del navegador.
- El equilibrio se midió con un bot heurístico, no con jugadores humanos.
- No se probó en Safari/Firefox; el objetivo es Chromium/Edge actual.

---

## 7. Reproducir

```powershell
npm install
npm run check      # tsc + 28 pruebas
npm run build
npm run preview
npm run balance    # opcional, 30 partidas
npm run openings   # opcional, ritmo de apertura
```
