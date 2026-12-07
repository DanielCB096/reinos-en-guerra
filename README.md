# REINOS EN GUERRA

Juego de estrategia por turnos para navegador. Siete castillos, tres reinos rivales y treinta turnos para imponer tu corona.

> Estado: **v1.0 cerrada y validada en una primera partida humana**. Motor determinista, interfaz completa, guardado local, exportación/importación y 28 pruebas automatizadas en verde.

**Repositorio:** <https://github.com/DanielCB096/reinos-en-guerra>

```powershell
git clone https://github.com/DanielCB096/reinos-en-guerra.git
cd reinos-en-guerra
npm install
npm run dev
```

---

## Cómo jugar

1. Instala dependencias y arranca el servidor:

   ```powershell
   npm install
   npm run dev
   ```

2. Abre `http://localhost:5173/`.
3. Pulsa **Forjar un reino**, elige nombre, semilla opcional y dificultad.
4. Selecciona tu ejército y haz clic en un hexágono:
   - **dorado**: movimiento;
   - **rojo**: ataque adyacente. Antes de atacar verás fuerza atacante/defensora, probabilidad estimada y modificadores; confirma o cancela.
5. En tus castillos puedes **reclutar** una unidad y **construir** una mejora por turno.
6. Pulsa **Fin del turno** (o `Enter`) para que actúen los tres rivales.
7. Si un ejército rival amenaza uno de tus castillos, aparecerá una banda roja de aviso sobre el mapa.

### Objetivo

- Controlar los **7 castillos**, o
- liderar la puntuación al terminar el **turno 30**.

Si pierdes todos tus castillos y ejércitos, la partida termina.

### Atajos

| Tecla | Acción |
| --- | --- |
| `Enter` | Terminar el turno |
| `Esc` | Cerrar modal / cancelar selección |
| Rueda | Zoom del mapa |
| Arrastrar | Mover el mapa |

---

## Sistemas

- **Mapa hexagonal** de 13 × 9 con llanuras, bosques, colinas, montañas y ríos.
- **4 facciones**: jugador + 3 IAs con personalidad agresiva, mercantil y defensiva.
- **7 castillos**: 4 capitales, 3 neutrales y la Corona de Hierro en el centro.
- **3 recursos**: oro, trigo y madera.
- **4 unidades**: lancero, arquero, jinete y ariete.
- **Economía con tensión**: ingresos por dominio, mantenimiento de tropas y deserción si falta trigo.
- **Combate por rondas** con modificadores de terreno, murallas, caballería en llanura y arietes contra castillos.
- **Estimación previa al ataque** con probabilidad de victoria, fuerza de ambos bandos y modificadores; confirmación obligatoria antes de combatir.
- **Aviso de amenaza** cuando un ejército rival puede superar la defensa de uno de tus castillos.
- **Guarniciones**: cada castillo recluta defensores locales con el tiempo; las murallas amplían su límite.
- **10 eventos de reino** con decisiones y costes reales, disparados cada tres turnos.
- **Guardado automático** en `localStorage`, exportación e importación JSON.
- **Crónica legible** de las decisiones de la IA, batallas, capturas y economía.

---

## Comandos

```powershell
npm run dev       # servidor de desarrollo
npm run build     # comprobación de tipos + build de producción
npm run preview   # sirve dist/
npm test          # 28 pruebas Vitest
npm run check     # tsc + tests
npm run sim 1207  # simulación de una partida IA vs IA
npm run balance   # 30 partidas con jugador-bot y reparto de victorias
npm run openings  # ritmo de apertura: primera conquista y capitales perdidas
```

---

## Estructura

```
src/
  engine/          motor puro y determinista (sin DOM)
    types.ts       modelo de datos y constantes
    rng.ts         generador mulberry32
    hex.ts         coordenadas, vecinos, distancia, Dijkstra
    terrain.ts     generación de clusters de terreno
    map.ts         mapa, castillos, facciones, rendimiento
    combat.ts      resolución de batallas
    events.ts      catálogo de eventos
    helpers.ts     economía, guarniciones, utilidades
    actions.ts     mover, atacar, capturar, reclutar, construir
    ai.ts          heurísticas de las tres personalidades
    endgame.ts     puntuación, eliminación y victoria
    game.ts        creación de partida, turnos y eventos
    save.ts        serialización, localStorage, validación
  ui/
    app.ts         controlador de pantalla y eventos
    mapView.ts     mapa SVG
    audio.ts       efectos sintetizados WebAudio
    util.ts        utilidades de presentación
  main.ts          punto de entrada
  styles.css       identidad visual medieval y responsive
tests/
  engine.test.ts   28 pruebas del motor
scripts/
  sim.ts           simulación larga
  balance.ts       análisis de equilibrio por semillas
  openings.ts      análisis de apertura y amenazas a la capital
docs/              documentación de diseño, arquitectura y pruebas
```

---

## Documentación

- [`docs/GDD.md`](docs/GDD.md) — diseño, economía, combate, facciones y alcance.
- [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) — motor, estado, módulos y persistencia.
- [`docs/DECISIONES.md`](docs/DECISIONES.md) — registro de decisiones técnicas y de diseño.
- [`docs/PRUEBAS.md`](docs/PRUEBAS.md) — pruebas, build, equilibrio y verificación manual.
- [`docs/PROGRESO.md`](docs/PROGRESO.md) — estado e historial del proyecto.
- [`docs/COLABORACION-IA.md`](docs/COLABORACION-IA.md) — rondas con ChatGPT y evaluación.
- [`docs/PLAYTEST.md`](docs/PLAYTEST.md) — protocolo de validación con partidas humanas.
- [`docs/CIERRE-v1.0.md`](docs/CIERRE-v1.0.md) — acta de cierre y alcance congelado.

---

## Guardado

- Clave: `reinos-en-guerra:save:v1`.
- Versión de esquema: `SAVE_VERSION = 1`.
- El estado es JSON puro: se puede exportar desde el menú de partida y volver a importar en otro navegador.
- La importación valida estructura, versión, facciones, casillas y castillos antes de aceptar el archivo.

---

## Créditos

- **Desarrollo y diseño técnico:** DeepSeek / OpenCode.
- **Dirección de producto y revisión crítica:** ChatGPT.
- **Propiedad y decisión final:** Daniel.

Mapa, interfaz y sonido se generan en el propio juego. Sin recursos externos, sin cuentas y sin conexión obligatoria.
