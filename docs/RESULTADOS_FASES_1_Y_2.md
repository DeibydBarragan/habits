# Habits · Resultados de las fases 1 y 2

Revisión del 22 de diciembre de 2026. El [plan de implementación](PLAN_IMPLEMENTACION.md) define los escenarios R01–R11 y los criterios de aceptación.

| Entrega | Estado en Git | Evidencia local |
| --- | --- | --- |
| Fase 1 · Registros y métricas | [`1fecd98` en main](https://github.com/DeibydBarragan/habits/commit/1fecd98aee02258f2b628d270f43b4b4955ff03d) | 20 pruebas de Vitest, ESLint, TypeScript y compilación de producción |
| Fase 2 · Cuentas y calidad | [`e718d2c` en main](https://github.com/DeibydBarragan/habits/commit/e718d2ce184d805c16f91c9f79a5039e013472ee) | 25 pruebas de Vitest en total y 9 pruebas de Playwright en Chromium, repetidas dos veces |

## Fase 1

| Caso | Problema anterior | Resultado comprobado |
| --- | --- | --- |
| R01–R03 | El cálculo podía incluir días anteriores al comienzo o días de descanso. | El primer día completo cuenta 1/1. Hoy pendiente queda fuera del porcentaje. Las cadenas respetan la programación de sus pasos. |
| R04 | Un primer éxito podía proteger la racha antes de tiempo. | Dos éxitos consecutivos otorgan una protección. El fallo protegido conserva la racha y reduce el porcentaje. |
| R05 | Una fecha UTC podía cambiar el primer día local. | Se comprueba la fecha local de Bogotá y se rechazan fechas imposibles, futuras, anteriores al inicio o de descanso. |
| R06–R07 | Saltar podía marcar un fallo. Una respuesta tardía podía alterar la vista de otro día. | Saltar deja el paso pendiente. El guardado y la acción de deshacer quedan vinculados a la cuenta y al día. |
| R08–R09 | El avance parcial y los fallos de red podían distorsionar los valores visibles. | Las cantidades reales y las unidades se conservan. Si falla una edición, reaparece el dato confirmado. La edición de meses antiguos espera a que se complete la lectura. |

Los módulos de dominio están en [lib/domain](../lib/domain). El adaptador de registros conserva la marca numérica `__habits_partial_v1` en el JSON de contadores. Los registros anteriores mantienen su significado. Las rachas y récords se calculan sobre las últimas 180 fechas locales. El comienzo de una cadena se estima desde el inicio más reciente de sus integrantes. La ampliación del historial y las escrituras concurrentes corresponden a la fase 3.

## Fase 2

- **2.1** Se fijó Node.js 22.18.0 en `.nvmrc` y se verificó la instalación con `npm ci`. Inter se sirve desde el paquete local con [licencia SIL OFL](../public/inter-license.txt). ESLint falla ante cualquier aviso.
- **2.2** Los clientes de Supabase usan tipos del esquema público. Alta y edición comparten validaciones. Se verifican la sesión, el propietario, los enlaces a otras entidades, los ciclos, los horarios y las filas afectadas. Las acciones devuelven errores traducibles en español e inglés.
- **2.3** Hoy separa navegación por fecha, cola de tarjetas, contadores y registro de acciones. Hábitos separa filtros, tarjetas y categorías. Informes separa resumen, calendario y gráfico. Se retiraron `TodayChainView` y `CategoryQuickForm` después de comprobar que no tenían consumidores.
- **2.4** El registro distingue la sesión inmediata de la confirmación pendiente. Se añadieron reenvío, recuperación de contraseña, tratamiento de enlaces vencidos y recuperación ante errores de Google. Una lectura fallida permite reintentar. Si la vista ya tenía datos de esa cuenta, se conservan en memoria con la interacción desactivada hasta recuperar la consulta.
- **2.5** El [flujo de GitHub Actions](../.github/workflows/quality.yml) instala dependencias, comprueba lint y tipos, ejecuta Vitest, compila y prueba la navegación en Chromium. El flujo se verificó mediante sus comandos locales. La ejecución alojada queda pendiente de subir la rama.

### Qué se probó

[Vitest](../tests) cubre las 20 regresiones originales y cinco pruebas adicionales de validación y permisos. Se comprobaron sesiones ausentes, escrituras sin filas afectadas, accesos denegados, referencias ajenas, altas, ediciones, ciclos y entradas no válidas.

[Playwright](../e2e/access.spec.ts) ejecutó nueve escenarios dos veces, con 18 ejecuciones correctas. R10 cubre registro inmediato, confirmación pendiente, reenvío, cancelación y reintento de Google, recuperación de clave, enlaces vencidos, renovación de sesión, navegación y cierre de sesión. Incluye teclado y una vista móvil de 360 px en inglés y tema oscuro. R11 distingue una cuenta vacía de un error de lectura, conserva el último resultado al fallar una actualización y mantiene el formulario o el diálogo cuando falla una modificación o un borrado.

La aplicación se ejecutó con una compilación de producción de Next.js y un [servidor HTTP local](../e2e/supabase.mjs) que simula Auth y PostgREST. Las pruebas no envían correos reales, no acceden a Google y no modifican cuentas del proyecto.

## Comprobaciones en Supabase

**La fase 1 no requiere migración en el proyecto existente.** En el panel de `supabase-habits` se verificaron las columnas `habits.counters` y `habit_logs.counts` de tipo `jsonb`, además de las funciones `handle_new_user`, `prevent_habit_cycle` y `delete_my_account`. Las consultas de la API con `limit=0` devolvieron HTTP 200 para las 34 columnas de las cuatro tablas. Se comprobaron 3 columnas en perfiles, 6 en categorías, 16 en hábitos y 9 en registros.

El panel pasó de `Unhealthy` a `Healthy`. La clave local funcionó en las consultas de tablas y de configuración de Auth. El acceso por correo y Google está activo y el registro real requiere confirmación. La lista de redirecciones incluye `/auth/callback` en localhost y en el dominio de Vercel. Se mantuvieron las claves, la configuración, el esquema y los datos existentes.

El complemento de Supabase enumeró los proyectos de la otra conexión y denegó la generación remota de tipos. El endpoint de descripción OpenAPI devolvió HTTP 401. Los [tipos](../lib/supabase/database.types.ts) se generaron desde [schema.sql](../supabase/schema.sql) y se contrastaron las columnas con el proyecto real. Queda pendiente comparar el archivo con una exportación oficial de tipos de ese proyecto.

## Reproducción

Con Node.js 22.18.0 y npm 11.6.4, desde la raíz del repositorio, ejecutar en orden

```bash
npm ci
npm run lint
npm run typecheck
npm run test:unit
npx playwright install chromium --only-shell
npm run build:e2e
npm run test:e2e -- --repeat-each=2
npm run build
```

Las pruebas de navegador usan los puertos locales 43100 y 45432. La última compilación restaura la configuración habitual de la aplicación. La instalación limpia emitió avisos de obsolescencia para ESLint 9.39.5 y `whatwg-encoding` 3.1.1. El análisis de ESLint terminó con cero errores y cero avisos.

## Publicación y seguimiento de la fase 2

El 22 de diciembre se comprobó que `origin/main` apuntaba a `e718d2c`. [GitHub Actions](https://github.com/DeibydBarragan/habits/actions/runs/51173721795) terminó correctamente y [Vercel informó del despliegue completado](https://api.github.com/repos/DeibydBarragan/habits/commits/e718d2ce184d805c16f91c9f79a5039e013472ee/status). La [fase 3](RESULTADOS_FASE_3.md) continúa en una rama independiente.

Quedan pendientes dos comprobaciones con servicios reales.

- Comprobar con una cuenta de pruebas la entrega de correos, el acceso real con Google y la recuperación de contraseña en el mismo navegador que solicitó el enlace.
- Verificar con esa cuenta el guardado, la edición histórica y el cambio de fecha. Las comprobaciones remotas realizadas fueron de solo lectura.
