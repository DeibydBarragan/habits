# Habits · Fase 6 · Programación y sesiones guiadas

Fase 6 sobre la [fase 5](RESULTADOS_FASE_5.md). Las tres migraciones están aplicadas en supabase-habits. Se verificaron 17 hábitos, 3 rutinas y 4 registros con la misma huella del historial. Todas las tablas públicas y de journal tienen RLS.

## Cómo usarlo

- En **Hábitos → Programar** elegí frecuencia diaria, semanal o mensual. Definí la fecha de inicio, cuántos días deben lograrse y, si querés, un aumento por periodo y su máximo. Cada día aporta como máximo un cumplimiento. Si se mide una cantidad, la meta diaria del contador sigue determinando el éxito de ese día.
- **Hoy** muestra el progreso y la fecha de cierre. Las semanas van de lunes a domingo. El último día sigue abierto hasta medianoche en la zona de la cuenta. La racha usa semanas o meses cerrados desde la versión vigente. Un cambio de versión empieza una nueva racha y conserva el historial previo para informes.
- Una pausa incluye ambas fechas. La reanudación es automática al día siguiente. Se omiten los periodos sin días disponibles. Una pausa parcial conserva la meta y Hoy avisa si los días restantes son insuficientes. Para modificar una pausa se guarda otra con el mismo inicio. Pausar una rutina conserva la actividad independiente de sus hábitos, también cuando pertenecen a otras rutinas.
- Desde la tarjeta del paso se puede iniciar, pausar, reanudar y guardar una duración. Hay un temporizador activo por cuenta y navegador. Guarda marcas de tiempo en el dispositivo y confirma la fecha cuando se cruza la medianoche. Guardar la duración y marcar el cumplimiento son acciones independientes. Las instrucciones y el descanso opcional se definen por hábito.
- **Informes** distingue logros diarios de cierres de periodo. La tabla y los archivos por periodo incluyen la unidad, el objetivo, el progreso y los milisegundos. En hábitos con varios contadores se asigna la duración a una sola fila para evitar duplicarla. El JSON de Ajustes incluye las programaciones y sesiones del modelo.

## Recordatorios

La programación contiene hora, zona, días y silencio, incluido el que atraviesa la medianoche. Dos horas de silencio iguales lo desactivan. Hoy comprueba los avisos cada 15 segundos y al recuperar visibilidad. Se pueden posponer diez minutos o descartar durante el día. Rechazar el permiso mantiene disponibles los avisos internos.

La suscripción al navegador requiere una acción explícita. Con Web Push configurado, el dispositivo se registra con un identificador propio. Las suscripciones y las reservas de entrega permanecen en el esquema privado. El mensaje de fondo es genérico. El proceso reserva hasta 100 entregas por ejecución y evita duplicados entre ejecuciones concurrentes. Comprueba horario, actividad, pausas y cumplimiento antes de reservar. Una entrega ya enviada puede llegar aunque se complete el hábito inmediatamente después. El proceso informa los errores de entrega y no reintenta automáticamente una reserva enviada al proveedor.

## Despliegue

Se instalaron [programación y sesiones](../supabase/migrations/20261223033000_guided_schedules.sql), [suscripciones](../supabase/migrations/20261223033100_device_notifications.sql) y [autorizaciones de un solo uso](../supabase/migrations/20261223033200_push_dispatch.sql). Vercel tiene la clave VAPID pública, la privada sensible y el origen de contacto en producción.

[El programador](../supabase/enable-reminders.sql) ejecuta una comprobación cada minuto y solo llama a Vercel si hay dispositivos con recordatorios o una prueba explícita. Cada llamada usa un identificador aleatorio que caduca en 75 segundos y solo permite una reserva. El servidor usa la clave pública de Supabase para canjearlo. No se requiere guardar la clave de servicio en Vercel. No ejecutar simultáneamente el emisor manual y el programado. Para detener el programa se puede usar `select cron.unschedule('habits-reminders')`.

Cada navegador necesita autorización explícita desde Hoy. La recepción de una notificación real con la aplicación cerrada requiere una suscripción y permiso en el dispositivo.

## Evidencia local

| Caso | Comprobación |
|---|---|
| R22 | Dos cumplimientos de tres quedan pendientes hasta cerrar la semana. También se prueban un aumento progresivo, el cambio a mes, pausas completas y parciales, y la exportación. |
| R23 | Chromium a 360 px recuperó el temporizador después de recargar y cruzar medianoche. Se guardaron 70 segundos de actividad, excluido un minuto en pausa, en la fecha elegida. PostgreSQL conserva una sola sesión ante un reintento. |
| R24 | Chromium simuló el rechazo del permiso, pospuso el aviso y completó el hábito. Al avanzar once minutos el aviso seguía cancelado. La prueba del emisor usa un transporte simulado. |

Se utilizó PostgreSQL temporal y el servidor HTTP simulado de las pruebas de navegador. No se enviaron notificaciones a usuarios reales.

Pasaron ESLint, la comprobación de tipos, 46 pruebas de Vitest, 15 escenarios de Chromium, las migraciones con restauración en PostgreSQL temporal y la compilación de producción. PostgreSQL comprobó también la separación de cuentas, los permisos del programador y la exclusión de recordatorios duplicados, pospuestos, archivados y completados.

## Verificación en producción

La fase quedó publicada en [Habits](https://habits-gamma-ten.vercel.app) desde `main` en `00911d2`. Pasó la [ejecución de GitHub Actions](https://github.com/DeibydBarragan/habits/actions/runs/51234424180). En la cuenta Habits and expenses, el trabajo `habits-reminders` quedó activo cada minuto y se comprobó una ejecución correcta.

La prueba de Supabase a Vercel recibió HTTP 200 con cero reservas y cero fallos. La autorización se consumió y una petición sin autorización recibió HTTP 403. Había cero dispositivos suscritos. Falta comprobar la recepción con la aplicación cerrada en un dispositivo que acepte el permiso.
