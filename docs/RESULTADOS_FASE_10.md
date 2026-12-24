# Fase 10 · ¿Qué hora conviene sugerir para un hábito diario?

Publicada en `main` con [3b46fd7](https://github.com/DeibydBarragan/habits/commit/3b46fd7d851ca7d217e7ffb4856df4ebf731c09f). Vercel confirmó el despliegue en producción y el acceso respondió HTTP 200. [Verificaciones de GitHub](https://github.com/DeibydBarragan/habits/actions/runs/51487132478).

**Decisión.** Conservar la regla de la fase 9. En el escenario con cambio de horario, el método ponderado obtuvo 39 aciertos de 50 frente a 35 de la fase 9 en el tramo de los días 29 a 84. En el patrón semanal igualó los 36 aciertos de la fase 9, pero cambió de hora 16 veces y la regla actual ninguna. La regla por día de semana acertó los 50 registros en ese escenario, aunque falló sus 13 sugerencias evaluables en el escenario irregular de hábitos antiguos.

## Alcance y reproducción

En producción había dos cumplimientos en una sola fecha y como máximo uno por hábito. Se consultaron solo recuentos agregados. No alcanzan el mínimo de siete fechas. Toda la comparación usa series ficticias sin notas ni identificadores. No se modificaron avisos ni se activó un piloto.

Ejecutá `npm ci` y luego `npm run evaluate:reminders` en la raíz. Las [pruebas](../tests/reminder-evaluation.test.ts) comparan la salida con esta tabla. El [experimento](../experiments/reminder-evaluation.ts) genera 84 días desde el lunes 5 de enero de 2026 en UTC. Simula las 8 todos los días, las 17 en fines de semana para el patrón semanal, un cambio de 8 a 18 desde el día 43 y horas irregulares entre 8, 9, 14 y 19 con semilla 1249. Falta un registro cada nueve días desde el quinto. El patrón escaso solo registra los lunes a las 8.

Cada día se calcula la propuesta con los 28 días anteriores, sin observar ese día ni el futuro. Se conserva la hora configurada de las 9 si hay menos de siete registros, falta una mayoría del 60 % o gana una hora de silencio entre las 22 y las 7. La fase 9 usa la función real de la aplicación. La regla semanal cuenta solo el mismo día de la semana y exige dos ejemplos de ese día. La ponderada multiplica el peso por tres para los últimos siete días y por cuatro si coincide el día semanal. No produce probabilidades que requieran calibración.

## Resultados sintéticos

Cada celda muestra **aciertos totales · aciertos sobre sugerencias evaluables · días con sugerencia · cambios de hora**. Los aciertos totales incluyen la hora configurada cuando la regla se abstiene. La fracción solo incluye propuestas distintas de las 9 con registro ese día. El guion indica que no hay casos evaluables. Se cuentan propuestas sobre 28 o 56 días y cambios entre 27 o 55 pares consecutivos dentro del tramo. La configuración permanece fija.

| Patrón | Antigüedad | Días con registro | Configurado | Fase 9 | Día semanal | Ponderado |
|---|---|---:|---:|---:|---:|---:|
| Estable | 1–28 | 25 | 0 · — · 0 · 0 | 18 · 18/18 · 20 · 1 | 11 · 11/11 · 12 · 5 | 18 · 18/18 · 20 · 1 |
| Estable | 29–84 | 50 | 0 · — · 0 · 0 | 50 · 50/50 · 56 · 0 | 50 · 50/50 · 56 · 0 | 50 · 50/50 · 56 · 0 |
| Semanal | 1–28 | 25 | 0 · — · 0 · 0 | 13 · 13/18 · 20 · 1 | 11 · 11/11 · 12 · 6 | 13 · 13/14 · 15 · 6 |
| Semanal | 29–84 | 50 | 0 · — · 0 · 0 | 36 · 36/50 · 56 · 0 | 50 · 50/50 · 56 · 15 | 36 · 36/38 · 42 · 16 |
| Cambio | 1–28 | 25 | 0 · — · 0 · 0 | 18 · 18/18 · 20 · 1 | 11 · 11/11 · 12 · 5 | 18 · 18/18 · 20 · 1 |
| Cambio | 29–84 | 50 | 0 · — · 0 · 0 | 35 · 35/46 · 52 · 2 | 33 · 33/47 · 52 · 6 | 39 · 39/46 · 51 · 2 |
| Irregular | 1–28 | 25 | 3 · — · 0 · 0 | 3 · — · 0 · 0 | 5 · 2/3 · 4 · 5 | 4 · 1/3 · 4 · 7 |
| Irregular | 29–84 | 50 | 15 · — · 0 · 0 | 15 · — · 0 · 0 | 10 · 0/13 · 13 · 21 | 15 · — · 0 · 0 |
| Escaso | 1–28 | 4 | 0 · — · 0 · 0 | 0 · — · 0 · 0 | 0 · — · 0 · 0 | 0 · — · 0 · 0 |
| Escaso | 29–84 | 8 | 0 · — · 0 · 0 | 0 · — · 0 · 0 | 0 · — · 0 · 0 | 0 · — · 0 · 0 |

## Límites y costo

La simulación favorece a las alternativas porque la mayoría de los patrones nunca registra a las 9. En hábitos nuevos y estables, las siete primeras observaciones se usan para reunir historial. En el patrón escaso nunca se alcanza el umbral. Una coincidencia horaria no demuestra que enviar un aviso aumente el cumplimiento. Una edición tardía también puede distorsionar la hora observada.

Cada cálculo revisa una ventana de hasta 28 días y agrupa hasta 24 horas. La simulación local recorre la serie para extraer cada ventana. No agrega servicios, llamadas ni costos de ejecución a producción.

**Seguimiento pendiente de evidencia real.** Aceptación, cumplimiento en la siguiente ocasión programada tras aceptar y descarte del aviso son desconocidos. El cálculo de prueba excluye resultados desconocidos de cada denominador. Si se reúne historial suficiente y una comparación temporal real muestra una mejora sostenida, se podría ofrecer una prueba voluntaria con explicación de cada sugerencia, confirmación al guardar y opción de restaurar el horario anterior.
