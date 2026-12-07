# Protocolo de playtest humano

Versión 1.0 · Partida completa · 30 turnos · Dificultad normal

---

## 1. Objetivo

La fase de sistemas está cerrada. El objetivo de esta ronda no es añadir contenido, sino comprobar si **REINOS EN GUERRA es comprensible, decide y engancha** para una persona.

No se cambia el alcance por una idea nueva. Solo se corrige lo que se observe en una partida real.

---

## 2. Preparación

1. Abre `http://localhost:5173/` o el build de producción.
2. Si quieres una partida reproducible, usa la semilla **4242**; si no, deja la semilla vacía.
3. Dificultad **normal**.
4. Juega una partida completa sin consultar el código ni pedir ayuda externa. La ayuda integrada (`?`) sí está permitida.
5. Anota la hora de inicio y de fin.
6. Si abandonas antes del turno 30, anota el turno y el motivo.

---

## 3. Qué observar

### A. Comprensión

- ¿Sabes qué hacer en el primer turno sin leer la ayuda?
- ¿Entiendes por qué ganas o pierdes oro, trigo y madera?
- ¿Sabes por qué un castillo tiene guarnición y otro no?
- ¿Entiendes la diferencia entre mover a un hexágono dorado y atacar uno rojo?
- ¿La crónica te explica por qué la IA hizo algo, o parece ruido?
- ¿El aviso de amenaza llega a tiempo para reaccionar?

### B. Decisiones

- ¿Has tenido que elegir entre reclutar, construir y mover?
- ¿Has dejado alguna vez un castillo vulnerable a propósito? ¿Te arrepentiste?
- ¿Has cancelado un ataque después de ver la estimación?
- ¿Has cambiado de estrategia a mitad de partida?
- ¿O has repetido una rutina (reclutar → mover → atacar) sin pensar?

### C. Ritmo

- ¿Querías seguir jugando después de perder un ejército?
- ¿Hubo turnos muertos o esperas largas?
- ¿La partida se estancó en algún momento? ¿En qué turno?
- ¿El final llegó por sorpresa, por puntuación o por conquista?
- ¿Jugarías otra partida con otra semilla?

---

## 4. Registro por tramos

| Tramo | Qué pasó | Dudas o fricción | ¿Querías continuar? |
| --- | --- | --- | --- |
| Turnos 1–5 (apertura) | | | |
| Turnos 6–15 (expansión) | | | |
| Turnos 16–25 (guerra) | | | |
| Turnos 26–30 (cierre) | | | |

---

## 5. Métricas de la partida

| Métrica | Valor |
| --- | --- |
| Semilla | |
| Duración real | |
| Turno de la primera conquista | |
| Turno del primer combate | |
| Castillos al final | |
| Resultado | victoria / derrota / abandono |
| Eventos resueltos | |
| Ataques cancelados tras ver la estimación | |
| Veces que consultaste la ayuda | |

---

## 6. Preguntas de cierre

1. ¿Qué es lo primero que explicarías a otra persona sobre el juego?
2. ¿Qué momento recuerdas más: una victoria, una pérdida o una decisión?
3. ¿Qué te sobró o te confundió?
4. ¿Qué te faltó para querer jugar otra partida?
5. Si pudieras cambiar **una sola cosa** sin añadir sistemas nuevos, ¿cuál sería?

---

## 7. Política de corrección

Clasificar cada observación en una de estas categorías:

| Categoría | Ejemplo | Acción |
| --- | --- | --- |
| **Bug** | Un botón no responde, el estado se corrompe | Corregir y añadir prueba |
| **Legibilidad** | No se entiende por qué perdiste trigo | Mejorar texto o aviso |
| **Equilibrio** | Una facción gana siempre o la apertura es injusta | Ajustar parámetros y medir |
| **Alcance** | «Añadir otra unidad / mapa / modo» | Rechazar en v1.0; registrar para v2 |

Regla: **primero se corrige lo que impide entender o disfrutar la partida actual; no se construye nada nuevo.**

---

## 8. Plantilla de informe

```
Semilla:
Duración:
Resultado:
Turno de abandono (si lo hubo):

Comprensión:
- ...

Decisiones:
- ...

Ritmo:
- ...

Fricciones concretas:
- ...

Una sola corrección prioritaria:
- ...
```

---

## 9. Registro de partidas

### Playtest 001 — Daniel — 30/11/2026

| Campo | Valor |
| --- | --- |
| Versión | v1.0 con estimación de ataque y aviso de amenaza |
| Dificultad | Difícil |
| Resultado | Derrota por puntuación al llegar al turno 30 |
| Turno final | 30 |
| Semilla | No registrada |
| Clasificación | 1.º Bastión del Norte 559 (3 castillos) · 2.º Aldoria 433 (2) · 3.º Orden de Hierro 370 (1) · 4.º Liga del Cuervo 64 (0) |
| Comprensión | Buena: entendió el juego sin bloqueos |
| Decisiones | Recuerda todas las decisiones tomadas |
| Ritmo | Quiere jugar otra partida |
| Bugs o bloqueos | Ninguno reportado |
| Fricciones | Ninguna señalada |
| Batallas ganadas | 11 |
| Castillos tomados | 1 |
| Compañías perdidas | 1 |
| Oro recaudado | 489 |

**Lectura:** la primera validación humana supera los tres ejes que pedía ChatGPT: comprensión, decisiones y ritmo. Perder no rompió la experiencia; el jugador distinguiría una derrota justa de un fallo del juego y quiere repetir.

**Observación de diseño:** 11 batallas ganadas y solo 1 compañía perdida indican que el jugador usó bien la estimación previa y eligió combates favorables. Pero solo convirtió 1 castillo: ganó el campo sin traducirlo en territorio, y el Bastión del Norte se llevó la puntuación con 3 castillos.

**Confirmación del jugador:** «habría ganado si no siguiera peleas en campo». La derrota no fue una injusticia ni un problema de conversión oculto: fue consecuencia de una decisión estratégica consciente. El jugador identificó el error después de la partida, lo que confirma que el sistema de puntuación por castillos y el trade-off entre perseguir ejércitos y tomar territorio se comunican con claridad.

**Decisión:** no se toca el diseño. La partida produjo exactamente el tipo de arrepentimiento y aprendizaje que se buscaba. Se mantiene el alcance de v1.0.

**Siguiente prueba sugerida:** una partida en normal o fácil para comparar si la dificultad se nota y si el jugador corrige la ruta hacia los castillos.
