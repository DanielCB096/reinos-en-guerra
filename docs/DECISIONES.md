# Registro de decisiones

Formato: `D-XXX · fecha · decisión · motivo · estado`.

---

## D-001 · Concepto y alcance

**Decisión:** juego de conquista por turnos en mapa hexagonal, 4 facciones, 7 castillos y partida de 30 turnos, en web con Vite + TypeScript sin framework.

**Motivo:** permite un motor determinista y testeable, una interfaz propia y una entrega completa sin depender de assets externos.

**Estado:** aplicada.

---

## D-002 · Motor puro + UI de proyección

**Decisión:** todo el estado vive en `GameState` JSON; el motor no toca DOM; la UI vuelve a pintar desde el estado.

**Motivo:** guardado, pruebas y simulación sin navegador; menos bugs de sincronización.

**Estado:** aplicada.

---

## D-003 · Mapa 13 × 9 y siete castillos

**Decisión:** 117 hexágonos, 4 capitales en las esquinas, 3 castillos neutrales y la Corona de Hierro en el centro.

**Motivo:** obliga a decidir entre asegurar la retaguardia y pelear por el centro; el tamaño cabe en una pantalla y una partida de 30 turnos.

**Estado:** aplicada.

---

## D-004 · Economía con mantenimiento y deserción

**Decisión:** tres recursos; las tropas consumen trigo cada turno; si falta, desertan.

**Motivo:** evita ejércitos gratuitos y crea tensión entre reclutar y sostener. La deserción es visible en la crónica y en el toast.

**Estado:** aplicada.

---

## D-005 · Combate por rondas con modificadores

**Decisión:** hasta 8 rondas; terreno, murallas, caballería y arietes modifican el resultado; las bajas se aplican por daño acumulado.

**Motivo:** suficientemente profundo para que la composición importe, suficientemente simple para explicarlo en una tarjeta.

**Estado:** aplicada.

---

## D-006 · Captura de castillos indefensos

**Decisión:** un castillo sin ejército ni guarnición se captura entrando; si hay guarnición, hay batalla.

**Motivo:** premia la maniobra y evita asedios eternos. La guarnición local evita que cualquier castillo caiga gratis.

**Estado:** aplicada.

---

## D-007 · Guarniciones locales

**Decisión:** cada castillo controlado mantiene `1 + murallas` compañías; crece al inicio del turno del dueño. La guarnición solo defiende si no hay ejército acampado.

**Motivo:** protege la retaguardia y da valor a las murallas sin duplicar la defensa cuando hay un ejército. Corrige el caso de castillos tomados sin oposición tras mover el ejército.

**Estado:** aplicada tras prueba de simulación.

---

## D-008 · Tres personalidades de IA

**Decisión:** agresiva, mercantil y defensiva; umbrales de ataque y prioridades de construcción distintos; sin recursos ocultos.

**Motivo:** variedad legible sin trampas. La crónica explica cada decisión.

**Estado:** aplicada.

---

## D-009 · Eventos cada tres turnos

**Decisión:** 10 eventos, uno cada 3 turnos, sin repetir hasta agotar el catálogo; bloquean el fin de turno hasta resolver.

**Motivo:** introduce decisiones económicas y rupturas de ritmo; el bloqueo garantiza que no se ignoren.

**Estado:** aplicada.

---

## D-010 · Límite de 30 turnos y puntuación

**Decisión:** victoria inmediata por los 7 castillos o por eliminación; si no, puntuación al final del turno 30.

**Motivo:** evita partidas interminables y bola de nieve; da una segunda vía de victoria a quien va por detrás.

**Estado:** aplicada.

---

## D-011 · Guardado local + exportación

**Decisión:** una partida en `localStorage` con clave versionada, autoguardado tras cada acción, exportación/importación JSON.

**Motivo:** continuidad sin cuentas ni servidor; la exportación permite mover partidas entre equipos.

**Estado:** aplicada.

---

## D-012 · Sonido sintetizado mínimo

**Decisión:** efectos WebAudio generados en código, con botón de silencio y preferencia persistida.

**Motivo:** identidad y feedback con coste casi nulo, sin archivos externos.

**Estado:** aplicada. ChatGPT sugirió recortarlo; se mantuvo por bajo coste y valor de experiencia.

---

## D-013 · Ayuda integrada en vez de tutorial contextual

**Decisión:** modal de «Cómo jugar», tarjeta de primer turno y pistas contextuales; sin tutorial paso a paso.

**Motivo:** el alcance prioritario es la partida completa y estable. Un tutorial contextual habría añadido estado y pruebas de UI desproporcionados.

**Estado:** aplicada. Coincide con la recomendación de ChatGPT de recortarlo en la primera entrega.

---

## D-014 · Revisión de la primera propuesta por ChatGPT

**Contexto:** ChatGPT revisó el concepto y recomendó:

1. evitar expansión sin tensión;
2. evitar IA predecible o injusta;
3. evitar partidas largas o bola de nieve;
4. añadir objetivo intermedio y presión temporal;
5. dar feedback legible de las decisiones de la IA;
6. recortar audio y tutorial contextual.

**Decisión:** se aceptaron 1–5 y se aplicaron (mantenimiento, personalidades, 30 turnos, Corona de Hierro, crónica). Se aceptó parcialmente 6: tutorial recortado, audio mantenido por bajo coste.

**Estado:** aplicada.

---

## D-015 · Corrección de ataque a castillos con guarnición

**Problema detectado en pruebas:** un castillo enemigo con guarnición pero sin ejército no aparecía como atacable; además `attack` rechazaba explícitamente castillos no neutrales.

**Decisión:** cualquier castillo con guarnición y dueño distinto es objetivo de ataque; el combate usa la facción del castillo como defensora; al ganar se captura.

**Motivo:** sin esto, las guarniciones hacían invulnerables a los castillos y rompían el bucle de conquista.

**Estado:** corregida y cubierta por prueba.

---

## D-016 · Identificadores de ejército deterministas

**Decisión:** `makeArmyId` centralizado en `helpers.ts`; IDs `army-<facción>-<n>` únicos.

**Motivo:** el reclutamiento usaba `state.rng % 100000`, con riesgo de colisión y acoplamiento innecesario al RNG.

**Estado:** aplicada.

---

## D-017 · Estabilidad de la simulación de equilibrio

**Decisión:** aceptar una horquilla de victorias del jugador-bot del 40–60 % en dificultad normal, con duración media cercana a 27 turnos.

**Motivo:** el bot usa las mismas heurísticas que la IA; un humano con información y decisiones deliberadas debería rendir igual o mejor. El objetivo es que ninguna facción domine siempre.

**Medición:** 30 semillas. Medición inicial: 57 % de victorias del jugador-bot, 26,9 turnos. Tras el ajuste de apertura D-018: 60 %, 28,4 turnos, reparto 18/7/3/2. El jugador-bot queda en el límite alto de la horquilla; se revisará con partidas humanas.

**Estado:** aceptada para v1.0.

---

## D-018 · Apertura: competir por neutrales antes que saquear capitales

**Problema medido:** con el bot jugador, la primera conquista neutral llegaba de media en el turno 15,3 y la capital del jugador caía en 22/30 partidas, muchas veces entre los turnos 5 y 7. La IA cruzaba medio mapa para atacar una capital indefensa mientras los castillos neutrales quedaban sin disputar.

**Decisión:** en los turnos 1–6, un castillo enemigo a más de 4 casillas recibe un factor 0,5 en la valoración de objetivos de la IA. Los castillos neutrales mantienen su prioridad. A partir del turno 7 se recupera el comportamiento normal.

**Motivo:** crear una carrera por los neutrales en la apertura, dar tiempo al jugador para reaccionar y mantener la amenaza sobre las capitales cuando la partida avanza. Sin añadir mecánicas ni recursos.

**Medición:** primera conquista neutral en el turno 4,7 (rango 4–6); capital del jugador perdida en 11/30 partidas y más tarde. Equilibrio: 60 % de victorias del jugador-bot, 28,4 turnos de media.

**Estado:** aplicada y medida. Se revisará con partidas humanas.

---

## D-019 · Estimación y confirmación antes de atacar

**Decisión:** añadir `estimateCombat` al motor: simula 64 combates con estados desechables y el RNG actual, sin modificar la partida, y devuelve probabilidad de victoria, supervivientes medios, rondas y modificadores. La interfaz muestra la estimación en el tooltip y abre un modal de confirmación antes de cada ataque.

**Motivo:** el jugador debe poder tomar una decisión informada sin memorizar fórmulas. La confirmación evita ataques accidentales. La estimación es honesta: usa el mismo motor de combate y no promete el resultado exacto.

**Estado:** aplicada; cubierta por prueba de determinismo y de no consumo del RNG.

---

## D-020 · Aviso de amenaza sobre castillos del jugador

**Decisión:** `playerThreats` detecta ejércitos rivales a 3 casillas o menos con fuerza superior a la defensa actual del castillo. La interfaz muestra una banda roja con el castillo, el reino y la distancia; la crónica mantiene el detalle.

**Motivo:** la principal causa de derrota del bot era dejar la capital sin ejército y no advertir el avance rival. El aviso convierte una pérdida silenciosa en una decisión informada, sin cambiar el equilibrio.

**Estado:** aplicada; cubierta por prueba de motor y verificada en navegador.
