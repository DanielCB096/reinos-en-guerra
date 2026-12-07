# Acta de cierre — REINOS EN GUERRA v1.0

Fecha: 30 de noviembre de 2026  
Decisión: **v1.0 terminada y congelada**  
Validación: partida humana completa + revisión final de ChatGPT

---

## 1. Declaración

REINOS EN GUERRA v1.0 se considera **terminada** dentro del alcance planificado. No tiene bugs bloqueantes conocidos y no se le añadirán sistemas, unidades, edificios, mapas ni modos nuevos en esta versión.

El alcance queda congelado. Cualquier cambio futuro debe apoyarse en evidencia de una partida real: un bug reproducible, una confusión concreta de interfaz o un desequilibrio medido.

---

## 2. Qué incluye

- Partida completa de 30 turnos con victoria por conquista, eliminación o puntuación.
- Mapa hexagonal de 13 × 9, 4 facciones y 7 castillos.
- Economía de oro, trigo y madera con mantenimiento y deserción.
- 4 unidades, combate por rondas, terreno, murallas, caballería y arietes.
- Guarniciones locales y captura de castillos.
- 10 eventos de reino con decisiones y costes.
- IA con tres personalidades y crónica explicativa.
- Estimación y confirmación antes de atacar.
- Aviso de amenaza sobre castillos del jugador.
- Guardado automático, exportación e importación JSON.
- Ayuda integrada, sonido opcional y diseño responsive.
- Dificultades fácil, normal y difícil.

---

## 3. Evidencia

| Comprobación | Resultado |
| --- | --- |
| `npm run check` | 28/28 pruebas en verde, `tsc` limpio |
| `npm run build` | Build de producción correcto |
| Verificación en navegador | Menú, partida, ataque, captura, evento, guardado, recarga y aviso de amenaza |
| Equilibrio con jugador-bot | 60 % de victorias, 28,4 turnos de media |
| Ritmo de apertura | Primera conquista neutral en T4,7; capital perdida en 11/30 partidas |
| Partida humana | Difícil, derrota por puntuación en T30 (559–433); comprensión y decisiones buenas; repetiría |

---

## 4. Veredicto de ChatGPT

> «Sí. Estoy de acuerdo en cerrar la validación humana y mantener REINOS EN GUERRA v1.0 sin cambios de diseño.»

> «La partida produjo tres resultados deseables: comprensión, decisiones significativas y rejugabilidad.»

> «No tenemos evidencia de que el combate o el asedio estén defectuosos. No debemos corregir una decisión estratégica válida convirtiéndola en una mecánica más fácil.»

> «[DECISIÓN DE CHATGPT] Se mantiene v1.0 sin cambios. Congela el alcance y prepara el cierre técnico/documental de la versión. No hagas modificaciones preventivas.»

---

## 5. Fuera de alcance

No forman parte de v1.0 y no se consideran deuda pendiente:

- Campaña o progresión meta.
- Multijugador.
- Editor de mapas.
- Guardado en la nube.
- Arte o música externos.
- Tutorial contextual paso a paso.
- Más de una ranura de guardado.
- Pruebas end-to-end automatizadas de la interfaz.

---

## 6. Limitaciones conocidas (no bloqueantes)

- Una sola ranura de guardado.
- Exportación/importación validada por el serializador, no por el diálogo del navegador.
- Prueba manual solo en Chromium/Edge.
- Equilibrio medido con bot y una partida humana; no es evidencia estadística amplia.
- La estimación previa al ataque es orientativa y no garantiza el resultado exacto.

---

## 7. Cómo ejecutar y entregar

```powershell
npm install
npm run check
npm run build
npm run preview
```

- Desarrollo: `npm run dev` → `http://localhost:5173/`.
- Entrega: servir `dist/` con cualquier servidor estático.
- No requiere backend, cuentas ni conexión.

---

## 8. Criterio para reabrir

Solo se reabre el desarrollo si aparece:

1. Un bug reproducible que impida jugar o guardar.
2. Una confusión de interfaz observada en una partida real.
3. Un desequilibrio medido con varias partidas, no una impresión aislada.

Las ideas de ampliación se registran para una versión posterior; no se mezclan con el cierre de v1.0.
