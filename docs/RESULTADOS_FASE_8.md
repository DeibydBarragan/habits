# Habits · Fase 8 · Accesibilidad y rendimiento

Publicada en `main` con `98a93df` y la corrección de pruebas `09b39c2`. La referencia de recuperación es la [fase 7](RESULTADOS_FASE_7.md), commit `7c10632`. Esta fase no cambia el esquema de Supabase ni el formato de IndexedDB.

## Qué cambia

- **Hoy** pide los registros de la fecha elegida. Las metas semanales y mensuales amplían la consulta hasta el inicio de la meta en curso. Al cambiar de fecha se solicita la agenda correspondiente.
- **Hábitos** calcula las rachas y los indicadores de rutina en el servidor con el detalle de los últimos 30 días y un resumen anterior. El cliente recibe los resultados sin el historial completo.
- **Informes** carga el intervalo elegido, el anterior para comparar y el resumen de cumplimientos previos para las rachas. Cambiar de periodo vuelve a consultar el servidor. La exportación completa de Ajustes sigue disponible.
- Se reutiliza la lectura de usuario y perfil dentro de la petición. No se añadieron índices. Los temporizadores de interfaz y reintento local se conservan. No se encontraron refrescos periódicos de datos a 5 u 8 segundos. Los avisos de lectura del servidor usan identificadores fijos y omiten los datos de la cuenta.
- Los diálogos nativos mantienen el foco dentro de la capa activa y lo devuelven al cerrar. El selector admite flechas, Enter y Escape. Se añadieron nombres accesibles a los subcontadores y gráficos, se ajustaron los colores y el movimiento reducido y se sincronizó el idioma del documento. El Service Worker usa la caché estática v3.

## R28 y R29

[Chromium](../e2e/accessibility.spec.ts) comprobó el foco al entrar en el diálogo, abrir el selector, recorrer opciones y salir con dos pulsaciones de Escape. [Guidepup](../tests/reader.test.tsx) leyó el nombre y el valor del selector y los datos del gráfico en ES y EN. Es un lector virtual sobre DOM simulado. La prueba no cubre la experiencia completa en NVDA, VoiceOver o TalkBack.

Se probaron Hoy, Hábitos, Informes y Ajustes en español e inglés, con tema claro y oscuro y anchos de 360, 390, 768 y 1440 px. Las 64 combinaciones se comprobaron sin desbordamiento horizontal del documento. Las [12 muestras de color](../tests/contrast.test.ts) alcanzaron un contraste mínimo de 4,5 a 1 con el texto blanco o negro elegido. Esta comprobación se limita a la paleta y no certifica toda la aplicación.

Tras ajustar el espacio entre la fecha y la sincronización se repitieron los siete escenarios de accesibilidad y rendimiento. Se revisaron las capturas de [móvil en español](fase-8/es360.png) y [escritorio en inglés](fase-8/en1440.png).

## R30 · Medición de Hoy

[Prueba reproducible](../e2e/performance.spec.ts) con Chromium a 390 × 844, movimiento reducido, zona America/Bogota, compilación de producción local y [Supabase simulado](../e2e/supabase.mjs). Cada hábito tiene un registro por día hasta ayer. El día consultado empieza vacío y se añade un incremento. La referencia es el código de la fase 7 con el mismo generador sintético. Para repetir la referencia se omite la aserción de una sola página sin filas.

| Hábitos | Días | Peticiones REST | Filas de historial | Bytes comprimidos | Carga en ms | Registro en ms |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 30 | 5 → 5 | 300 → 0 | 23 377 → 6 615 | 71 → 53 | 150 → 91 |
| 10 | 450 | 8 → 5 | 1 750 → 0 | 99 526 → 6 616 | 121 → 55 | 76 → 91 |
| 50 | 30 | 7 → 5 | 1 500 → 0 | 89 047 → 8 655 | 105 → 71 | 111 → 128 |
| 50 | 450 | 22 → 5 | 8 750 → 0 | 470 031 → 8 652 | 326 → 67 | 107 → 118 |

Cada par muestra antes y después en una ejecución de referencia. Se midieron peticiones a PostgREST, el cuerpo comprimido del documento de navegación, el tiempo hasta `loadEventEnd` y el tiempo desde la acción hasta ver Deshacer. Se excluyen autenticación del recuento REST y recursos estáticos de los bytes. Son muestras locales con caché de recursos caliente. Los tiempos varían entre ejecuciones y no permiten afirmar una mejora general al guardar. El caso mayor redujo un 98,2 % los bytes del documento. La respuesta de `journal_model` aún incluye versiones y sesiones. Las cuentas con muchas sesiones o metas flexibles pueden transferir más datos.

## Validación en limpio

Se exportó el índice de Git a una carpeta temporal sin `.env.local` y se instalaron las dependencias con `npm ci`. Pasaron TypeScript, ESLint, las 60 pruebas unitarias, las migraciones y restauración en PostgreSQL temporal, la compilación aislada y los 28 escenarios de Chromium. El escenario R17 incluyó completar la rutina con el teclado en una segunda sesión. También pasó la compilación de producción del proyecto. No se usaron credenciales de usuarios reales para medir ni para probar la escritura.

Para repetir las mediciones, ejecutar `npm run build:e2e` seguido de `npm run test:e2e -- performance.spec`. Cada caso imprime sus resultados con la etiqueta R30. Para revisar los anchos y el foco, ejecutar `npm run test:e2e -- accessibility.spec`. Las capturas de Hoy se generan en `test-results`.

## Publicación y recuperación

[La rama pasó GitHub Actions](https://github.com/DeibydBarragan/habits/actions/runs/51270187051). La vista previa compiló, pero el acceso devolvió HTTP 500 al faltar la configuración de Supabase en ese entorno. Se mantuvieron las variables de producción limitadas a producción. Tras las pruebas con cuentas sintéticas se publicó directamente en Vercel, sin piloto con usuarios. El despliegue de producción quedó en estado READY y [el acceso](https://habits-gamma-ten.vercel.app/login) respondió HTTP 200.

En los dos intentos de la [primera ejecución de main](https://github.com/DeibydBarragan/habits/actions/runs/51270716332), los servidores de prueba encontraron ocupados los puertos 45432 y 43100 respectivamente. Se cambiaron por 25432 y 23100 y se unificó su configuración. La prueba de navegación espera al botón habilitado durante la transición de fecha. Pasaron las [comprobaciones de la corrección](https://github.com/DeibydBarragan/habits/actions/runs/51485467520).

1. Ante una incidencia, comparar Hoy, los informes y los reintentos con la versión anterior usando una cuenta de prueba.
2. Si se pierden cambios, se mezclan cuentas o falla la carga, detener la ampliación y restaurar en Vercel el despliegue de `7c10632`.
3. Conservar IndexedDB y las suscripciones. Abrir la aplicación con red, comprobar la actualización del Service Worker y confirmar que se vacía la cola de la cuenta original. No borrar datos del sitio con operaciones pendientes.
