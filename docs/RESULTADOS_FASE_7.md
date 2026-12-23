# Habits · Fase 7 · Agenda sin conexión

Publicada en `main` en `7c10632`, a partir de la [fase 6](RESULTADOS_FASE_6.md). Reutiliza el registro por revisiones y la operación `apply_log_command` de Supabase. No requiere migraciones adicionales.

## Uso

1. Con conexión, abrí **Hoy** en la cuenta con historial por versiones. Esperá a ver **Sincronizado · Agenda sin conexión**. El navegador debe permitir IndexedDB y Service Workers.
2. Abrí el enlace o volvé a **Hoy** sin red. Revisá la fecha de la agenda y la hora de la última sincronización. Solo se conserva el último día sincronizado. Podés marcar un hábito, ajustar contadores y deshacer el último cambio de la agenda.
3. **Guardado en este dispositivo** indica que hay operaciones pendientes. Al volver la conexión o abrir la app, se intenta enviarlas. También podés pulsar **Sincronizar ahora**. Mantené abierta la aplicación hasta ver **Sincronizado**.
4. Si aparece **Requiere atención**, revisá la sesión o compará los valores. **Usar mi cambio** vuelve a intentar sobre la revisión mostrada. Descartar elimina los cambios locales pendientes de ese hábito, incluido el número indicado en el botón. Un deshacer antiguo nunca fuerza la sustitución de una revisión posterior.

Las cuentas, las rutinas y los borrados definitivos requieren conexión. Si hay pendientes al cerrar sesión, la aplicación avisa y conserva la cola para la cuenta original. Los datos se guardan en el perfil local del navegador sin cifrado adicional. Borrar los datos del sitio antes de sincronizar elimina los cambios pendientes.

## Funcionamiento y mantenimiento

- [IndexedDB](../lib/offline.ts) actualiza el registro y su operación en una sola transacción. Las pestañas comunican cambios y usan Web Locks donde está disponible. La cola respeta el orden de creación. Un conflicto detiene el envío hasta que se resuelva.
- [La ruta de sincronización](../app/api/offline/route.ts) comprueba la identidad de la sesión y el origen. Cada reenvío conserva el mismo identificador. Tras errores de red se espacian los reintentos hasta un minuto. Si cambia la sesión se pausa el envío.
- [El Service Worker](../public/sw.js) conserva la pantalla estática y recursos públicos. Las páginas autenticadas y las respuestas de la API quedan fuera de la caché. Al cambiar la pantalla o su código, incrementar la versión de la caché en el Service Worker. Los comandos de desarrollo y compilación generan `public/agenda.js` desde [la entrada de la agenda](../offline/main.ts).
- Si hubiera que suspender la función, desactivar la creación de nuevas operaciones y conservar el almacén `habits-agenda` y la ruta de sincronización para recuperar la cola.

## Pruebas

[Escenarios de Chromium](../e2e/offline.spec.ts) a 360 px con un Service Worker real y un servidor local que simula Supabase. No se modificaron datos de producción en estas pruebas.

| Caso | Resultado observado |
|---|---|
| R25 | Diez incrementos sobrevivieron a una recarga sin red. Después de dos reconexiones había diez operaciones y el contador marcaba diez. Al perder la primera respuesta exitosa, el reintento conservó el identificador, el contador avanzó una vez y se pudo deshacer. |
| R26 | Se mostraron el valor local y el remoto. Al descartar el cambio local se recuperó el remoto. Una orden de deshacer sobre una revisión antigua conservó el incremento posterior. |
| R27 | Dos pestañas compartieron la cola. Al salir, la agenda quedó oculta. Con otra identidad hubo cero escrituras. Al actualizar el Service Worker se conservaron la operación pendiente y una caché ajena. Al recuperar la cuenta se confirmó una sola operación. |

Pasaron las 46 pruebas unitarias y los 21 escenarios de Chromium, además de ESLint, TypeScript y la compilación de producción. Queda fuera de estas comprobaciones el comportamiento en dispositivos físicos y en otros navegadores.

## Producción

[GitHub Actions](https://github.com/DeibydBarragan/habits/actions/runs/51267842198) terminó correctamente. Vercel informó `READY` para el commit de producción y la [pantalla sin conexión](https://habits-gamma-ten.vercel.app/offline.html) respondió HTTP 200. Para comprobar los datos de una cuenta hay que sincronizar primero Hoy desde ese navegador.
