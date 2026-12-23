# Habits · Fase 4 · Hoy y rutinas

22 de diciembre de 2026 · Rama local `codex/fase-4`. La versión pública permanece en [fase 3](RESULTADOS_FASE_3.md). La [migración de la fase 4](../supabase/migrations/20261223001000_routine_editor.sql) se probó únicamente en PostgreSQL temporal.

## Avances

- **Hoy** muestra progreso por hábito, permite ocultar los completados, abrir la creación de hábitos y retomar el primer paso pendiente. Las franjas de mañana, tarde y noche se ordenan como 06:00, 12:00 y 18:00 locales. Los horarios vacíos y «Cualquier momento» van al final. El orden manual de las tarjetas se conserva por cuenta en el navegador y mantiene las posiciones de rutinas ocultas.
- **Tarjetas** muestran la fecha y posición del paso, permiten cerrar, saltar, confirmar, deshacer y editar una cantidad exacta. La escritura comprueba la revisión para detectar cambios simultáneos. El incremento configurable se aplica también desde el teclado.
- **Rutinas** permite añadir pasos existentes o crear hábitos diarios de tipo «Construir», previsualizar el orden, arrastrar, mover por teclado, renombrar, duplicar y desactivar. Las rutinas duplicadas comparten los hábitos. El guardado es transaccional. En cuentas activas las rutinas sustituyen los enlaces antiguos como fuente del orden de pasos.
- **Hábitos** incorpora vista previa, fecha inicial para altas, duplicación, opción sin categoría y un archivo recuperable. Desde el archivo se puede restaurar o mover a la papelera. La papelera conserva el historial y admite restauración. Reiniciar rachas sigue siendo independiente.
- **Accesibilidad** incorpora foco visible y elige texto blanco o negro según la luminancia del color en el calendario.

## Evidencia

| Escenario | Resultado |
|---|---|
| R17 | En Chromium se crearon dos hábitos dentro de una rutina, se cambió el orden con Enter y se completó el primer paso. Una segunda sesión de 360 px retomó el pendiente. El servidor HTTP se simuló. PostgreSQL verificó por separado el orden y la reversión completa ante un paso ajeno. |
| R18 | En Chromium a 360 px se registró una unidad, se archivó el hábito, se movió a la papelera y se restauró. Hoy conservó el avance de 1/5. En PostgreSQL se archivó y restauró un hábito y se comprobó el total de registros. El reinicio conserva los registros y Vitest verifica el récord. Se rechazó una edición de cantidad con revisión antigua. |
| R19 | El filtro «Cualquier momento» incluyó la rutina creada sin hora en Chromium. Vitest confirmó que guardar sin categoría conserva el valor nulo, que dos rutinas comparten un único cumplimiento diario y que los horarios vacíos y «Cualquier momento» se ordenan igual. |

Se ejecutaron `npm run typecheck`, `npm run lint`, `npm run test:unit` (35 pruebas), `npm run test:db`, `npm run build:e2e`, `npm run test:e2e` (12 escenarios) y `npm run build`.

## Antes de publicar

1. Se unificaron los estados vacíos de hábitos y rutinas y se adaptaron los controles para pantallas estrechas. Queda revisar la coherencia visual general y el contraste en dispositivos físicos. La eliminación definitiva del historial se mantiene fuera de la interfaz hasta disponer de exportación.
2. Ensayar la migración de la fase 4 en una copia de Supabase con el historial de la fase 3. Verificar las rutinas importadas y las políticas de acceso con dos usuarios. Las versiones anteriores a la edición se conservan por fecha. Las modificaciones del mismo día reemplazan la composición de ese día.
3. Coordinar la instalación de la migración y la publicación de la interfaz. Antes de aplicar el SQL nuevo, las funciones de edición de rutinas, restauración, cantidades exactas y papelera de esta rama requieren la base de pruebas. No probarlas contra el proyecto activo de fase 3.
