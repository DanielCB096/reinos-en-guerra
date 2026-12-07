# Progreso del proyecto

## Estado actual — 30 de noviembre de 2026

**v1.0 cerrada y validada en una primera partida humana.** El juego se puede iniciar, jugar de principio a fin, guardar, recargar y exportar. El alcance planificado está completo; no hay bugs bloqueantes conocidos.

| Área | Estado |
| --- | --- |
| Motor determinista | Completo |
| Mapa y castillos | Completo |
| Economía y edificios | Completo |
| Combate y captura | Completo |
| Estimación previa al ataque | Completo |
| Aviso de amenaza | Completo |
| Guarniciones | Completo |
| Eventos | 10 eventos |
| IA y personalidades | Completo |
| Fin de partida y puntuación | Completo |
| Guardado/exportación | Completo |
| Interfaz y responsive | Completo |
| Sonido | Completo, opcional |
| Pruebas | 28/28 |
| Validación humana | Partida completa en difícil: derrota por puntuación en T30 (559–433), comprensión y decisiones buenas; repetiría |
| Build de producción | OK |
| Documentación | Completa |

---

## Historial

### Hito 1 — Motor
- Proyecto Vite + TypeScript + Vitest.
- Tipos, RNG, hexágonos, terreno, mapa, facciones, combate, eventos, economía, acciones, IA, fin de partida y guardado.
- `tsc --noEmit` limpio.

### Hito 2 — Interfaz
- Menú, nueva partida, ayuda, créditos.
- Pantalla de juego con mapa SVG, paneles, crónica y ranking.
- Modales de evento, combate, pausa y resultado.
- Zoom, arrastre, tooltips, toasts, atajos.
- Estilos medievales responsive.

### Hito 3 — Verificación y correcciones
- Suite de 26 pruebas.
- Simulación de partidas completas.
- Corrección de ataque a castillos con guarnición (antes eran invulnerables).
- Guarniciones locales y crecimiento con murallas.
- IDs de ejército deterministas.
- `incomePreview` alineado con el rendimiento real por terreno.
- Limpieza de imports y bucles muertos.
- Verificación del build de producción en un puerto aislado: crear partida, mover, reclutar, terminar turnos, evento, recarga y continuar.
- Ajuste de plurales y sonidos de inicio/fin.

### Hito 4 — Equilibrio
- 30 partidas con jugador-bot: 57 % de victorias, 26,9 turnos de media, reparto 6/5/2 entre las tres IAs.
- Se acepta para «normal»; pendiente de validar con partidas humanas.

### Hito 5 — Documentación y colaboración
- README, GDD, arquitectura, decisiones, pruebas y este registro.
- Informe de hito enviado a ChatGPT para revisión crítica.

### Hito 6 — Revisión de ChatGPT y pulido de apertura
- ChatGPT pidió tres cosas: más tensión en los primeros 10 turnos sin añadir sistemas, reducir el riesgo de sobrecarga de información y añadir un resumen previo al ataque.
- Apertura medida: la primera conquista neutral pasó del turno 15,3 al 4,7; la capital del jugador se pierde en 11/30 partidas (antes 22/30).
- Nuevo modal de ataque con fuerza, probabilidad estimada y modificadores; cancelar no consume movimiento.
- Banda de amenaza cuando un ejército rival puede superar la defensa de un castillo del jugador.
- 28 pruebas en verde; build de producción verificado en un puerto aislado.
- Equilibrio: 60 % de victorias del jugador-bot, 28,4 turnos de media.

### Hito 7 — Primera validación humana
- Partida completa de Daniel en dificultad **difícil**, finalizada con derrota por puntuación en el turno 30.
- Clasificación: Bastión del Norte 559 (3 castillos), Aldoria 433 (2), Orden de Hierro 370 (1), Liga del Cuervo 64 (0).
- Comprensión buena, decisiones recordadas y disposición a jugar otra partida.
- 11 batallas ganadas, 1 castillo tomado y solo 1 compañía perdida: usó bien la estimación previa, pero no convirtió las victorias en territorio.
- El jugador confirmó que **habría ganado si no hubiera seguido peleas en campo**: la derrota fue una decisión estratégica, no una injusticia. El trade-off entre perseguir ejércitos y tomar castillos se entiende.
- Sin bugs ni bloqueos reportados.
- No se cambia el diseño por esta partida. v1.0 queda validada en primera instancia; siguiente prueba: normal o fácil para comparar dificultad y confirmar si el patrón «muchas batallas, pocos castillos» se repite.

---

## Cierre de v1.0

**Definición de terminado:** partida completa de 30 turnos, 4 facciones, 7 castillos, economía, combate, eventos, IA, guardado/exportación, interfaz responsive, 28 pruebas verdes, build de producción y una partida humana completa sin bugs bloqueantes.

**Veredicto de ChatGPT:** la validación humana está cerrada y v1.0 se mantiene congelada sin cambios de diseño. La partida produjo comprensión, decisiones significativas y rejugabilidad; no hay evidencia de fallo en combate o asedio. No se hacen modificaciones preventivas.

**Incluido:** todo lo anterior.

**Fuera de alcance de v1.0 (no es deuda pendiente):** campaña, progresión meta, multijugador, editor de mapas, guardado en la nube, arte/música externos, tutorial contextual paso a paso, pruebas end-to-end automatizadas de UI y más de una ranura de guardado.

**Deuda técnica conocida y no bloqueante:** una sola ranura de guardado; exportación/importación validada por serializador, no por el diálogo del navegador; prueba manual solo en Chromium/Edge; equilibrio medido con bot y una partida humana.

**Para entregar:** `npm run build` genera `dist/`; se puede servir con cualquier servidor estático. No requiere backend, cuentas ni conexión.

---

## Pendientes conocidos (no bloqueantes)

1. **Validación humana del equilibrio.** El bot no representa del todo a un jugador que planifica; revisar si «normal» resulta demasiado exigente. La última medición deja al bot en el 60 %, el límite alto de la horquilla.
2. **Pruebas end-to-end automatizadas de UI.** Hoy hay verificación manual e inspección del DOM.
3. **Exportación/importación desde el diálogo del navegador.** El serializador está probado; falta una prueba automatizada del `<input type="file">`.
4. **Audio en navegadores sin WebAudio.** Degrada en silencio; no hay aviso.
5. **Una sola ranura de guardado.** Se sobrescribe la partida anterior.
6. **Distribución de victorias entre IAs.** Tras el ajuste de apertura, el Bastión del Norte gana 7/30 y la Orden de Hierro 2/30. No es una dominación, pero conviene revisarlo con partidas humanas.
7. **Dependencias de desarrollo.** `npm audit` reporta avisos en la cadena de Vite/Vitest; no hay dependencias de producción. No aplicar `audit fix --force` sin revisar, porque puede romper Vite.

---

## Próximos pasos sugeridos

- **Fase de validación humana.** Seguir `docs/PLAYTEST.md`: una partida completa, preferiblemente con semilla 4242, y registrar comprensión, decisiones y ritmo.
- No añadir sistemas nuevos hasta tener observaciones de partidas humanas.
- Medir duración real y claridad percibida de la crónica.
- Si «normal» resulta injusto, ajustar solo parámetros existentes (guarnición inicial, agresividad, costes) y volver a medir.
- Añadir una prueba de UI con jsdom solo si se toca el controlador de pantalla.
- Valorar una segunda ranura de guardado si se pide repetir partidas sin perder la anterior.

---

## Cómo retomar

```powershell
cd C:\proyectos\Gamev2
npm install
npm run check
npm run dev
```

El servidor de desarrollo sirve en `http://localhost:5173/`. La partida se autoguarda en el navegador.
