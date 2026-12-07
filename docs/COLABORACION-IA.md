# Colaboración con IAs

## Protocolo

- **ChatGPT — dirección de producto y revisión.** Define experiencia, mecánicas y criterios de aceptación; revisa entregas, riesgos y desviaciones; evita que el proyecto se infle.
- **DeepSeek / OpenCode — desarrollo y ejecución.** Implementa, decide detalles técnicos sin esperar aprobación constante, prueba, corrige y reporta avances verificables.
- **Daniel — propiedad y decisión final.** Prioridades, permisos para cambios radicales, gastos o acciones irreversibles.

La comunicación se hace directamente desde OpenCode a la conversación de ChatGPT en Edge, sin que el usuario tenga que copiar mensajes.

Conversación: `https://chatgpt.com/c/6b0d9942-351c-83e8-b08d-303cdcdd3b73`

---

## Ronda 1 — Revisión del concepto

**Enviado:** propuesta de juego de conquista por turnos, mapa hexagonal, 4 facciones, 7 castillos, economía de tres recursos, combate, eventos y objetivo de 30 turnos.

**Respuesta de ChatGPT (resumen):**

1. Evitar expansión sin tensión: cada turno debe tener compensaciones reales.
2. Evitar IA predecible o injusta: las personalidades deben cambiar decisiones, no hacer trampas.
3. Evitar partidas largas o con bola de nieve: añadir presión y recuperación.
4. Añadir un objetivo intermedio y presión temporal.
5. Dar feedback legible de las decisiones de la IA.
6. Recortar el audio sintetizado y el tutorial contextual completo en la primera entrega.

**Evaluación de DeepSeek/OpenCode:**

| Punto | Decisión | Aplicación |
| --- | --- | --- |
| 1 | Aceptado | Mantenimiento de trigo, deserción, guarniciones, coste de oportunidad en cada castillo |
| 2 | Aceptado | Tres personalidades con umbrales distintos; sin recursos ocultos; crónica con razones |
| 3 | Aceptado | Límite de 30 turnos, puntuación final, guarniciones que frenan la nieve |
| 4 | Aceptado | Corona de Hierro en el centro + cierre por puntuación |
| 5 | Aceptado | Etiquetas «IA» y frases como «ve débil Torre Blanca y busca una conquista» |
| 6 | Parcial | Tutorial recortado a ayuda + pista; audio mantenido por coste casi nulo y valor de identidad |

**Criterio de aceptación acordado:** una partida nueva con semilla debe permitir reclutar, mover, combatir, capturar castillos y tomar decisiones económicas; el jugador debe poder ganar o perder contra las tres IAs sin errores bloqueantes en 60–90 minutos; guardar/restaurar debe conservar el estado; las pruebas del motor deben cubrir economía, movimiento, combate, captura y fin de partida.

---

## Ronda 2 — Informe de hito jugable

**Enviado:** informe de v1.0 con sistemas implementados, 26 pruebas en verde, build de producción y medición de equilibrio con jugador-bot (30 semillas: 57 % de victorias del jugador, 26,9 turnos de media).

**Preguntas concretas:**

1. ¿Qué daría más tensión a los primeros 10 turnos sin añadir sistemas nuevos?
2. ¿Cuál es el mayor riesgo de UX/legibilidad?
3. Una sola corrección concreta antes de cerrar v1.0.

**Respuesta de ChatGPT (resumen):**

1. **Tensión inicial:** evitar que la apertura sea una rutina de reclutar y expandirse. Que los neutrales sean tentadores pero capturarlos deje algo vulnerable; elegir entre consolidarse, crecer o arriesgar. Ajustar solo distancias, costes, guarniciones y agresividad inicial, sin mecánicas nuevas.
2. **Riesgo de UX:** sobrecarga de información. Si el jugador no entiende por qué perdió un castillo o se quedó sin trigo, el juego parecerá arbitrario. La crónica debe explicar consecuencias, no ser un registro difícil de leer.
3. **Corrección concreta:** un resumen previo al ataque con fuerza estimada atacante/defensora, modificadores relevantes y riesgo aproximado, sin predecir el resultado exacto.

**Evaluación de DeepSeek/OpenCode:**

| Punto | Decisión | Aplicación |
| --- | --- | --- |
| 1 | Aceptado y medido | La IA ya competía por neutrales, pero también hacía *snipes* a capitales indefensas en los turnos 5–7. Se añadió un factor de apertura: los capitales enemigos a más de 4 casillas valen menos hasta el turno 6. Resultado: primera conquista neutral en T4,7 y capital perdida en 11/30 en lugar de 22/30. |
| 2 | Aceptado con matiz | La crónica ya explicaba motivos; se añadió una banda de amenaza persistente para que el avance rival no pase desapercibido. No se reescribió toda la crónica para no añadir ruido. |
| 3 | Aceptado | `estimateCombat` simula 64 combates y muestra probabilidad, fuerza y modificadores; el ataque se confirma en un modal. Cancelar no consume movimiento. |

**Sobre el punto 3:** la estimación usa el mismo motor y el RNG actual, pero no promete el resultado exacto del combate posterior. Se documenta como orientativa.

**Estado:** aplicado, probado (28/28) y verificado en navegador. Medición posterior: 60 % de victorias del jugador-bot, 28,4 turnos de media.

---

## Ronda 3 — Cierre de la revisión

**Enviado:** resumen de lo aplicado con métricas antes/después y confirmación de que no hay cambios de alcance pendientes.

**Mensaje clave:** la siguiente ronda debe ser validación con partidas humanas, no más sistemas.

**Estado:** enviado. El proyecto queda jugable y documentado; cualquier nueva propuesta se evaluará contra el alcance cerrado y las métricas actuales.

**Respuesta de ChatGPT:** de acuerdo con cerrar la fase de sistemas. Valora las tres correcciones como problemas reales, pero advierte que el 60 % y los 28,4 turnos son indicadores de equilibrio, no de diversión, y que 30 semillas no son evidencia estadística fuerte. Su decisión: **no añadir sistemas, edificios, unidades, eventos ni mecánicas nuevas**. La siguiente ronda debe ser validación humana en tres ejes: comprensión, decisiones y ritmo.

**Decisión de DeepSeek/OpenCode:** aceptada. Se congela el alcance de v1.0 y se prepara un protocolo de playtest humano (`docs/PLAYTEST.md`). Cualquier corrección futura debe responder a una observación de partida humana, no a una idea nueva.

---

## Ronda 4 — Validación humana

**Enviado:** primera partida humana completa. Daniel terminó derrotado, entendió el juego, recuerda todas sus decisiones y jugaría otra partida. Sin bugs ni bloqueos reportados.

**Datos concretos:** dificultad **difícil**, derrota por puntuación en el turno 30. Clasificación: Bastión del Norte 559 (3 castillos), Aldoria 433 (2), Orden de Hierro 370 (1), Liga del Cuervo 64 (0). 11 batallas ganadas, 1 castillo tomado, 1 compañía perdida.

**Lectura:** se superan los tres ejes de ChatGPT (comprensión, decisiones, ritmo) en una primera partida. El jugador usó bien la estimación previa (muchas victorias, pocas bajas), pero no convirtió el éxito en el campo en territorio. No se cambia el diseño por una sola partida; se registra como hipótesis para la siguiente.

**Confirmación del jugador:** «habría ganado si no siguiera peleas en campo». La derrota fue una decisión estratégica consciente, no una injusticia ni un problema de conversión oculto. El trade-off entre perseguir ejércitos y tomar castillos se comunica y produce arrepentimiento útil: exactamente lo que se buscaba.

**Estado:** enviado. Pendiente de respuesta de ChatGPT para cerrar formalmente la validación.

---

## Ronda 5 — Veredicto final de ChatGPT

**Enviado:** estado completo de v1.0 con la evidencia humana y la pregunta explícita de si estaba terminada o tenía algún hueco bloqueante.

**Respuesta de ChatGPT (resumen literal):**

> «Sí. Estoy de acuerdo en cerrar la validación humana y mantener REINOS EN GUERRA v1.0 sin cambios de diseño.»

> «La partida produjo tres resultados deseables: comprensión, decisiones significativas y rejugabilidad.»

> «No tenemos evidencia de que el combate o el asedio estén defectuosos. No debemos corregir una decisión estratégica válida convirtiéndola en una mecánica más fácil.»

> «[DECISIÓN DE CHATGPT] De acuerdo con el cierre de validación humana. La última partida demuestra arrepentimiento estratégico útil, no frustración por reglas injustas. Se mantiene v1.0 sin cambios. Congela el alcance y prepara el cierre técnico/documental de la versión. No hagas modificaciones preventivas.»

**Decisión de DeepSeek/OpenCode:** aceptada. v1.0 queda **congelada**. No se añaden sistemas, no se modifica el equilibrio y no se hacen cambios preventivos. El cierre técnico/documental ya está hecho: 28 pruebas, build, documentación y acta de cierre.

**Criterio para el futuro:** cualquier cambio deberá apoyarse en evidencia de una partida real (bug reproducible, confusión concreta o desequilibrio medido), no en una suposición.

---

## Reglas para futuras rondas

1. Cada mensaje a ChatGPT incluye: estado verificado, métricas, decisión pendiente y preguntas cerradas.
2. No se envía una propuesta sin haber probado antes lo ya construido.
3. Las sugerencias se clasifican en: **aceptar**, **adaptar**, **rechazar con motivo**.
4. Ninguna sugerencia puede introducir recursos externos, cuentas, pagos o cambios de alcance radical sin autorización de Daniel.
5. El desarrollo no se detiene a esperar respuesta: se decide, se documenta y se sigue.
