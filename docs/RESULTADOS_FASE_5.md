# Habits · Fase 5 · Informes

Publicada en `main` con [7b9244e](https://github.com/DeibydBarragan/habits/commit/7b9244e) sobre la [fase 4](RESULTADOS_FASE_4.md). [GitHub Actions](https://github.com/DeibydBarragan/habits/actions/runs/51232070963) pasó y Vercel confirmó el despliegue. La fase 5 usa el esquema existente y no necesita otra migración de Supabase.

## Uso

En Informes, elegí un hábito o rutina y un periodo de 7, 30 o 90 días, mes, año, historial completo o fechas personalizadas. La URL conserva el modo, la selección y las fechas. Las flechas del calendario cambian a la vista del mes elegido. Para ver un año completo, elegí Año y abrí «Calendario del periodo y detalle diario».

El calendario carga el detalle del mes antiguo antes de habilitar la edición. En cuentas con historial versionado se puede modificar cada contador por separado y deshacer el último cambio del mes. Los cambios se reflejan en la vista mientras se guardan y se revierten si falla la operación. La descarga espera la confirmación y vuelve a comprobar la identidad de la cuenta.

## Cómo leer las cifras

- El cumplimiento divide los días logrados entre los logrados y fallados. Se excluyen descansos, fechas futuras y días pendientes. Un avance parcial de un día cerrado cuenta como fallo y conserva su cantidad.
- La variación en puntos porcentuales compara con el bloque inmediatamente anterior de igual duración. Si un bloque no tiene días evaluables se omite la diferencia. La racha y el récord se calculan hasta el cierre seleccionado. La media cuenta los logros de cada racha dentro del periodo y respeta protecciones y reinicios.
- La recuperación cuenta cuántos fallos fueron seguidos por un logro en la siguiente jornada evaluada. El último fallo sin jornada siguiente queda fuera del denominador. El resumen usa hasta siete días y solo compara semanas completas con datos. Los pasos pendientes no se interpretan como abandono.
- Los días perfectos y las categorías abarcan los hábitos activos de la cuenta. Cada hábito se cuenta una vez aunque se use en varias rutinas. Las semanas empiezan el lunes. La tabla diaria permite contrastar el resultado de cada paso con las cantidades.
- Los acumulados separan unidades y agrupan mediciones del mismo día. Un promedio considera los días con valor registrado y el otro solo los que además se lograron.

## Descargas y límites

CSV y JSON incluyen una fila por día programado, hábito y contador del elemento seleccionado. La fecha de la versión, la meta, la unidad y el indicador de versión estimada permiten interpretar registros anteriores. El campo recorded distingue la falta de registro de un valor cero. Para recalcular el cumplimiento de una rutina se agrupa por fecha y se usa day una sola vez. El CSV protege los textos que podrían leerse como fórmulas.

Ajustes ofrece un JSON completo antes de eliminar la cuenta, con hábitos archivados, papelera, categorías, registros y el modelo de versiones disponible. La descarga no elimina nada. La prueba utiliza datos simulados y no ejecuta la eliminación.

Informes lee las cantidades históricas en páginas de hasta 500 filas y comprueba el total. El coste inicial aumenta con el historial. Falta medir tiempos y memoria en cuentas grandes. Hoy y Hábitos mantienen sus consultas anteriores.

## Verificación

| Caso | Resultado |
|---|---|
| R18 | Se descargó y leyó el JSON de la cuenta con el hábito archivado, en papelera, y una unidad registrada. La restauración conservó el avance. |
| R20 | Chromium modificó de 2 a 5 el registro del 12 de abril de 2026. Para el 10–12 de abril se obtuvo 1/3, racha de 1 y +33,3 puntos frente al 7–9 de abril. Tras recargar se leyeron tres filas en cada formato con el valor corregido. Se revisó la captura móvil a 360 px. |
| R21 | Sin días evaluables aparece «Sin datos». Se probó también la ausencia de un periodo anterior evaluable. En ambos casos se omite la variación. |

Las pruebas de navegador usan el servidor local de Supabase simulado. No se editaron registros reales para validar informes.

Pasaron la comprobación de tipos, ESLint, 40 pruebas de Vitest, 13 escenarios de Chromium y la compilación de producción.
