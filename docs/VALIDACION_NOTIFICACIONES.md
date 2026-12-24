# Validación posterior a la fase 10 · Avisos con Habits cerrado

La [fase 6](RESULTADOS_FASE_6.md) verificó el programador y la comunicación con Vercel sin suscripciones. Quedaba por comprobar qué ocurre al recibir un aviso sin pestañas de Habits abiertas.

## Resultado local

La [prueba de Chromium](../e2e/notifications.spec.ts) instala el servicio de la aplicación, cierra la última pestaña y envía eventos simulados al servicio que sigue activo. Comprueba que un mensaje vacío y una pulsación ajena a Habits no causan acciones. Con un aviso válido, solicita mostrar el texto genérico sin el nombre del hábito. Al pulsarlo solicita cerrar el aviso una vez y abrir únicamente `/hoy`.

Pasaron tres repeticiones, la compilación aislada, TypeScript y ESLint. El contenido de [sw.js en producción](https://habits-gamma-ten.vercel.app/sw.js) coincidió con el archivo probado al normalizar los saltos de línea.

Para repetir, ejecutá `npm run build:e2e` y después `npm run test:e2e -- notifications.spec --repeat-each=3`.

## Recepción real pendiente

Chromium no concedió permiso al servicio en el entorno automatizado. La prueba intercepta la presentación del aviso y la apertura de la ventana. No verifica el transporte Web Push, el arranque del servicio detenido ni la pantalla del dispositivo.

1. Con una cuenta de prueba y un dispositivo autorizado, elegir **Activar en este dispositivo** y conceder permiso. Confirmar que aparece la opción de desactivar.
2. En **Hábitos → Programar**, guardar un aviso para hoy unos minutos más adelante, fuera del silencio y en la zona horaria de la cuenta. Dejar el hábito pendiente y cerrar todas las pestañas de Habits.
3. Comprobar que llega un único aviso genérico. Pulsarlo y verificar que abre Hoy con la sesión vigente. Repetir con otro aviso completando antes de la hora y confirmar que no llega.
4. Registrar navegador, sistema, zona, hora prevista, hora recibida y resultado sin guardar credenciales ni direcciones de suscripción. Retirar la programación de prueba y restaurar el estado anterior de los permisos.
