# Habits · Fase 6 · Programación y sesiones guiadas

Rama local `codex/fase-6` sobre la [fase 5 publicada](RESULTADOS_FASE_5.md). Producción permanece en la fase 5.

## Cómo usarlo

- En **Hábitos → Programar** elegí frecuencia diaria, semanal o mensual. Definí la fecha de inicio, cuántos días deben lograrse y, si querés, un aumento por periodo y su máximo. Cada día aporta como máximo un cumplimiento. Si se mide una cantidad, la meta diaria del contador sigue determinando el éxito de ese día.
- **Hoy** muestra el progreso y la fecha de cierre. Las semanas van de lunes a domingo. El último día sigue abierto hasta medianoche en la zona de la cuenta. La racha usa semanas o meses cerrados desde la versión vigente. Un cambio de versión empieza una nueva racha y conserva el historial previo para informes.
- Una pausa incluye ambas fechas. La reanudación es automática al día siguiente. Se omiten los periodos sin días disponibles. Una pausa parcial conserva la meta y Hoy avisa si los días restantes son insuficientes. Para modificar una pausa se guarda otra con el mismo inicio. Pausar una rutina conserva la actividad independiente de sus hábitos, también cuando pertenecen a otras rutinas.
- Desde la tarjeta del paso se puede iniciar, pausar, reanudar y guardar una duración. Hay un temporizador activo por cuenta y navegador. Guarda marcas de tiempo en el dispositivo y confirma la fecha cuando se cruza la medianoche. Guardar la duración y marcar el cumplimiento son acciones independientes. Las instrucciones y el descanso opcional se definen por hábito.
- **Informes** distingue logros diarios de cierres de periodo. La tabla y los archivos por periodo incluyen la unidad, el objetivo, el progreso y los milisegundos. En hábitos con varios contadores se asigna la duración a una sola fila para evitar duplicarla. El JSON de Ajustes incluye las programaciones y sesiones del modelo.

## Recordatorios

La programación contiene hora, zona, días y silencio, incluido el que atraviesa la medianoche. Dos horas de silencio iguales lo desactivan. Hoy comprueba los avisos cada 15 segundos y al recuperar visibilidad. Se pueden posponer diez minutos o descartar durante el día. Rechazar el permiso mantiene disponibles los avisos internos.

La suscripción al navegador requiere una acción explícita. Con Web Push configurado, el dispositivo se registra con un identificador propio. Las suscripciones y las reservas de entrega permanecen en el esquema privado. El mensaje de fondo es genérico. El proceso reserva hasta 100 entregas por ejecución y evita duplicados entre ejecuciones concurrentes. Comprueba horario, actividad, pausas y cumplimiento antes de reservar. Una entrega ya enviada puede llegar aunque se complete el hábito inmediatamente después. El proceso informa los errores de entrega y no reintenta automáticamente una reserva enviada al proveedor.

## Preparación del despliegue

1. Aplicar en orden [programación y sesiones](../supabase/migrations/20261223033000_guided_schedules.sql) y [suscripciones por dispositivo](../supabase/migrations/20261223033100_device_notifications.sql) al proyecto de Habits. Mantener el diario versionado activo. Verificar el modelo y las políticas antes de publicar la interfaz.
2. Configurar `NEXT_PUBLIC_VAPID_KEY` en la compilación del cliente y en el entorno del programador. El programa de servidor también necesita `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT`. Las claves privadas quedan únicamente en el entorno del proceso de servidor.
3. Programar `npm run reminders` cada minuto en un ejecutor de servidor con Node y las dependencias del proyecto. Sin claves de Web Push, la aplicación conserva los avisos internos y puede usar notificaciones locales mientras Hoy está abierto.
4. Probar con permiso explícito en un dispositivo compatible. Verificar recepción en segundo plano, posposición, cancelación y baja de la suscripción. La ejecución real del programador, la configuración de claves y la entrega en dispositivos físicos quedan pendientes. El punto 6.4 sigue abierto hasta entonces.

## Evidencia local

| Caso | Comprobación |
|---|---|
| R22 | Dos cumplimientos de tres quedan pendientes hasta cerrar la semana. También se prueban un aumento progresivo, el cambio a mes, pausas completas y parciales, y la exportación. |
| R23 | Chromium a 360 px recuperó el temporizador después de recargar y cruzar medianoche. Se guardaron 70 segundos de actividad, excluido un minuto en pausa, en la fecha elegida. PostgreSQL conserva una sola sesión ante un reintento. |
| R24 | Chromium simuló el rechazo del permiso, pospuso el aviso y completó el hábito. Al avanzar once minutos el aviso seguía cancelado. La prueba del emisor usa un transporte simulado. |

Se utilizó PostgreSQL temporal y el servidor HTTP simulado de las pruebas de navegador. No se enviaron notificaciones a usuarios reales.

Pasaron ESLint, la comprobación de tipos, 46 pruebas de Vitest, 15 escenarios de Chromium, las migraciones con restauración en PostgreSQL temporal y la compilación de producción. PostgreSQL comprobó también la separación de cuentas, los permisos del programador y la exclusión de recordatorios duplicados, pospuestos, archivados y completados.
