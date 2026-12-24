# Validación posterior a la fase 10 · Avisos con Habits cerrado

La [fase 6](RESULTADOS_FASE_6.md) verificó el programador y la comunicación con Vercel sin suscripciones. Quedaba por comprobar qué ocurre al recibir un aviso sin pestañas de Habits abiertas.

## Resultado local

La [prueba de Chromium](../e2e/notifications.spec.ts) instala el servicio de la aplicación, cierra la última pestaña y envía eventos simulados al servicio que sigue activo. Comprueba que un mensaje vacío y una pulsación ajena a Habits no causan acciones. Con un aviso válido, solicita mostrar el texto genérico sin el nombre del hábito. Al pulsarlo solicita cerrar el aviso una vez y abrir únicamente `/hoy`.

Pasaron tres repeticiones, la compilación aislada, TypeScript y ESLint. El contenido de [sw.js en producción](https://habits-gamma-ten.vercel.app/sw.js) coincidió con el archivo probado al normalizar los saltos de línea.

Para repetir, ejecutá `npm run build:e2e` y después `npm run test:e2e -- notifications.spec --repeat-each=3`.

La validación automatizada se publicó en `main` con `586704b` y pasó las [comprobaciones de GitHub](https://github.com/DeibydBarragan/habits/actions/runs/51487664385).

## Recepción real en Windows y Microsoft Edge

El 23 de diciembre de 2026 a las 21:04:30 (UTC−5), el proveedor de Microsoft aceptó un aviso de prueba y el servicio del navegador confirmó la recepción. La captura del usuario confirma que Windows mostró el mensaje bilingüe de Habits sin revelar el nombre del hábito. El origen fue local. No se confirmó la apertura mediante pulsación ni se usó el programador de producción.

El proveedor regional de Edge no estaba admitido por la aplicación, el emisor ni la base de datos. La corrección local agrega la validación de un subdominio de `notify.windows.com` por HTTPS y conserva los tres proveedores anteriores. Se probaron el emisor simulado y la [migración](../supabase/migrations/20261224021000_edge_web_push.sql) en PostgreSQL temporal, incluidos dominios parecidos y direcciones con credenciales.

Para repetir la prueba local, ejecutá `node scripts/test-device.mjs` y abrí la dirección que imprime en el navegador del equipo. Aceptá un aviso y cerrá la pestaña cuando se indique. El envío se hace después de 20 segundos. Al pulsar el aviso, la página local permite retirar la suscripción. También se puede volver a la dirección original para retirarla. El servidor dura una hora, usa claves temporales y expone solo el proveedor y el resultado en `/status`, sin guardar la dirección de suscripción.

## Despliegue y prueba en producción

Se publicó [5c4cfea](https://github.com/DeibydBarragan/habits/commit/5c4cfea) en main. Vercel confirmó el despliegue en producción. En Supabase se verificó una sola entrada de la migración 20261224021000, el dominio de Microsoft en la función, permiso de ejecución para usuarios autenticados y denegación para anónimos. Antes de la prueba había cero dispositivos y cero recordatorios, con el programador activo.

La suscripción local no se comparte con el sitio publicado. Los permisos del navegador se conceden por separado. En la versión actual el botón de activación aparece en Hoy cuando ya hay un aviso pendiente. Falta confirmar la entrega desde el sitio publicado.

1. Con una cuenta de prueba y un dispositivo autorizado, elegir **Activar en este dispositivo** y conceder permiso. Confirmar que aparece la opción de desactivar.
2. En **Hábitos → Programar**, guardar un aviso para hoy unos minutos más adelante, fuera del silencio y en la zona horaria de la cuenta. Dejar el hábito pendiente y cerrar todas las pestañas de Habits.
3. Comprobar que llega un único aviso genérico. Pulsarlo y verificar que abre Hoy con la sesión vigente. Repetir con otro aviso completando antes de la hora y confirmar que no llega.
4. Registrar navegador, sistema, zona, hora prevista, hora recibida y resultado sin guardar credenciales ni direcciones de suscripción. Retirar la programación de prueba y restaurar el estado anterior de los permisos.
