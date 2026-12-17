# Horarios laborales

App web para organizar los turnos de 3 compañeros de trabajo, de forma pareja. La usan los tres, cada uno desde su celular. Los tres ya aprobaron la idea.

## Cómo trabajar conmigo

- Respondeme en español y explicame para qué sirve cada cosa de manera sencilla.
- Cuando me guíes en una configuración (Supabase, deploy, etc.), dame UNA sola acción por mensaje, bien explicada, y esperá mi respuesta antes de seguir.
- Construí la app completa de una sola vez, siguiendo el orden de abajo, sin frenar a pedirme OK entre etapas. Si falta un dato, usá el valor por defecto y avisame al final.
- Probá cada etapa vos mismo antes de pasar a la siguiente, y corregí lo que falle.
- No agregues funciones que no estén en este archivo sin preguntarme.

## Tecnología

- React con Vite (JavaScript) y Supabase (PostgreSQL, login y tiempo real).
- Diseño pensado primero para celular. Textos en español de Argentina.
- Estoy en Windows y uso PowerShell y VS Code.

## La rueda

Hay 2 turnos por día, mañana y tarde, con una persona en cada uno. La tercera descansa. El ciclo es de 3 días:

| | Día 1 | Día 2 | Día 3 |
|---|---|---|---|
| Mañana | 1 | 3 | 2 |
| Tarde | 2 | 1 | 3 |
| Descansa | 3 | 2 | 1 |

El día 4 vuelve a empezar. Cada persona hace siempre mañana, tarde, descanso. Trabajando los 7 días de la semana, cada 21 días a cada uno le tocan 7 mañanas, 7 tardes y 7 descansos, y uno de cada tres domingos libre.

**Regla más importante:** la rueda base nunca se mueve. Se calcula siempre desde la fecha de inicio y no se guarda día por día. Cada cambio aceptado se guarda como una excepción de ese día, por encima de la rueda. Nunca hay que "correr" los días siguientes.

## Pedidos

Todo cambio lo pide uno y lo acepta o rechaza el otro. Si acepta, el calendario se actualiza solo. Si rechaza, queda todo igual.

1. **Cambiar mañana por tarde.** Se pide a quien tiene el otro turno ese mismo día. Los dos trabajan igual, así que no genera deuda.
2. **Pedir que te cubran.** Se pide a quien descansa ese día. Al aceptar, el que cubre elige la compensación:
   - que le devuelvan el día;
   - que se lo paguen (monto opcional; la app solo lo anota, no mueve plata);
   - decidirlo más adelante.
3. **Devolver un día.** El que cubrió elige un día en que él trabaja y el que le debe descansa. Si el otro acepta, la deuda queda saldada. La app sugiere las mejores fechas.

Casos a cuidar:

- No se puede pedir sobre días que ya pasaron.
- Al aceptar, hay que volver a controlar que los turnos de ese día no hayan cambiado desde que se hizo el pedido.
- Si se acepta un cambio, los otros pedidos pendientes de ese mismo día quedan vencidos.
- Un mismo día a favor no se puede usar dos veces.
- Solo el que cubrió puede cambiar la compensación o marcar que ya le pagaron.

## Avisos antes de aceptar

La app avisa, pero no prohíbe:

- si alguien saldría a la tarde y entraría a la mañana siguiente;
- si a alguien le quedarían muchos días seguidos de trabajo (propuesta: avisar desde 4).

Es normal que aparezcan seguido: por cómo es la rueda, quien cubre un día suelto siempre queda con 5 días seguidos y una tarde seguida de mañana. En cambio, un cambio de mañana por tarde suelto no trae ninguno de los dos problemas.

## Pantallas

- **Calendario:** vista del mes con mis turnos y otra con los tres. Al tocar un día se ve quién está en cada turno y se puede hacer un pedido. Los días cambiados se distinguen de los de la rueda.
- **Pedidos:** los que tengo que responder, los que hice y el historial.
- **Saldo:** mañanas, tardes, descansos, domingos trabajados y feriados trabajados de cada uno, y quién le debe un día a quién. Los tres ven todo.

## Seguridad

- Entran solo los tres, con mail y contraseña. Las cuentas las creo yo en Supabase y el registro público queda desactivado.
- RLS activado en todas las tablas: sin ser del equipo no se ve nada.
- Los turnos y pedidos no se modifican directo desde la app, sino con funciones en la base que controlan quién pide y quién acepta.
- Las claves van en `.env`, que no se sube a GitHub. La clave `service_role` no se usa nunca en la app.

## Afuera de esta versión

Enfermedades, vacaciones, compromisos fijos y avisos por WhatsApp o Gmail.

## Diseño

La referencia es `diseno.png`, que está en esta carpeta: miralo antes de hacer las pantallas y respetalo. Muestra, de izquierda a derecha y de arriba a abajo: Calendario, Los tres, Pedir un cambio, Pedidos, Saldo e Ingresar. Los nombres y datos son de ejemplo.

- **Colores con significado, iguales en toda la app:** Mañana `#FFD84D`, Tarde `#FF9466`, Descanso `#DCEBF7`.
- Texto y botones principales `#1F1B2D`; texto secundario `#5E5870`; líneas `#E4E1EA`; fondo blanco; fondo de avisos `#FFF0E8`.
- Los colores siempre van acompañados de la letra o la palabra, para que no dependan solo del color.
- Tipografía Figtree (instalada con `@fontsource-variable/figtree`). Títulos de 30 a 36 px en peso 800; texto de 16 px; nada menor a 13 px.
- La franja de arriba del Calendario toma el color del turno de hoy y dice en grande qué me toca: "Vas a la mañana", "Vas a la tarde" o "Hoy descansás".
- Esquinas redondeadas (12 a 18 px), sin sombras ni degradados. Botones y zonas para tocar de al menos 44 px.
- Barra de abajo con Calendario, Pedidos (con la cantidad por responder) y Saldo.
- Los días cambiados llevan un punto. El día de hoy lleva un borde oscuro.
- Textos cortos y hablados de "vos". Pensar también las pantallas vacías ("No tenés pedidos para responder"), las de carga y los errores.
- En computadora, la misma app centrada, con un ancho máximo de unos 560 px.

## Orden de construcción

1. Reglas de la rueda, los avisos y los conteos, separadas de las pantallas y con pruebas automáticas.
2. Las seis pantallas, con un **modo de prueba**: si no hay `.env`, la app arranca con datos de ejemplo y permite elegir cuál de las tres personas soy. Así la pruebo sin configurar nada.
3. Archivos SQL para Supabase en la carpeta `supabase/`: uno con tablas, funciones y permisos, y otro con mis datos (nombres, mails, fecha de inicio y feriados nacionales) para completar. Probá el SQL en un Postgres de prueba, por ejemplo con PGlite, incluyendo los permisos y cada caso a cuidar.
4. Login y conexión con Supabase cuando existe `.env`, con actualización en vivo entre celulares.
5. Que se pueda instalar en el celular como app (manifest e íconos) y quede lista para publicar.
6. Revisión final: correr las pruebas, compilar y recorrer todas las pantallas en tamaño celular.

Crear el proyecto de Supabase, las tres cuentas y publicar la app lo hago yo, guiado de a una acción por mensaje, cuando lo anterior esté terminado.

## Datos por defecto, fáciles de cambiar

- Se trabaja todos los días, domingos y feriados incluidos.
- Persona 1: Elias. Persona 2 y Persona 3: nombres a completar.
- La rueda arranca el 1 de enero de 2027.
- Los turnos se llaman Mañana y Tarde, sin hora hasta que la cargue.
- Los feriados se pueden agregar y quitar desde la pantalla Saldo.
