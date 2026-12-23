# Habits · Fase 4 · Hoy y rutinas

22 de diciembre de 2026 · Fase 4 en `main`. La [migración](../supabase/migrations/20261223023241_routine_editor.sql) quedó instalada en `supabase-habits` con la conexión Habits and expenses.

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

## Verificación de la entrega

Se revisaron capturas en Chromium a 1280 y 360 px. Se corrigió la transparencia que dificultaba leer los pasos, se ajustaron los controles móviles y se identificó la acción de archivar con su propio icono. Se comprobó que el editor no desborda a 360 px. No se probaron dispositivos físicos.

PostgreSQL temporal permitió ensayar migraciones, acceso entre cuentas y restauración. En producción se verificaron antes y después 17 hábitos, 3 rutinas, 17 pasos y 4 registros con idéntica huella del historial. Cero incidencias de migración y todas las tablas públicas con RLS. Solo el rol autenticado de los dos roles cliente puede ejecutar save_routine. No se hicieron escrituras de prueba en cuentas reales.

El asesor de Supabase señala las funciones con privilegios elevados, la ruta de búsqueda de prevent_habit_cycle y la protección de contraseñas filtradas. Las tablas privadas de journal permanecen cerradas a los clientes. Revisar los avisos por separado antes de cambiar permisos de funciones de autenticación.

## Publicación

El commit [b787fd9](https://github.com/DeibydBarragan/habits/commit/b787fd9) llegó a main. [GitHub Actions](https://github.com/DeibydBarragan/habits/actions/runs/51229332785) pasó y Vercel informó que finalizó el despliegue.

Referencias del asesor de Supabase para revisar [tablas privadas sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [ruta de búsqueda](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [ejecución anónima](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [ejecución autenticada](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) y [contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
