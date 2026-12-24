# Habits · Plan de implementación

**Base de la revisión** · Rama `main`, revisión `5c5464b`, 22 de diciembre de 2026.

**Estado** · [Fases 1 y 2](RESULTADOS_FASES_1_Y_2.md) publicadas en `main` en los commits `1fecd98` y `e718d2c`. [Fase 3](RESULTADOS_FASE_3.md) publicada en `main` y activa en Supabase. [Fase 4](RESULTADOS_FASE_4.md) publicada en `main` con el editor activo en Supabase. [Fase 5](RESULTADOS_FASE_5.md) publicada en `main` con `7b9244e`. [Fase 6](RESULTADOS_FASE_6.md) publicada en `main` con `00911d2`. Programador activo en Supabase y Web Push configurado en Vercel. Falta comprobar la recepción en un dispositivo suscrito. [Fase 7](RESULTADOS_FASE_7.md) publicada en `main` con `7c10632`. [Fase 8](RESULTADOS_FASE_8.md) publicada en `main` con `98a93df` y `09b39c2`, sin piloto de usuarios. [Fase 9](RESULTADOS_FASE_9.md) publicada en `main` con `c993786` y activa en Supabase. [Fase 10](RESULTADOS_FASE_10.md) publicada en `main` con `3b46fd7`. La evaluación sintética conserva la regla actual. Continúa la [validación de notificaciones](VALIDACION_NOTIFICACIONES.md).

La primera entrega debe responder con fiabilidad a tres preguntas del usuario. ¿Qué me toca hoy? ¿Qué quedó guardado? ¿Cómo se calculó mi progreso? Una vez resueltas, el proyecto puede incorporar rutinas reutilizables, informes y funcionamiento sin conexión.

## Alcance y orden de entrega

| Fase | Resultado que se entrega | Depende de | Horas estimadas | Acumulado |
|---|---|---|---:|---:|
| 1 | Registros, rachas y porcentajes coherentes | Base actual | 20–32 | 20–32 |
| 2 | Código modular, pruebas y acceso a cuentas | 1 | 20–35 | 40–67 |
| 3 | Historial completo, contadores atómicos y cadenas independientes | 2 | 24–40 | 64–107 |
| 4 | Pantalla Hoy y editor visual de rutinas | 3 | 20–35 | 84–142 |
| 5 | Informes históricos, tendencias y exportación | 3 y componentes de 4 | 20–35 | 104–177 |
| 6 | Programación flexible, temporizador y recordatorios | 3 y 4 | 20–35 | 124–212 |
| 7 | Registro sin conexión y sincronización entre dispositivos | 3, 4 y contratos de 6 | 30–50 | 154–262 |
| 8 | Accesibilidad, rendimiento y lanzamiento | 1–7 | 15–25 | 169–287 |
| 9 | Personalización, plantillas e integraciones opcionales | 8 | 24–44 | 193–331 |
| 10 | Análisis avanzado opcional y evaluación de modelos | 5 y 8 | 16–32 | 209–363 |

Las primeras ocho fases mantienen la estimación preliminar de la revisión para una primera versión de cada función. Las dos últimas amplían el alcance. Las horas incluyen implementación y pruebas de cada entrega para una persona familiarizada con el repositorio. Excluyen esperas de proveedores, costos externos y corrección manual de datos históricos ambiguos. Revisar la estimación al cerrar las fases 1, 3 y 7.

**Hitos que permiten publicar por separado**

| Hito | Condición para publicarlo |
|---|---|
| A · Corrección inmediata, fase 1 | Los casos críticos se reproducen en pruebas y se corrigen. Las fechas sin datos cargados quedan protegidas. |
| B · Base estable, fases 2–3 | Hay pruebas automáticas, restauración ensayada, historial conciliado y escrituras seguras con dos dispositivos. |
| C · Rutinas e informes, fases 4–5 | Se puede crear una rutina, realizarla, corregirla y comprobar su resultado en el informe. |
| D · Aplicación diaria, fases 6–8 | Programación, trabajo sin conexión y recuperación de errores funcionan en los dispositivos objetivo. |
| E · Extensiones, fases 9–10 | Cada función demuestra utilidad y se puede activar o retirar por separado. |

Las fases 5 y 6 pueden desarrollarse en paralelo tras acordar cómo se representan los periodos, objetivos y pausas. La revisión de la fase 8 empieza desde la primera entrega. Cada fase debe poder publicarse con las funciones incompletas desactivadas.

## Decisiones de producto propuestas

Estas reglas resuelven las ambigüedades detectadas y sirven de referencia para las pruebas. Conviene registrarlas en el README al implementarlas.

| Tema | Regla inicial |
|---|---|
| Día local | Usar la zona horaria configurada en la cuenta, inicializada desde el dispositivo. Conservar la fecha local original de cada registro aunque el usuario viaje. |
| Día evaluable | La fecha pertenece al periodo de vigencia, está programada y queda fuera de una pausa. Excluir el futuro. |
| Día abierto | Sin registro o con avance parcial, mostrar pendiente o en progreso. Una decisión explícita de éxito o fallo cuenta de inmediato y puede corregirse. |
| Día cerrado | En un día programado ya terminado, la ausencia de registro cuenta como incumplimiento. Un hábito de evitar requiere confirmar el resultado o registrar la cantidad. |
| Objetivos | En construcción se alcanza un mínimo. En evitación se respeta un máximo, incluido cero. Separar la cantidad observada de la decisión manual y respetar la unidad de cada contador. |
| Cumplimiento | Días logrados divididos por días evaluables resueltos, multiplicado por 100. Con denominador cero, mostrar «Sin datos». Redondear solo al presentar. |
| Cadenas | Evaluar los pasos vigentes y programados en esa fecha. Sin pasos activos hay descanso. Con un paso activo se evalúa ese paso. Celebrar solo si todos los pasos requeridos quedaron confirmados. |
| Rachas | Dos cumplimientos consecutivos conceden una protección, con máximo de una. Un fallo protegido conserva la racha sin incrementarla y sigue figurando como fallo en el porcentaje. El descanso mantiene la racha. |
| Saltar y posponer | Saltar avanza en la sesión sin escribir un fallo. Posponer conserva el pendiente y permite programar otro aviso. |
| Objetivos cambiantes | Los cambios ordinarios rigen desde la fecha elegida. Corregir un registro pasado usa las reglas vigentes en esa fecha. |
| Hábito compartido | Un registro por hábito y fecha alimenta todas las rutinas que lo incluyen. El resumen diario cuenta el hábito una sola vez. Para repeticiones independientes se duplica el hábito. |
| Reiniciar | Reiniciar la racha establece una fecha de corte para la racha actual. Conserva registros, porcentajes y récord. Borrar el historial es otra operación. |

## Fase 1 · Corregir los resultados y proteger los registros

**Prioridad crítica · 20–32 h.** Trabajar con el esquema actual. Este hito debe poder distribuirse antes de la migración.

- [x] **1.1 · Preparar pruebas de regresión (3–5 h).** Instalar Vitest, fijar el reloj y preparar datos sintéticos con hábitos diarios, alternos, de evitación y con varios contadores. Reproducir primero los casos R01–R09 de la matriz final.
- [x] **1.2 · Unificar el cálculo diario (5–8 h).** Extraer las reglas de `lib/streak.ts`, `lib/chains.ts` y `components/reports-client.tsx` a funciones puras en `lib/domain/`. Usar el mismo resultado en Hoy, Hábitos e Informes. Corregir el primer congelamiento, el promedio parcial y los días activos de una cadena.
- [x] **1.3 · Proteger el calendario (4–6 h).** Centralizar la fecha local en `lib/types.ts` y `lib/date-server.ts`. Validar fechas reales en página, calendario y acciones. Cargar el mes solicitado antes de permitir ediciones. Diferenciar carga, error, descanso y ausencia real de registro. Señalar los récords limitados por el historial disponible hasta completar 3.3.
- [x] **1.4 · Corregir la sesión de Hoy (4–6 h).** En `components/today-runner.tsx` separar saltar y fallar. Vincular guardado, estado optimista y deshacer a usuario, hábito y fecha. Al cruzar medianoche, renovar datos y descartar acciones de la vista anterior. Comprobar todos los pasos guardados antes de celebrar.
- [x] **1.5 · Conservar los valores reales (4–7 h).** En `actions/logs.ts`, `components/today-home.tsx` y el calendario, preservar los subcontadores. Distinguir avance parcial de fallo manual con una ampliación compatible si hace falta. Validar cantidades e identificadores. Desactivar el incremento ambiguo cuando hay varias unidades. Revertir la interfaz si la operación falla.

**Entrega y aceptación.** R01–R09 pasan. Una cadena completada en su primer día indica 1/1. Al saltar su primer paso sigue pendiente. Un error de guardado recupera el estado confirmado y permite reintentar. Las métricas cuyo historial siga incompleto indican el periodo realmente disponible.

**Límite temporal.** El modelo actual carece de fecha de creación de cadena. Usar provisionalmente la fecha de inicio más reciente entre sus integrantes como límite inferior, identificar el resultado como estimado y sustituirlo en 3.4. Evitar inventar una fecha exacta.

### Verificación de la primera entrega

- Se cubrieron R01–R09 con 20 pruebas en Vitest. Las pruebas de componentes montan React en jsdom y simulan las animaciones, los controles visuales y la red. Las pruebas de acciones usan respuestas simuladas de Supabase.
- La marca de avance parcial se guarda en el JSON de contadores, sin cambios de esquema. Los registros existentes conservan su significado anterior.
- Los calendarios antiguos se cargan por mes. En la fase 1 las rachas se limitaban a 180 fechas locales. La fase 3 elimina ese límite.
- Se adelantaron la fuente local y las correcciones de lint de 2.1 para verificar la compilación. La configuración de integración continua se añadió en la fase 2.
- Antes de desplegar, repetir con una cuenta de pruebas el guardado, la edición histórica y el cambio de fecha en un navegador con conexión a Supabase. El control de concurrencia de 3.2 se aplica a las cuentas activadas.

## Fase 2 · Simplificar el código y automatizar la calidad

**Prioridad alta · 20–35 h.** Mantener Next.js, TypeScript, HeroUI y Supabase. Dividir el trabajo por flujo para poder comparar el comportamiento antes y después.

- [x] **2.1 · Hacer reproducible la compilación (3–5 h).** Documentar Node y la instalación con `npm ci`. Incluir Inter localmente con su licencia o usar una fuente del sistema. Resolver los 9 errores y 6 avisos de ESLint detectados en la revisión. Revisar las guías de la versión de Next instalada antes de modificar el código.
- [x] **2.2 · Tipar y validar las operaciones (4–7 h).** Generar tipos de Supabase. Compartir el procesamiento de creación y edición en `actions/habits.ts`. Unificar los esquemas Zod de hábitos, registros, perfil y horarios. Usar respuestas tipadas y mensajes traducibles. Comprobar usuario, propiedad, errores y filas afectadas.
- [x] **2.3 · Dividir los componentes (5–9 h).** Extraer de Hoy el navegador de fechas, la cola de tarjetas, los contadores y el historial de acciones. Separar filtros, tarjetas y categorías de Hábitos. Separar resumen, calendario y gráficos de Informes. Revisar los usos de `TodayChainView` y `CategoryQuickForm` antes de retirar código antiguo.
- [x] **2.4 · Completar el acceso a cuentas (4–7 h).** Distinguir registro con sesión y confirmación pendiente. Incluir reenvío, recuperación de contraseña, enlaces vencidos y errores de Google. Revisar el callback, la renovación de sesión y el cierre. Añadir estados recuperables a las rutas protegidas. Impedir confirmaciones engañosas cuando falla una acción.
- [x] **2.5 · Integración continua (4–7 h).** Crear scripts de tipos, pruebas unitarias y pruebas de extremo a extremo. Usar Playwright para los flujos con componentes asíncronos del servidor. Configurar GitHub Actions con instalación limpia, lint, tipos, pruebas, compilación y prueba básica de navegación sobre datos aislados.

**Entrega y aceptación.** Una instalación limpia compila sin descargar fuentes externas. El control de calidad pasa sin errores ni advertencias. R10 y R11 pasan. Una consulta fallida muestra una opción de reintento y preserva los datos ya conocidos. El registro por correo funciona con y sin confirmación.

## Fase 3 · Migrar los datos sin perder historial

**Prioridad alta · 24–40 h.** Se comprobaron las 34 columnas originales por la API del proyecto y se ensayó la migración en PostgreSQL 17. Se revisaron las políticas y restricciones y se conciliaron los datos de la única cuenta del proyecto.

- [x] **3.1 · Preparar migraciones y recuperación (4–6 h).** Crear `supabase/migrations/`, una base de pruebas y datos reproducibles. Medir filas, fechas extremas y totales por cuenta. Ensayar respaldo y restauración en un entorno aislado. Documentar cómo volver a la versión anterior.
- [x] **3.2 · Reforzar las escrituras (5–8 h).** Garantizar la coincidencia de propietario en cada relación y aplicar RLS a tablas nuevas. Validar días, metas, horarios, nombres y contadores. Implementar incremento atómico en PostgreSQL, identificador único de operación y control de versión para ediciones y deshacer. Probar dos sesiones simultáneas y dos cuentas distintas.
- [x] **3.3 · Recuperar el historial real (5–8 h).** Sustituir el límite global de 1.500 filas y la ventana de 180 días por consultas por fecha, paginación estable y resúmenes históricos. Eliminar los topes de 400 días activos y 1.200 días de calendario del cálculo de récord. Recalcular desde la primera fecha afectada cuando cambie un registro anterior.
- [x] **3.4 · Independizar cadenas y versionar objetivos (6–10 h).** Crear rutinas con nombre, vigencia, horario y orden. Migrar los enlaces actuales y preservar el orden de los pasos. Versionar objetivos, días y pertenencia a rutinas. Mantener la relación entre valores históricos y los identificadores originales de contadores.
- [x] **3.5 · Conciliar y activar (4–8 h).** Comparar resultados por cuenta y fecha, ejecutar la migración dos veces en pruebas y comprobar que la segunda ejecución no duplica filas. Activar lecturas nuevas de forma gradual y ensayar la reversión con datos creados después del cambio.

Se ensayó la reversión con tres cuentas sintéticas y se verificó la [activación en producción](RESULTADOS_FASE_3.md).

### Modelo objetivo

| Entidad | Qué conserva | Condición principal |
|---|---|---|
| `profiles` | Zona horaria y preferencias sincronizadas | Una fila por cuenta |
| `habits` y `habit_versions` | Identidad, inicio, vigencia, programación y metas | Versiones sin solapamientos por hábito |
| `habit_counters` y `counter_logs` | Unidad, meta y valor observado por contador | Identidad estable y valor no negativo |
| `habit_logs` | Resultado, fecha local, versión aplicada y revisión | Un registro por hábito y fecha |
| `chains` y `chain_habits` | Rutina, horario, orden y vigencia de cada paso | Posición única por rutina y periodo, propietario común |
| `habit_pauses` y `streak_resets` | Descansos extraordinarios y reinicios | Conservar los registros anteriores |
| `log_operations` | Operaciones procesadas y su resultado | Un mismo identificador produce un solo efecto |

### Procedimiento de migración y reversión

1. **Inventariar.** Detectar enlaces rotos, ciclos, varios predecesores, referencias archivadas y valores sin contador conocido. Separar los casos ambiguos para revisión. Registrar los totales de referencia antes de transformar datos.
2. **Ampliar.** Crear tablas y columnas compatibles con la aplicación anterior. Aplicar permisos y restricciones antes de introducir datos. Mantener el esquema previo durante la transición.
3. **Copiar.** Migrar por lotes con correspondencias persistentes entre identificadores viejos y nuevos. Para A → C y B → C, reconstruir dos rutinas que comparten C. Conservar el registro diario de C una sola vez. Preservar el JSON original si hay valores sin correspondencia.
4. **Reconocer lo desconocido.** Si faltan fechas de creación de rutinas o versiones históricas, marcar el periodo como estimado. Conservar decisiones y cantidades registradas. Permitir corregir la vigencia sin alterar los datos originales.
5. **Comparar.** Exigir coincidencia de claves de registro, fechas y valores por contador. Clasificar cada diferencia de porcentaje como corrección prevista o error. Bloquear la activación ante pérdidas, duplicados, diferencias inexplicadas o fallos de aislamiento.
6. **Cambiar gradualmente.** Registrar en una transacción las escrituras compatibles durante la transición o usar una ventana breve de solo lectura para el último lote. Activar primero cuentas de prueba. Habilitar rutinas compartidas solo cuando el modelo nuevo sea la fuente principal.
7. **Revertir si falla.** Detener nuevas modificaciones, preservar las operaciones posteriores al cambio y reconciliarlas. Volver a las lecturas antiguas únicamente si representan todos los datos. Si ya existen rutinas incompatibles, mantenerlas disponibles en lectura y corregir hacia adelante. Retirar las columnas antiguas en una migración posterior tras verificar la recuperación.

**Entrega y aceptación.** R12–R16 pasan. Los totales coinciden, las relaciones entre cuentas se rechazan y dos incrementos distintos suman dos. Repetir una misma operación no vuelve a incrementar. Un historial de 450 días conserva el récord completo.

## Fase 4 · Rediseñar Hoy y crear el editor de rutinas

**Prioridad alta · 20–35 h.** Conservar la identidad esmeralda y hacer que el registro diario se pueda completar con una mano, teclado o ratón.

- [x] **4.1 · Diseñar componentes compartidos (3–5 h).** Unificar botones, tarjetas, estados vacíos, selectores, confirmaciones y calendarios. Aplicar contraste dinámico, etiquetas y foco visible desde el inicio. Reservar el efecto de cristal para capas superpuestas.
- [x] **4.2 · Organizar Hoy (4–7 h).** Mostrar progreso, pendientes, siguiente rutina y resumen final. Permitir ocultar completados, crear un hábito y retomar una sesión. Ordenar por hora local y franjas con prioridad explícita. Tratar `null` y `anytime` de manera uniforme. Guardar el orden manual por cuenta sin perder las rutinas inactivas de ese día.
- [x] **4.3 · Mejorar tarjetas (4–6 h).** Mostrar el paso actual, botones para completar, saltar y fallar, edición de cantidades, cierre y deshacer. Conservar gestos y teclado. Reanudar desde el primer pendiente, omitir los pasos ya confirmados y permitir corregir el pasado con la fecha visible.
- [x] **4.4 · Crear el editor de cadenas (5–9 h).** Crear, renombrar, duplicar, desactivar y previsualizar rutinas. Añadir hábitos existentes o nuevos. Reordenar con arrastre y botones de teclado. Guardar el conjunto de cambios en una transacción. Explicar cuándo un paso se comparte con otra rutina.
- [x] **4.5 · Gestionar el ciclo de vida (4–8 h).** Simplificar `components/habit-form.tsx` con opciones avanzadas, vista previa, fecha inicial, unidades, incrementos, duplicación y «Sin categoría». Exponer archivo y restauración. Añadir papelera y distinguir reiniciar racha de eliminar historial. Hasta habilitar la exportación de 5.4, priorizar el archivado reversible.

**Entrega y aceptación.** R17–R19 pasan en escritorio y móvil. Una persona crea una rutina desde cero, la reordena sin arrastrar, interrumpe su ejecución y vuelve al primer pendiente. Un hábito archivado puede restaurarse con todo su historial.

## Fase 5 · Convertir los informes en una herramienta de seguimiento

**Prioridad alta · 20–35 h.** Todas las gráficas y exportaciones deben poder verificarse con los registros del periodo seleccionado.

- [x] **5.1 · Periodos y consultas (4–7 h).** Incorporar 7, 30 y 90 días, mes, año, historial completo y rango personalizado. Sincronizar filtros con la URL. Cargar el calendario por mes. Comparar periodos equivalentes y mostrar el denominador evaluado.
- [x] **5.2 · Métricas (5–9 h).** Añadir evolución en puntos porcentuales, días perfectos, racha media, uso de protecciones, recuperación después de fallos, avance parcial y acumulado por unidad. Separar promedio de días registrados y promedio de días logrados. Desglosar por categoría, día de semana, rutina y paso.
- [x] **5.3 · Visualizaciones y edición (5–8 h).** Incorporar calendario anual, tendencia temporal, barras semanales, comparativa mensual y detalle de pasos pendientes. Abrir un editor por fecha con valores reales por contador. Actualizar resumen, comparativa y calendario juntos al guardar o revertir. Ofrecer tabla accesible equivalente.
- [x] **5.4 · Exportar y proteger el historial (3–6 h).** Permitir CSV y JSON por periodo, con fechas, unidades y versiones. Exportar solo datos de la cuenta activa. Mostrar el alcance y ofrecer la descarga antes de borrar historial. Verificar que el archivo se puede leer y que coincide con el periodo mostrado.
- [x] **5.5 · Resumen semanal (3–5 h).** Producir observaciones explicables sobre cambios de constancia, días de mayor cumplimiento y pasos pendientes. Mostrar muestra y periodo. Si faltan datos, omitir comparaciones. Distinguir un paso pendiente de un abandono observado.

**Entrega y aceptación.** R20 y R21 pasan. El usuario puede explicar un porcentaje abriendo sus días de origen. Los filtros, las gráficas y la exportación coinciden tras editar un registro de hace más de seis meses.

## Fase 6 · Programación flexible y rutinas guiadas

**Prioridad media · 20–35 h.** Empezar con avisos dentro de la aplicación y probar notificaciones push con permiso explícito en los dispositivos compatibles.

- [x] **6.1 · Metas por periodo (5–8 h).** Permitir una cantidad de cumplimientos semanales o mensuales, objetivos progresivos y fecha de inicio. Distinguir metas por día de metas por periodo. Calcular su racha por semanas o meses cerrados y mostrar la unidad junto al resultado.
- [x] **6.2 · Pausas y vacaciones (3–5 h).** Pausar un hábito o una rutina durante fechas concretas y reanudar automáticamente. Excluir pausas del denominador y suprimir avisos. Si todo el periodo está en pausa, omitirlo. Para pausas parciales, mantener la meta acordada y avisar si ya es inalcanzable para permitir ajustarla.
- [x] **6.3 · Duración y sesiones guiadas (4–7 h).** Incorporar temporizador con inicio, pausa, reanudación y fin, instrucciones y descansos entre pasos. Persistir marcas de tiempo para recuperar sesiones tras suspender la aplicación. Pedir confirmación al asignar una sesión que atraviesa la medianoche.
- [x] **6.4 · Recordatorios (5–9 h).** Configurar hora, días, zona, periodo de silencio y posposición. Definir el mecanismo de ejecución programada y registrar suscripciones por dispositivo. Cancelar avisos pendientes al completar, archivar o pausar. Evitar duplicados. Ofrecer avisos internos si el usuario rechaza push o el dispositivo carece de soporte.
- [x] **6.5 · Compatibilidad de informes (3–6 h).** Integrar nuevas metas y pausas en Hoy, rutinas, editor, informes y exportación. Mostrar «2 de 3 esta semana» sin generar fallos diarios artificiales. Verificar cambios de mes, zona horaria y versiones de meta.

**Entrega y aceptación.** R22–R24 pasan. El temporizador recupera la duración tras recargar. Un aviso programado se puede cancelar. Una meta semanal a medio cumplir mantiene su estado pendiente hasta el cierre correspondiente.

## Fase 7 · Funcionamiento sin conexión y sincronización

**Prioridad media · 30–50 h.** Limitar la primera versión offline a consultar la última agenda sincronizada, registrar, incrementar y deshacer. La gestión de cuentas, los borrados definitivos y la edición estructural de rutinas se realizan con conexión.

- [x] **7.1 · Proteger la caché (4–7 h).** En `public/sw.js` y `components/sw-register.tsx`, versionar recursos, limpiar solo cachés propias y excluir respuestas privadas. Preparar una pantalla de inicio offline para dispositivos que ya sincronizaron. Mostrar cuándo se actualizaron los datos.
- [x] **7.2 · Persistencia local (6–10 h).** Guardar en IndexedDB la agenda, registros necesarios y operaciones pendientes por cuenta. Escribir cada cambio y su operación en una transacción local. Recuperar la cola tras cerrar y volver a abrir. Separar datos locales al cambiar de usuario y advertir de cambios pendientes antes de cerrar sesión.
- [x] **7.3 · Sincronización (8–13 h).** Enviar operaciones ordenadas por hábito y fecha, con identificador estable, revisión de origen y reintentos espaciados. Reintentar al recuperar red, abrir la aplicación o solicitarlo manualmente. Pausar ante una sesión caducada. Retirar de la cola solo operaciones confirmadas.
- [x] **7.4 · Resolver conflictos (6–10 h).** Acumular incrementos independientes una sola vez. Ante dos ediciones absolutas incompatibles, mostrar ambas y permitir elegir. Deshacer debe comprobar la versión que intenta revertir. Conservar operaciones rechazadas hasta que el usuario elija reintentar o descartarlas.
- [x] **7.5 · Explicar y probar estados (6–10 h).** Mostrar «Guardado en este dispositivo», «Sincronizando», «Sincronizado» o «Requiere atención». Probar latencia, desconexión durante envío, reenvío de la misma operación, varias pestañas, cambio de cuenta y actualización del Service Worker.

**Entrega y aceptación.** R25–R27 pasan. Tras una primera sincronización, diez registros sin red sobreviven a una recarga y aparecen una sola vez en el servidor al reconectar. Si la cuenta cambia, ninguna operación se envía con la identidad equivocada.

**Reversión.** Si la sincronización presenta pérdidas o duplicados, desactivar nuevas escrituras offline, conservar la cola y ofrecer reintento controlado. La actualización de la aplicación debe mantener la lectura de operaciones pendientes de la versión anterior.

## Fase 8 · Accesibilidad, rendimiento y publicación

**Prioridad de lanzamiento · 15–25 h.** Corregir durante cada fase los problemas que afecten a su flujo y reservar esta etapa para validar la aplicación completa.

- [x] **8.1 · Reducir consultas y transferencia (4–7 h).** Reutilizar el usuario y perfil dentro de cada petición. Cargar en Hoy la fecha seleccionada, en Hábitos los resúmenes y en Informes el intervalo solicitado. Evitar pasar a la vez listas y mapas equivalentes. Revisar los refrescos de 5 y 8 segundos frente a la revalidación del servidor. Medir planes de consulta antes de añadir índices.
- [x] **8.2 · Accesibilidad (3–5 h).** Corregir foco inicial, navegación, retorno al cerrar y Escape en capas anidadas de `GlassModal` y `SearchableSelect`. Etiquetar subcontadores y gráficos. Elegir texto claro u oscuro para los 12 colores. Comprobar contraste mínimo de 4,5 a 1 para texto normal, movimiento reducido y uso sin gestos.
- [x] **8.3 · Idioma y dispositivos (3–5 h).** Traducir mensajes, estados vacíos, horas, modales, acciones destructivas y etiquetas accesibles. Sincronizar el idioma del HTML. Verificar ES/EN, tema claro/oscuro y anchos de 360, 390, 768 y 1.440 px. Probar navegación con teclado y al menos un lector de pantalla.
- [ ] **8.4 · Medir y publicar (5–8 h).** Comparar la misma cuenta sintética y dispositivo con la línea base. Medir carga, respuesta al registrar, consultas y volumen transferido. Registrar fallos sin nombres, notas ni credenciales. Publicar primero en pruebas, luego a un grupo reducido y finalmente al resto. Documentar recuperación, límites y cambios visibles.

**Entrega y aceptación.** R28–R30 pasan. No quedan fallos conocidos que pierdan registros, mezclen cuentas o bloqueen los flujos principales. TypeScript, ESLint, pruebas y compilación pasan en un entorno limpio. Guardar evidencia de las mediciones y una versión recuperable.

## Fase 9 · Extensiones de producto

**Opcional · 24–44 h.** Priorizar según uso real. Cada bloque se puede publicar o posponer por separado.

- [x] **9.1 · Plantillas y configuración inicial (5–9 h).** Ofrecer rutinas de estudio, lectura, ejercicio y organización. Mostrar una vista previa y permitir elegir qué pasos agregar. Detectar hábitos equivalentes y ofrecer reutilizarlos.
- [x] **9.2 · Personalización (5–9 h).** Permitir ordenar secciones, elegir vista inicial y habilitar accesos rápidos o pulsación prolongada con alternativas visibles. Añadir notas diarias privadas y controles de inclusión en la exportación.
- [x] **9.3 · Motivación opcional (3–6 h).** Incorporar reconocimientos discretos por constancia, recuperación y metas personales. Permitir desactivarlos. Comprobar que pausas legítimas y correcciones de historial se reflejan correctamente.
- [x] **9.4 · Calendario externo (7–13 h).** Empezar por exportación de eventos iCalendar. Definir qué se comparte y cómo se actualiza. Si se elige sincronización con un proveedor, estimar aparte permisos, revocación y resolución de conflictos.
- [x] **9.5 · Avisos adaptativos sencillos (4–7 h).** Sugerir ajustes de hora basados en patrones observados solo cuando existan datos suficientes. Mostrar la razón y pedir aceptación antes de modificar el horario.

**Entrega y aceptación.** Se puede importar una plantilla sin duplicar hábitos, ocultar novedades y exportar eventos sin notas privadas. Las preferencias sobreviven al cambio de dispositivo. Los avisos permanecen bajo control del usuario.

## Fase 10 · Evaluar análisis predictivo

La evaluación sintética permite decidir si continuar. Sin piloto, la aceptación, el cumplimiento posterior y los descartes siguen sin medirse en usuarios reales.

**Opcional y experimental · 16–32 h.** Limitar el esfuerzo a determinar si un modelo mejora las reglas descriptivas de las fases 5 y 9. Un sistema predictivo en producción requeriría una estimación posterior.

- [x] **10.1 · Definir la decisión (3–6 h).** Elegir una pregunta concreta, por ejemplo qué franja conviene sugerir para una rutina. Medir aceptación, cumplimiento posterior y avisos descartados. Definir qué datos están disponibles antes de emitir la recomendación.
- [x] **10.2 · Preparar una comparación (4–8 h).** Excluir notas y datos identificables. Separar entrenamiento y evaluación por fecha. Comparar con el horario configurado y una regla simple por día de semana. Si hay pocos ejemplos, conservar la regla descriptiva.
- [x] **10.3 · Evaluar (6–12 h).** Medir precisión de las sugerencias, calibración si se generan probabilidades, estabilidad y frecuencia de recomendaciones. Examinar por separado hábitos nuevos y antiguos. Evitar presentar correlaciones como efectos causales.
- [x] **10.4 · Decidir continuidad (3–6 h).** Documentar resultados, costo y límites. Mantener el sistema sencillo si el modelo no demuestra mejora consistente. Si la mejora es suficiente, diseñar una prueba voluntaria, explicable y reversible antes de considerar su despliegue.

**Entrega y aceptación.** Un informe reproducible permite continuar o descartar el modelo. El funcionamiento diario no depende del resultado del experimento.

## Matriz de pruebas de aceptación

Usar cuentas, fechas y datos sintéticos. Fijar un reloj local para que los resultados sean repetibles. Las pruebas de integración se ejecutan en un proyecto aislado con las migraciones aplicadas. R01–R11 tienen cobertura automatizada local con datos aislados. Los demás casos quedan pendientes de las siguientes entregas.

| ID | Escenario | Resultado esperado | Prueba |
|---|---|---|---|
| R01 | Dos hábitos diarios creados y completados hoy | Cada hábito y la cadena muestran 1/1 y 100 % | Unitaria |
| R02 | 29 días cumplidos y hoy pendiente | 29/29, 100 % y racha de 29 | Unitaria |
| R03 | A solo lunes y B solo martes, diez jornadas activas cumplidas desde el inicio | La cadena muestra 10/10, racha 10 y descanso los demás días | Unitaria |
| R04 | Un éxito, luego dos éxitos en otro caso, y dos fallos posteriores | El primer éxito no protege. Dos éxitos conceden una protección. El segundo fallo consecutivo reinicia la racha | Unitaria |
| R05 | Hábito creado a las 20 h de Bogotá el 22 de diciembre, con registro ese día | El primer día local es el 22. Se rechazan el 21, fechas futuras, fechas imposibles y descansos ordinarios | Unitaria e integración |
| R06 | En una rutina de dos pasos, saltar A y completar B | Progreso 1/2, A pendiente, sin mensaje de rutina completada. Al reanudar aparece A | Componente |
| R07 | Guardar antes de medianoche y recibir la respuesta después | El día nuevo conserva sus propios valores. Deshacer no modifica otro día | Componente |
| R08 | Meta de 8 con registros de 8 y 4. Subcontadores de 20 minutos y 10 páginas. Límite de evitación de 2 | Promedio 6, unidades separadas, cantidades preservadas. En evitación 2 cumple y 3 excede el límite | Unitaria |
| R09 | Falla un incremento o una edición de calendario. Se abre un mes aún sin cargar | Se recupera la cantidad confirmada, aparece reintento y la celda sin cargar no permite escribir | Componente |
| R10 | Registro con correo por confirmar, confirmación directa, Google, enlace vencido y recuperación de clave | Cada flujo termina en una sesión válida o presenta una acción de recuperación comprensible | Extremo a extremo |
| R11 | Error de lectura, modificación o borrado frente a una cuenta realmente vacía | Se distingue el fallo del estado vacío. La interfaz no anuncia éxito ante errores | Integración |
| R12 | Dos sesiones incrementan el mismo contador desde cero y una reenvía su operación | Resultado final 2, incluso si se pierde una respuesta | Integración |
| R13 | Dos cuentas prueban consulta, edición y referencias entre entidades | Cada cuenta solo usa sus datos. La base rechaza relaciones de propietarios distintos | Integración SQL |
| R14 | Diez hábitos diarios durante 180 días y otro con 450 cumplimientos consecutivos | Las rachas son 180 y 450 respectivamente. Los meses antiguos se recuperan íntegros | Integración |
| R15 | Migrar dos veces A → C y B → C, además de una relación ambigua | Dos rutinas válidas y un registro de C por día. Sin duplicados. Caso ambiguo conservado y documentado | Migración |
| R16 | Enero con meta de 5 y febrero con meta de 10. Editar enero y ensayar reversión | Enero usa 5, febrero usa 10. Se conservan las escrituras posteriores al cambio de esquema | Migración |
| R17 | Reordenar una rutina con teclado y retomar en otro dispositivo | Persiste el orden y se abre el primer paso pendiente | Extremo a extremo |
| R18 | Archivar, restaurar y reiniciar racha | El historial y el récord permanecen. Reiniciar afecta solo a la racha actual | Integración |
| R19 | Editar un hábito sin categoría, filtrar «Cualquier momento» y compartir un hábito | La categoría sigue vacía, el filtro incluye horarios vacíos y el resumen diario no duplica el hábito | Componente |
| R20 | Modificar un registro de hace ocho meses | Calendario, racha, comparativa y exportación coinciden con el nuevo dato | Extremo a extremo |
| R21 | Periodo sin días evaluables o sin periodo anterior comparable | Se muestra «Sin datos» y se omite la variación engañosa | Unitaria |
| R22 | Meta semanal de tres sesiones, dos realizadas y semana aún abierta | Muestra 2/3 pendiente. Al cerrar se resuelve según la meta. Una semana pausada queda excluida | Unitaria |
| R23 | Temporizador activo, suspensión, recarga y cruce de medianoche | La duración se recupera sin duplicar tiempo y el usuario conoce la fecha de imputación | Dispositivo |
| R24 | Rechazar avisos, posponer uno y completar antes del envío | La app sigue siendo utilizable y el aviso pendiente se cancela | Dispositivo |
| R25 | Registrar diez cambios sin red, recargar y reconectar dos veces | Diez operaciones confirmadas, sin pérdidas ni duplicados | Extremo a extremo |
| R26 | Dos dispositivos editan el mismo valor absoluto y uno intenta deshacer una versión antigua | Se presenta el conflicto y se protege el dato más reciente | Integración |
| R27 | Cambiar de cuenta con operaciones pendientes y actualizar el Service Worker | Datos y colas aislados. La actualización conserva cambios y cachés ajenas | Dispositivo |
| R28 | Completar la rutina sin arrastrar, navegar modales con teclado y probar un lector de pantalla | Foco recuperable, nombres claros y cierre de una sola capa con Escape | Accesibilidad |
| R29 | Alternar idioma y tema, recorrer los 12 colores y probar móvil estrecho | Textos coherentes, contraste suficiente y controles esenciales visibles | Visual |
| R30 | Comparar Hoy con 10 y 50 hábitos, cada cuenta con 30 y 450 días de historial | La carga de Hoy depende de la agenda solicitada. Se documentan consultas, bytes y tiempos antes y después | Rendimiento |

## Seguimiento del trabajo

### Primer bloque de implementación

| Orden | Cambio acotado | Comprobación antes de integrar |
|---|---|---|
| 1 | Incorporar Vitest, reloj fijo y datos de regresión. Preparar la fuente local si bloquea la compilación | Reproducir el 3 % del primer día y el caso de racha cero con 100 % de cumplimiento |
| 2 | Extraer las reglas de evaluación diaria y sustituir los cálculos duplicados | R01–R04 y R08 sobre funciones puras |
| 3 | Unificar las fechas y proteger la edición de meses incompletos | R05 y R09 |
| 4 | Separar saltar de fallar, corregir la celebración y vincular deshacer a la fecha | R06 y R07 |
| 5 | Conservar cantidades, validar subcontadores y restaurar tras fallos | R08 y R09 en la interfaz. Repetir R01–R09 antes de publicar |

Si una tarea se adelanta, descontar su esfuerzo de la fase de origen. Las pruebas que reproducen un error se incorporan junto con su corrección para mantener estable la rama principal.

### Capacidad de una persona

| Dedicación efectiva | Fases 1–3 | Fases 1–8 | Fases 1–10 |
|---|---:|---:|---:|
| 10 h por semana | 7–11 semanas | 17–29 semanas | 21–37 semanas |
| 15 h por semana | 5–8 semanas | 12–20 semanas | 14–25 semanas |
| 20 h por semana | 4–6 semanas | 9–15 semanas | 11–19 semanas |

Duraciones redondeadas hacia arriba. Para un calendario académico, reservar por separado las semanas de parciales, entregas y esperas de servicios. Si el tiempo es limitado, cerrar primero el hito B y después el C.

### Criterio de cierre de cada tarea

- [ ] Documentar el comportamiento anterior, el caso de prueba y el resultado esperado.
- [ ] Implementar el cambio en una rama acotada y vincularlo al identificador de la tarea.
- [ ] Ejecutar tipos, lint, pruebas afectadas y compilación. Registrar cualquier limitación pendiente.
- [ ] Si se toca una consulta o una escritura, verificar errores de red, permisos y consistencia de los datos.
- [ ] Si se toca la interfaz, revisar teclado, móvil, ambos idiomas y ambos temas.
- [ ] Si cambia el esquema, guardar la migración, la conciliación de datos y la evidencia de restauración.
- [ ] Actualizar documentación, anotar horas reales y marcar la tarea completa únicamente al pasar sus criterios.

### Decisiones pendientes antes del despliegue

| Momento | Decisión | Propuesta inicial |
|---|---|---|
| Fase 1 | Qué significa completar un hábito de evitación sin cantidades | Pedir confirmación explícita y diferenciar falta de registro de cero observado |
| Fase 3 | Qué hacer con los periodos previos a la primera versión conocida | Conservar registros originales, señalar estimaciones y evitar reconstrucciones irreversibles |
| Fase 4 | Cuánto tiempo mantener elementos en papelera | Probar 30 días, comunicar la fecha de eliminación y permitir restauración |
| Fase 6 | Qué servicio ejecutará avisos programados y cuánto costará | Revisar el entorno de despliegue y validar con una prueba pequeña antes de contratar servicios |
| Fase 7 | Qué se conserva localmente cuando cambia la sesión | Aislar datos por cuenta, explicar cambios pendientes y limpiar datos confirmados al cerrar sesión |
| Fase 8 | Qué dispositivos y tiempos serán referencia | Establecer la línea base en fase 1 con un móvil y un escritorio reproducibles. Acordar límites con mediciones reales |

**Orden de recorte si aumenta el esfuerzo.** Posponer primero el análisis predictivo y las integraciones. Después, reducir gráficos secundarios y avisos adaptativos. Conservar la protección del historial, la recuperación de errores, la accesibilidad de las acciones principales y las pruebas de migración.
