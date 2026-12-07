# Documento de diseño — REINOS EN GUERRA

Versión 1.0 · Estrategia por turnos · Partida de 30 turnos · 4 reinos

---

## 1. Visión

Un juego de conquista compacto y legible: cada turno obliga a elegir entre **expandirse, reforzar o administrar**, y cada decisión tiene una consecuencia visible en el mapa y en la crónica. El jugador debe sentir que compite contra reinos con carácter, no contra una máquina que hace trampas.

### Pilares

1. **Decisiones con coste real.** Reclutar consume economía; construir consume madera; atacar consume movimiento; dejar un castillo solo invita a que lo tomen.
2. **Información clara.** El jugador siempre sabe cuánto gana, cuánto mantiene, qué puede atacar y por qué la IA actuó.
3. **Presión sin niebla artificial.** 30 turnos, una Corona de Hierro codiciada y rivales que aprovechan los descuidos.
4. **Identidad medieval sobria.** Pergamino, hierro, oro y crónicas; nada de ruido visual gratuito.

---

## 2. Bucle de juego

1. **Inicio de turno del jugador:** ingresos, mantenimiento, deserción si falta trigo y refresco de movimiento.
2. **Fase de decisión:** mover, atacar, capturar, reclutar, construir, licenciar.
3. **Fin de turno:** actúan Orden de Hierro, Liga del Cuervo y Bastión del Norte.
4. **Evento cada tres turnos:** decisión con coste y efecto inmediato.
5. **Comprobaciones:** eliminación, control total, derrota del jugador o turno 30.

La partida no avanza hasta que el jugador resuelve un evento: la decisión es obligatoria.

---

## 3. Mapa y territorio

- 13 columnas × 9 filas = **117 hexágonos**.
- Terrenos transitables: llanura (coste 1), bosque (2), colinas (2).
- Intransitables: montaña y río.
- Generación por semilla con clusters, castillos forzados a llanura y conectividad garantizada.
- El **dominio** de un castillo (su hexágono y los seis vecinos) define sus ingresos.
- La **Corona de Hierro** está en el centro, con murallas 2 y una guarnición fuerte: es el premio estratégico.

### Castillos

| Castillo | Dueño inicial | Muros | Notas |
| --- | --- | --- | --- |
| Aldoria | Jugador | 0 | Capital |
| Bastión Rojo | Orden de Hierro | 0 | Capital |
| Puerto Cuervo | Liga del Cuervo | 0 | Capital |
| Torre Blanca | Bastión del Norte | 0 | Capital |
| Corona de Hierro | Neutral | 2 | +2 oro y +1 trigo extra |
| Vado Gris | Neutral | 1 | Guarnición menor |
| Puente Viejo | Neutral | 1 | Guarnición menor |

Cada castillo controlado mantiene una **guarnición local** de `1 + murallas` compañías. La guarnición defiende solo cuando no hay un ejército acampado; el ejército siempre es la primera línea.

---

## 4. Economía

### Ingresos por castillo

Base: 4 oro, 3 trigo, 1 madera. Después:

- llanura o río en el dominio: +1 trigo;
- bosque: +1 madera;
- colinas: +1 oro;
- capital: +1 oro;
- Corona de Hierro: +2 oro, +1 trigo;
- mercado: +2 oro por nivel;
- granero: +2 trigo por nivel.

### Mantenimiento

- Lancero y arquero: 1 trigo.
- Jinete y ariete: 2 trigo.
- Si el trigo no cubre el mantenimiento, desertan compañías empezando por el ejército más grande.

### Costes

| Unidad | Oro | Trigo | Madera | Ataque | Defensa | Mov. |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lancero | 18 | 8 | 0 | 5 | 6 | 2 |
| Arquero | 24 | 8 | 5 | 7 | 4 | 2 |
| Jinete | 34 | 14 | 0 | 9 | 5 | 3 |
| Ariete | 38 | 12 | 20 | 4 | 3 | 1 |

| Edificio | Oro | Madera | Efecto |
| --- | ---: | ---: | --- |
| Murallas | 30 | 12 | +15% defensa por nivel; +1 guarnición |
| Mercado | 26 | 8 | +2 oro por nivel |
| Granero | 22 | 12 | +2 trigo por nivel |

Cada castillo permite **un reclutamiento** y **una construcción** por turno. Las mejoras tienen nivel máximo 2 y coste creciente.

Límite de ejército: **8 compañías**. Los ejércitos aliados en la misma casilla se fusionan si no superan el límite.

---

## 5. Combate

- Solo se ataca desde una casilla **adyacente**; el ataque consume todo el movimiento restante.
- Hasta 8 rondas; si el defensor sigue en pie, el atacante es rechazado.
- Modificadores:
  - bosque: ×1.10 defensa;
  - colinas: ×1.20 defensa;
  - murallas: ×(1 + 0.15 × nivel) defensa;
  - caballería atacante: +2% por jinete en llanura;
  - ariete atacante contra castillo: +12% por ariete.
- Las bajas se aplican por umbrales de daño; las unidades más baratas caen primero.
- Al ganar contra un castillo, este se captura: la guarnición se disuelve y las murallas bajan un nivel.
- Un castillo **sin defensores** se captura simplemente entrando en él.

La interfaz muestra una estimación **antes** de atacar: fuerza atacante y defensora, probabilidad de victoria simulada, rondas esperadas y modificadores relevantes (bosque, colinas, murallas, caballería, arietes). El ataque se confirma en un modal; cancelar no consume movimiento. La estimación es orientativa: el combate real se resuelve con el RNG guardado.

La etiqueta cualitativa puede ser *Victoria clara*, *Ligera ventaja*, *Duelo incierto*, *Arriesgado* o *Muy desfavorable*.

---

## 6. Facciones e IA

| Facción | Personalidad | Sesgo |
| --- | --- | --- |
| Jugador | — | Decisiones humanas |
| Orden de Hierro | Agresiva | Ataca con menos ventaja, prioriza murallas y caballería |
| Liga del Cuervo | Mercantil | Exige más ventaja, invierte en mercados y arqueros |
| Bastión del Norte | Defensiva | Muy cauta, refuerza murallas y graneros |

La IA **no recibe recursos ocultos**. Sus decisiones se registran en la crónica con una razón legible («ve débil Torre Blanca y busca una conquista»). La dificultad modula el umbral de ataque:

- Fácil: +0.16 de cautela.
- Normal: sin modificación.
- Difícil: −0.10, más agresiva.

Además, la IA:
- en los turnos 1–6 no cruza medio mapa para saquear una capital: prioriza los castillos neutrales cercanos y deja los capitales rivales para más adelante;
- recluta hasta dos unidades por turno si puede pagarlas;
- construye en el castillo de primera línea;
- no abandona un castillo propio si una amenaza superior está a dos casillas;
- se repliega si el ataque resulta inválido.

---

## 7. Eventos

Se disparan en los turnos 3, 6, 9, … sin repetir hasta agotar el catálogo. Cada evento ofrece 2–3 opciones con coste y consecuencia explícitos.

Catálogo: cosecha, mercader de caballos, fiebre, espía, invierno, juramento nobiliario, bandidos, Corona de Hierro, desertores y cantera.

---

## 8. Victoria y puntuación

- **Victoria inmediata:** controlar los 7 castillos.
- **Victoria por eliminación:** ser el único reino con castillos o ejércitos.
- **Derrota:** perder todos los castillos y ejércitos.
- **Turno 30:** gana la puntuación; empate si hay igualdad exacta.

Puntuación:

```
castillos × 120 + fuerza de ejércitos × 2 + oro + trigo/2 + madera/2
```

La fuerza usa el poder de combate de cada unidad (5/7/9/4).

---

## 9. Interfaz

- **Menú:** continuar, nueva guerra, cómo jugar, créditos.
- **Pantalla de juego:** barra de recursos, mapa SVG, panel de selección/acciones, crónica y ranking.
- **Mapa:** zoom, arrastre, tooltips, dominios tintados, marcadores de ejército y anillo de la Corona.
- **Modales:** evento, confirmación de ataque, combate, ayuda, pausa y resultado final.
- **Feedback:** toasts, pips de movimiento, guarniciones visibles y razones de la IA.
- **Aviso de amenaza:** banda roja cuando un ejército rival puede superar la defensa de un castillo del jugador, con reino y distancia.
- **Accesibilidad:** foco visible, `prefers-reduced-motion`, etiquetas ARIA en botones y mapa.

---

## 10. Alcance y recortes conscientes

Incluido en v1.0:

- Una partida completa de 30 turnos.
- 4 facciones, 7 castillos, 4 unidades, 10 eventos.
- Estimación y confirmación antes de atacar; aviso de amenaza sobre castillos.
- Guardado, exportación e importación.
- Sonido sintetizado con interruptor.
- Ayuda integrada y pista de primer turno.

Fuera de v1.0 (no bloquea la entrega):

- Tutorial contextual paso a paso.
- Campaña, progresión meta o desbloqueos.
- Multijugador.
- Editor de mapas.
- Guardado en la nube.
- Arte externo o música.

---

## 11. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Partidas largas o bola de nieve | Límite de 30 turnos, puntuación, mantenimiento y guarniciones |
| IA predecible o injusta | Personalidades, umbrales distintos, crónica explicativa, sin trampas |
| Derrota temprana frustrante | Capital con guarnición, muros accesibles, dificultad fácil más cauta |
| Interfaz confusa | Tooltips, colores de alcance, panel contextual y ayuda |
| Pérdida de progreso | Autoguardado tras cada acción, exportación JSON |
| Estado no serializable | El motor no toca DOM ni clases; pruebas de ida y vuelta |
