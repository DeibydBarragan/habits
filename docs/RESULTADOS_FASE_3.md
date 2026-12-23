# Habits · Fase 3 · Historial y migración

22 de diciembre de 2026 · Publicada en [main](https://github.com/DeibydBarragan/habits/commit/9a7245e643d60dffd2d68207a9a15aba96adc4d1) y activa en [producción](https://habits-gamma-ten.vercel.app). [GitHub Actions](https://github.com/DeibydBarragan/habits/actions/runs/51199927608) terminó correctamente.

## Activación en Supabase

Se verificaron la referencia de `supabase-habits`, las cuatro tablas originales, sus políticas y restricciones y PostgreSQL 17. Se guardó una copia por cuenta en `journal.pre_phase3`, dentro de la misma base y sin acceso desde el cliente. La restauración externa con pg_dump se ensayó únicamente con datos sintéticos.

Las migraciones registradas son `20261223000043`, `20261223000114` y `20261223000156`. Las cuatro restricciones de propietario quedaron validadas. La cuenta única se preparó dos veces con `America/Bogota` según la hora del equipo. Se verificó la igualdad de los 17 hábitos y 4 registros originales del 7 de diciembre, incluidos estados, fechas y cantidades, y se obtuvieron 17 versiones, 3 rutinas, 17 pasos y 5 mediciones. No quedaron incidencias ni registros sin versión. Se activó la cuenta después del despliegue de Vercel con `HABITS_PHASE3=1`. Se comprobó la activación por SQL. No se escribieron registros de prueba en producción. Las cuentas nuevas requieren preparación y activación propias.

## Qué se comprobó

| Caso del [plan](PLAN_IMPLEMENTACION.md) | Evidencia en el entorno aislado |
|---|---|
| 3.1 · Respaldo | Tres cuentas sintéticas, 14 hábitos y 2.251 registros entre 2024-01-01 y 2025-03-25. Se restauraron con `pg_restore` dos copias de `pg_dump`, antes y después del cambio. Se cotejaron claves, fechas, estados, cantidades, JSON e inventario. |
| R12 · Dos sesiones | Dos procesos de PostgreSQL incrementaron la misma fecha desde cero y recibieron 1 y 2. Reenviar el primer identificador conservó el total 2. Se rechazaron una edición con revisión antigua y un segundo intento de deshacer. El navegador verificó el incremento y la reversión con una API simulada. |
| R13 · Aislamiento | La cuenta principal vio sus 2.250 registros. La segunda vio su único registro y ninguna rutina de la primera. Fallaron las referencias cruzadas y los intentos de modificar datos ajenos. Se protegieron las escrituras directas en cuentas activadas. |
| R14 · Historial | El resumen SQL devolvió diez hábitos con 180 cumplimientos y uno con 450. Vitest comprobó rachas de 180, 450 y 1.250 días, una edición antigua y un reinicio que conserva el récord. El ensayo con páginas de 137 filas recuperó 2.250 registros, incluidos los 319 de febrero de 2024. |
| R15 · Rutinas | Dos pasadas conservaron dos rutinas, cuatro pasos, un registro diario de C compartido por A y B, y 180 valores del contador original. Un enlace a un hábito archivado y una medición de un contador desconocido quedaron en `journal.issues`. La activación de esa cuenta se rechazó. Se rechazaron también pasos solapados. |
| R16 · Vigencias y reversión | Cinco incrementos cumplieron la meta de enero de 2025 y quedaron parciales frente a la meta de diez de febrero. En otra cuenta se escribió, se volvió al modo anterior, se editó y se reactivó conservando el cambio. Se bloqueó una reversión que habría ocultado versiones históricas. |

Pasaron ESLint, TypeScript, 31 pruebas de Vitest, las pruebas de PostgreSQL, 10 escenarios de Playwright en Chromium y la compilación de producción. [El ensayo SQL](../supabase/tests/test-db.mjs) ejecuta el esquema del repositorio y reemplaza únicamente la infraestructura de autenticación necesaria para los roles y `auth.uid()`. [El navegador](../e2e/access.spec.ts) usa un servidor HTTP local que simula Auth y PostgREST. La cobertura de ambos entornos se complementa. La prueba de navegador autenticada se realizó contra la API simulada.

## Comportamiento y límites

- La aplicación distingue la instalación de la [migración](../supabase/migrations/20261223000114_journal_history.sql) de la activación de cada cuenta. El servidor lee `HABITS_PHASE3`, desactivado por defecto. Con valor `1` consulta `journal_model()`. Si la cuenta está inactiva recibe el modelo anterior. Un error de consulta detiene la lectura.
- El detalle de los últimos seis meses de calendario se entrega por páginas ordenadas por fecha e identificador de hábito. Se verifica el total y se rechazan páginas duplicadas o incompletas. Los meses anteriores se descargan al abrirlos. Para rachas, las cuentas activadas reciben los cumplimientos anteriores agrupados por hábito. Los días ya cerrados sin éxito se evalúan con el calendario vigente. Cada edición vuelve a calcular la serie completa, con un coste proporcional a su duración.
- Una versión empieza en `valid_from` y termina al comenzar la siguiente. La fecha de fin de un paso es exclusiva. Las pausas incluyen ambas fechas. Los cambios del editor actual rigen desde el día de la cuenta. Se impide cambiar la estructura o unidad de los contadores que ya tienen un registro ese día. Los máximos de evitación admiten cero en cuentas activadas.
- El primer periodo se marca como estimado a partir de la creación o del primer registro anterior conocido. Las rutinas migradas empiezan en la fecha del miembro más reciente. Las metas y composiciones anteriores a los datos disponibles se desconocen. La marca `estimated` permite revisar el periodo. El editor visual de rutinas independientes corresponde a la fase 4.
- Reiniciar cuenta la racha desde hoy y conserva registros y récords. El control está oculto hasta activar la cuenta. Los reintentos del diario reutilizan el identificador en la sesión abierta. La cola persistente sin conexión corresponde a la fase 7.

## Reproducir las pruebas

Se usaron Node 22.18.0, npm 11.6.4 y PostgreSQL 17.6. El ensayo requiere las herramientas de servidor y cliente de PostgreSQL 15 o superior y un usuario local sin privilegios de administrador. En Windows se busca la instalación de la versión 17. En otras instalaciones se puede definir `PG_BIN` con la ruta a los binarios. Se crea un clúster temporal en la interfaz local, con puerto y clave propios. El script ignora las variables de conexión PostgreSQL del entorno.

```bash
npm ci
npm run lint
npm run typecheck
npm run test:unit
npm run test:db
npx playwright install chromium --only-shell
npm run build:e2e
npm run test:e2e
npm run build
```

## Activación por cuenta

1. Verificar proyecto, versión PostgreSQL, políticas, permisos, disparadores, claves y límites efectivos frente a [schema.sql](../supabase/schema.sql). Con acceso administrativo, guardar un respaldo recuperable y ensayar su restauración en un proyecto aislado. Ejecutar el [inventario](../supabase/inventory.sql) y custodiar el resultado fuera de Git. Identificar relaciones cruzadas, referencias archivadas, ciclos y contadores sin correspondencia.
2. Aplicar solo la migración incremental sobre el esquema existente en una transacción. Ensayarla primero en la copia. Revisar el tiempo de bloqueo de la tabla de registros al agregar la revisión UUID. Publicar el código compatible y configurar `HABITS_PHASE3=1` en el servidor una vez instaladas las funciones.
3. Elegir primero una cuenta de prueba y confirmar su zona IANA. Preparar una cuenta por transacción en un periodo de baja actividad. La preparación bloquea escrituras de hábitos y registros durante la copia. Las funciones de administración pertenecen al esquema privado `journal`. En los ejemplos de psql, `owner` y `zone` son variables definidas por el operador.

```sql
begin;
select journal.prepare(:'owner'::uuid, :'zone');
commit;
select kind, source_id, details from journal.issues where user_id = :'owner'::uuid;
```

4. Comparar el inventario por cuenta y día, las claves y las cantidades por contador. La preparación aborta si modifica datos originales. Documentar cualquier diferencia de porcentaje por recuperación de historial, días de descanso o pasos compartidos. Si no se explica, mantener la cuenta inactiva. Resolver las incidencias preservando el JSON y las decisiones originales. Corregir vigencias únicamente con evidencia, reconciliar los registros afectados y archivar la resolución antes de retirar cada incidencia revisada. Repetir la preparación y volver a comparar.
5. Activar la cuenta solo después de la conciliación. Comprobar en dos sesiones la concurrencia, el reintento, el calendario, los totales y el aislamiento antes de ampliar el lote. En proyectos con incidencias, diferir la tercera migración hasta conciliar todas las cuentas y validar las restricciones de propietario que se crearon con `NOT VALID` para conservar las anomalías preexistentes.

```sql
select journal.activate(:'owner'::uuid, true);
-- Después de revisar el conjunto completo
alter table public.habits validate constraint owner_category;
alter table public.habits validate constraint owner_next;
alter table public.habit_logs validate constraint owner_habit;
alter table public.habit_logs validate constraint owner_version;
```

## Reversión

Suspender modificaciones, obtener otro respaldo y conservar los recibos de `log_operations`. Comparar las operaciones posteriores con `habit_logs` y `counter_logs`. Si el modelo anterior representa el historial completo, ejecutar `select journal.activate(:'owner'::uuid, false);` y verificar la lectura y la edición en la misma cuenta. Las tablas nuevas permanecen disponibles. Mantener el indicador del servidor activo mientras haya cuentas migradas.

Si la función rechaza la reversión por versiones, cambios de pasos, objetivos de cero, rutinas independientes, pausas o reinicios, mantener las lecturas nuevas y corregir la incompatibilidad con las escrituras suspendidas. Restaurar una copia anterior en un entorno aparte y conciliar las operaciones posteriores antes de cualquier sustitución. Evitar sobrescribir la base activa con una copia antigua.
