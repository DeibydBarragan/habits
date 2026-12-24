# Habits · Fase 9 · Plantillas, preferencias y datos privados

Publicada en `main` con `c993786` y activa en [Habits](https://habits-gamma-ten.vercel.app). Pasaron las [verificaciones de GitHub](https://github.com/DeibydBarragan/habits/actions/runs/51486438843).

## Cómo usarla

1. En **Hábitos → Nueva rutina → Empezar con una plantilla**, elegí estudio, lectura, ejercicio u organización. Revisá los pasos, omití los que no quieras y seleccioná los hábitos existentes. La coincidencia compara los nombres de la plantilla en español e inglés sin distinguir mayúsculas, tildes, puntuación ni espacios repetidos. Solo se ofrecen hábitos activos de tipo construir. La vista previa permite reordenar antes de guardar.
2. En **Ajustes → Personalización**, elegí la vista al iniciar sesión y si los hábitos individuales deben aparecer antes de las rutinas. Podés activar accesos rápidos, ocultar plantillas y permitir reconocimientos o sugerencias. Guardá para aplicar los cambios a tu cuenta en otros dispositivos.
3. En **Hoy**, elegí una fecha y abrí **Nota privada**. Guardá explícitamente antes de salir o cambiar de día. Para eliminarla vaciá el texto y pulsá **Eliminar nota**. Admite hasta 2.000 caracteres y requiere conexión. Si otra sesión guardó una versión más reciente, se conserva el texto del editor y se rechaza la escritura antigua.
4. En **Ajustes**, el JSON del historial omite las notas salvo que marques la casilla de inclusión. El archivo iCalendar contiene eventos de día completo para los próximos 30 días, incluido hoy. Incluye fechas y nombres de hábitos activos, respeta días programados y pausas y excluye notas, instrucciones y alarmas. Es una copia estática. Para actualizarla hay que volver a exportar e importar, teniendo en cuenta cómo gestiona duplicados el calendario de destino.

## Opciones de motivación y recordatorios

Los reconocimientos y las sugerencias empiezan desactivados. En Hábitos se vuelve a calcular el reconocimiento con el historial disponible. Se distinguen meta cuantitativa alcanzada, tres días activos seguidos y regreso después de una interrupción. Se respetan pausas, correcciones y reinicios.

En **Hábitos → Programar** se puede consultar una sugerencia para un aviso ya guardado en la zona de la cuenta. Se observan los 28 días anteriores. Se requieren al menos siete fechas válidas y un mínimo del 60 % de registros en la misma franja horaria. La referencia es la última actualización del registro, que puede diferir de la hora de realización. Se excluyen ediciones de otros días, horas de silencio y propuestas idénticas al horario actual. La propuesta muestra el recuento. Para cambiar la hora se requiere pulsar **Usar esta hora al guardar** y después **Guardar programación**.

## Base de datos y despliegue

Se aplicó [la migración de herramientas personales](../supabase/migrations/20261223065357_personal_tools.sql) en `supabase-habits` de la cuenta Habits and expenses. La migración reutiliza las preferencias del perfil, agrega una función que combina las claves permitidas y crea una tabla de notas con seguridad por fila y control de revisión. La privacidad depende de la sesión y de los permisos de PostgreSQL. Las notas no tienen cifrado de extremo a extremo.

Se comprobó que la versión aparece una sola vez, que la seguridad por fila está activa y que el rol anónimo no puede leer notas ni ejecutar la función de preferencias. El rol autenticado puede insertar notas y ejecutar la función. Se conservaron los 17 hábitos y los 4 registros. En caso de reversión se puede volver a la fase 8 conservando la tabla de notas y las preferencias. Eliminar la tabla borraría las notas.

## Evidencia

Pasaron ESLint, TypeScript, 65 pruebas unitarias, 32 escenarios en Chromium, la prueba en PostgreSQL temporal y la compilación de producción. Se revisó la [vista móvil de la plantilla de lectura](fase-9/plantilla.png) a 360 px. La prueba de calendario valida el archivo generado. No se importó en una cuenta de calendario externa.

- [Pruebas de dominio](../tests/personal.test.ts) para coincidencias bilingües, preferencias, reconocimientos, horarios y calendario.
- [Pruebas de navegador](../e2e/personal.spec.ts) con Supabase simulado para importar pasos, abrir una segunda sesión, editar una nota desde dos pestañas, comprobar las descargas y confirmar el horario.
- [Pruebas de PostgreSQL](../supabase/tests/test-db.mjs) con dos cuentas, denegación de acceso anónimo, conservación de preferencias ajenas a esta fase y restauración.
