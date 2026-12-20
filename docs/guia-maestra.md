# Guía maestra de EnComún

Un capítulo por etapa: teoría, dónde verla, ejercicios, preguntas de entrevista y errores comunes.

## Capítulo 0. El dominio y cómo modelarlo

### Teoría
- **Primero el problema, luego las tablas.** Las entidades salen de frases del usuario: "Julián pagó el predial"
  contiene un participante, un movimiento y un reparto.
- **Invariante:** algo que siempre debe ser cierto. Aquí: los asientos de cada movimiento suman cero y las
  participaciones vigentes suman 1. Un buen modelo hace difícil romperlos.
- **Libro inmutable:** se agregan hechos, no se editan. Corregir es registrar el inverso. Así funciona la contabilidad.
- **Dinero sin flotantes:** en JavaScript `0.1 + 0.2 !== 0.3`. Se usan enteros (`bigint` en la base).
- **Fracciones exactas:** 1/3 no tiene decimal finito. Se guardan numerador y denominador.

### Dónde verlo
`diseno.md` (modelo y algoritmos) y `bocetos/cuentas.js` (reparto y transferencias en 40 líneas).

### Ejercicios
1. Reparte $1.000.000 entre tres tercios a mano. ¿Quién recibe el peso que sobra y por qué?
2. Rosa (1/3) fallece y deja tres hijos. ¿Qué fracción tiene cada uno? (Respuesta: 1/9.)
3. Ejecuta en la consola de un boceto `Cuentas.repartir(1000000, Cuentas.personas)` y explica el resultado.

### Preguntas de entrevista
- **¿Por qué no guardar solo el saldo?** No se puede auditar y dos escrituras simultáneas lo dañan. El libro
  explica cada número; el saldo se puede materializar después como caché.
- **¿Cómo evitas perder pesos al redondear?** Parte entera para todos y sobrante a los mayores restos, con un
  desempate fijo para que el resultado sea repetible.
- **¿Qué pasa si cambia una participación?** Nada hacia atrás: el reparto quedó escrito en los asientos.
- **¿Qué es idempotencia y dónde la necesitas?** Repetir una solicitud no duplica el efecto. Al registrar un
  gasto desde un celular con mala señal.

### Errores comunes
Usar `float` para dinero; borrar registros "para corregir"; validar que la suma sea 1 con decimales; mezclar
reglas legales con acuerdos de la familia.

## Capítulo 1. La base: Node, NestJS, Prisma y React

### Teoría
- **Node y el event loop:** un solo hilo ejecuta tu JavaScript. Las esperas de red y disco se delegan y vuelven
  como promesas; `await` cede el turno. Un cálculo pesado y síncrono bloquea a todos los usuarios.
  En Spring clásico, en cambio, cada petición suele tener su propio hilo.
- **ESM:** el proyecto usa módulos estándar. Por eso los `import` locales terminan en `.js` aunque el archivo sea `.ts`.
- **NestJS:** `@Module` agrupa, `@Controller` recibe HTTP y los proveedores (`@Injectable`) se inyectan por el
  constructor. Es el mismo modelo mental de Spring.
- **Prisma:** el esquema es la fuente; de él salen el cliente tipado y las migraciones SQL, que se versionan.
- **React y TanStack Query:** los datos del servidor no se copian a `useState`. Se piden con `useQuery`, que da
  los estados de carga, éxito y error, y guarda en caché.
- **Proxy en vez de CORS:** la web y la API se sirven desde el mismo origen (Vite en desarrollo, nginx en Docker).

### Dónde verlo
| Concepto | Archivo |
|---|---|
| Fallar al arrancar si falta configuración | `api/src/config/env.ts` y su prueba |
| Inyección de dependencias | `api/src/health/health.controller.ts` |
| La misma configuración en pruebas y producción | `api/src/app.setup.ts` |
| Pruebas contra una base real | `api/test/health.e2e-spec.ts` |
| Estados de carga y error | `web/src/paginas/Inicio.tsx` |
| Imagen en dos fases | `api/Dockerfile` |

### Ejercicios
1. Apaga la base (`docker compose stop db`), recarga la web y explica cada paso hasta el mensaje de error.
2. Agrega a `env.ts` una variable obligatoria, escribe primero la prueba y haz que pase.
3. Agrega el campo `direccion` a `Bien` y genera la migración. Lee el SQL que produce.

### Preguntas de entrevista
- **¿Qué es el event loop?** El ciclo que reparte el único hilo entre las tareas listas. Lo que espera E/S no
  lo ocupa.
- **¿Por qué 503 y no 500 en `/health`?** 503 dice "no disponible por ahora", y un balanceador puede sacar la
  instancia de rotación. El detalle del error se registra, no se envía.
- **¿Por qué Testcontainers y no una base en memoria?** Se prueba el mismo motor de producción, con su SQL,
  sus tipos y sus bloqueos.
- **¿Para qué la imagen en dos fases?** Se compila en una y se ejecuta en otra sin el código fuente.

### Errores comunes
Olvidar el `.js` en los `import`; lanzar promesas sin `await`; exponer el mensaje interno de un error; subir `.env`.

### Limitación conocida (capítulo 1)
La primera imagen de la API incluía todas las dependencias de desarrollo. En la etapa 7 se construyó en fases (de 1,08 GB a 816 MB);
el resto es la CLI de Prisma, que sigue aplicando las migraciones al arrancar. Separarlas en un paso aparte quedó como mejora pendiente.

## Capítulo 2. Acceso, permisos y participaciones

### Teoría
- **Autenticación y autorización no son lo mismo.** Autenticar es saber quién eres (correo y clave);
  autorizar es saber qué puedes hacer (administrar, solo ver).
- **Guardar claves:** nunca la clave, solo su huella con un algoritmo lento y una sal propia (aquí `scrypt`).
  La sal evita que dos claves iguales den la misma huella. La comparación se hace en tiempo constante.
- **Sesión en cookie `HttpOnly`:** el JavaScript de la página no puede leerla, así que un script malicioso no
  se la lleva. `SameSite=Strict` evita que otro sitio la use para hacer peticiones a nombre del usuario.
  Un `localStorage` no tiene ninguna de las dos protecciones.
- **JWT:** un token firmado que lleva el identificador del usuario. Quien lo tiene no necesita consultar la base
  para que lo reconozcan, pero tampoco se puede revocar antes de que venza sin guardar algo en el servidor.
- **No filtrar información:** el mismo mensaje y tiempo si el correo no existe o la clave es incorrecta; y 404
  (no 403) cuando alguien pide una casa ajena, para no revelar que existe.
- **Invitaciones de un solo uso:** el código se muestra una vez; en la base solo queda su huella SHA-256.
  Aceptarla es un `UPDATE ... WHERE` con las mismas condiciones, de modo que dos personas a la vez no pasan.
- **Historia en lugar de edición:** al cambiar el reparto se cierra la participación anterior (`hasta`) y se
  crea otra. Más adelante, los movimientos viejos seguirán apuntando a cómo eran las partes entonces.
- **Bloqueo de fila (`FOR UPDATE`):** dos administradores guardando a la vez se turnan en vez de pisarse.
- **Fracciones exactas:** se suman con `BigInt` y se simplifica con el máximo común divisor.
- **Plano proporcional:** para N cuartos se divide el grupo en dos mitades de peso parecido y se corta por el
  lado más largo, recursivamente. Las áreas son exactas y no quedan cuartos como ranuras.

### Dónde verlo
| Concepto | Archivo |
|---|---|
| Huella de claves | `api/src/auth/clave.ts` |
| Mismo tiempo con o sin usuario | `api/src/auth/auth.service.ts` (`señuelo`) |
| Cookie de sesión y límite de intentos | `api/src/auth/auth.controller.ts` |
| Permisos y 404 a extraños | `api/src/bienes/bienes.service.ts` (`miembro`, `administrador`) |
| Suma exacta de partes | `api/src/dominio/fracciones.ts` |
| Invitación de un solo uso | `bienes.service.ts` (`invitar`, `aceptar`) |
| Cuartos proporcionales | `web/src/plano/distribuir.ts` |
| Formulario que no deja guardar hasta sumar 1 | `web/src/plano/Reparto.tsx` |

### Ejercicios
1. Entra con una clave equivocada diez veces seguidas. ¿Qué responde la API y por qué?
2. Con dos navegadores, acepta la misma invitación en ambos. Explica quién gana y por qué no hay empate.
3. Agrega un quinto heredero con 1/10 y ajusta los demás para que sumen 1. Mira cómo cambia el plano.
4. En `distribuir.ts`, cambia el criterio de corte para que siempre sea vertical. ¿Qué pruebas fallan?

### Preguntas de entrevista
- **¿Por qué cookie y no `localStorage` para el token?** La cookie `HttpOnly` no se puede leer desde JavaScript,
  así que un XSS no puede robarla; con `localStorage` sí. A cambio hay que pensar en CSRF, que cubre `SameSite`.
- **¿Por qué 404 y no 403 al pedir la casa de otra familia?** Un 403 confirma que existe. Es una fuga pequeña
  pero real de información.
- **¿Cómo evitas que dos personas acepten la misma invitación?** La condición vive en el `UPDATE` y se mira
  cuántas filas cambió; si no cambió ninguna, otra persona llegó primero.
- **¿Por qué `BigInt` para sumar fracciones?** Con decimales, 1/3 + 1/3 + 1/3 no es exactamente 1. Con enteros
  grandes la comparación es exacta.
- **¿Qué es una condición de carrera y dónde podía pasar aquí?** Dos cambios de reparto a la vez; se resuelve
  con una transacción y un bloqueo de la fila del bien.

### Errores comunes
Comparar claves con `===`; devolver el hash en la respuesta; validar solo en el navegador; usar 403 donde
debería ser 404; sumar fracciones con `number`.

### Limitaciones conocidas
- No hay recuperación de clave ni verificación de correo.
- No se puede quitar a una persona de un bien ni revocar una sesión antes de las 12 horas.
- La invitación se comparte copiando un enlace; no se envía por correo.
- El límite de intentos es por dirección IP y vive en memoria: con varias instancias haría falta un almacén
  compartido (etapa 7).

## Capítulo 3. El libro: dinero, asientos e idempotencia

### Teoría
- **Partida doble simplificada:** cada movimiento genera un asiento por persona y todos suman cero. El saldo de
  alguien es la suma de sus asientos; nadie "tiene" un saldo guardado que pueda quedar desactualizado.
- **Signo de los saldos:** positivo, le deben; negativo, debe. Un gasto lo paga una persona (+total) y cada parte
  se descuenta; una renta la cobra una persona (−total, porque es plata de todos) y cada parte se acredita.
- **Dinero en pesos enteros:** `BigInt` en la base y en el servidor, `number` solo en la respuesta (seguro hasta
  9×10¹⁵). Nunca decimales: `0.1 + 0.2 !== 0.3`.
- **Restos mayores:** repartir 100 entre tres no da 33,33. Todos reciben el piso y los pesos que sobran van, uno a
  uno, a quienes tenían el resto más grande. La suma da exacto y nadie se aparta más de un peso.
- **El libro no se edita:** un error se corrige con un movimiento REVERSO con los asientos de signo contrario.
  La base lo impone con triggers; no depende de que el código se porte bien.
- **Invariante en la base:** un trigger diferido comprueba al confirmar la transacción que los asientos suman cero.
- **Idempotencia:** el cliente genera una clave por intento. Si la petición llega dos veces (mala señal, doble
  clic), el servidor devuelve el movimiento ya creado (200) en vez de duplicarlo (201). Con la misma clave pero
  otros datos responde 409, porque sería un error del cliente.
- **Concurrencia:** cuatro peticiones iguales a la vez se turnan con un bloqueo de la fila del bien
  (`SELECT … FOR UPDATE`); la segunda ya encuentra a la primera.
- **Archivos subidos son entrada hostil:** el tipo se decide por los primeros bytes (PDF, PNG, JPG), no por la
  extensión ni por lo que diga el cliente; el nombre se limpia; el límite es de 5 MB; se entrega como descarga
  (`attachment`) con `nosniff` y solo a quienes participan.
- **Todo límite se prueba en la pila real:** nginx limita por defecto a 1 MB el cuerpo de una petición. Las
  pruebas con supertest no pasan por nginx; por eso se probó también con la pila completa.

### Dónde verlo
| Concepto | Archivo |
|---|---|
| Restos mayores con enteros grandes | `api/src/dominio/reparto.ts` y su prueba |
| Asientos, idempotencia y bloqueo | `api/src/libro/libro.service.ts` (`registrar`) |
| Triggers de inmutabilidad y suma cero | `api/prisma/migrations/*_libro/migration.sql` |
| Tipo de archivo por contenido | `libro.service.ts` (`tipoPorContenido`) |
| Descarga segura | `api/src/libro/libro.controller.ts` (`descargar`) |
| Vista previa del reparto | `web/src/libro/repartoVista.ts` |
| Plano con saldos | `web/src/plano/Plano.tsx` |

### Ejercicios
1. Anota un gasto de $100 entre tres tercios. ¿A quién le toca el peso que sobra y por qué a él?
2. Intenta en `psql` un `UPDATE movimientos SET pesos = 1`. Lee el mensaje y explica quién lo impide.
3. Envía dos veces el mismo `claveIdempotencia` con `curl`. Compara los códigos 201 y 200.
4. Sube un `.exe` renombrado como `recibo.pdf`. ¿Por qué lo rechaza?

### Preguntas de entrevista
- **¿Por qué no guardar el saldo en una columna?** Puede desincronizarse del historial. Con asientos el saldo es
  una consecuencia y siempre se puede auditar.
- **¿Cómo evitas cobrar dos veces?** Con una clave de idempotencia generada en el cliente y una restricción
  única en la base. El bloqueo de fila resuelve las repeticiones simultáneas.
- **¿Qué hace que un libro contable sea de fiar?** Que nada se borra ni se edita, que cada movimiento cuadra y
  que esas dos reglas las imponga la base y no solo la aplicación.
- **¿Qué riesgos tiene recibir archivos?** Tipo falso, nombres con rutas, tamaño, y servirlos de forma que el
  navegador los ejecute. Se mitiga validando contenido, limpiando el nombre, limitando y entregando como descarga.
- **¿Qué problema hay en guardar archivos en la base?** Hace crecer y volver lenta la base y las copias de
  seguridad; para producción se usa almacenamiento de objetos (se anota para la etapa 7).

### Errores comunes
Calcular el reparto con `number` y decimales; recalcular el pasado con las partes actuales; "arreglar" un
movimiento editándolo; confiar en el `Content-Type` del cliente; olvidar los límites del proxy.

### Limitaciones conocidas
- Los soportes se guardan en la base (hasta 5 por movimiento); en producción irían a almacenamiento de objetos.
- Las disputas, los pagos entre herederos y los acuerdos de pago llegan en la etapa 4.
- El libro muestra los últimos 200 movimientos; falta paginar.

## Capítulo 4. Pagos, disputas y acuerdos

### Teoría
- **Un pago no se reparte, se compensa:** si Beto le paga $500 a Ana, a Beto le suben $500 y a Ana le bajan $500.
  Los dos se acercan a cero. Sigue habiendo asientos que suman cero, y el saldo sigue siendo una suma.
- **Transferencias que dejan todo a paz:** se empareja al que más debe con al que más le deben y se repite.
  Cada pago salda al menos a una persona, así que hay a lo sumo *n − 1* pagos. Encontrar el mínimo absoluto es
  un problema NP-difícil (equivale a particionar en subconjuntos que suman cero); la heurística es corta, exacta
  y determinista, que es lo que importa aquí.
- **Máquinas de estado:** una disputa pasa de `ABIERTA` a `RESUELTA` o `RETIRADA` y no vuelve. Un acuerdo pasa de
  `PROPUESTO` a `VIGENTE` o `CANCELADO`. Las transiciones válidas se escriben en la consulta: `UPDATE … WHERE
  estado = 'ABIERTA'`. Si cambia 0 filas, otra persona llegó primero y se responde 409.
- **Estado derivado, no guardado:** si una cuota está pagada, vencida o pendiente se calcula al leer, mirando si
  su pago fue reversado y qué día es hoy. Un dato guardado se desactualizaría; uno calculado no.
- **Quién puede qué:** el acreedor es el único que acepta (nadie compromete a otro a recibir en cuotas); quien
  debe o administra propone; quien abrió una disputa la retira; solo quien administra la resuelve.
- **Restricciones en la base:** un índice único parcial (`WHERE estado = 'ABIERTA'`) impide dos disputas abiertas de
  la misma persona; un `CHECK` impide un pago sin destinatario o a uno mismo.
- **Valores nuevos en un `enum` de PostgreSQL:** no se pueden usar dentro de la misma transacción que los crea;
  por eso el `CHECK` compara como texto (`tipo::text = 'PAGO'`).
- **Un error de conexión no es "sin sesión":** un 401 significa que no hay sesión; un 503, que el servidor no
  respondió. Confundirlos saca al usuario de su cuenta cada vez que la red parpadea.

### Dónde verlo
| Concepto | Archivo |
|---|---|
| Transferencias a paz | `api/src/dominio/transferencias.ts` |
| Cuotas con fin de mes y pesos sobrantes | `api/src/dominio/cuotas.ts` |
| Pago con cuota, reverso y estado derivado | `api/src/libro/libro.service.ts` (`registrarPago`), `api/src/acuerdos/acuerdos.service.ts` (`presentar`) |
| Disputas y transiciones | `api/src/disputas/disputas.service.ts` |
| Índice único parcial y `CHECK` | `api/prisma/migrations/*_pagos_disputas_acuerdos/migration.sql` |
| Panel "Para quedar a paz" | `web/src/pagos/Paz.tsx` |
| Fallo de conexión vs. sin sesión | `web/src/App.tsx` y `web/src/App.test.tsx` |

### Ejercicios
1. Con saldos de −70, +30, +25 y +15 calcula a mano las transferencias y compáralas con `transferir`.
2. Reversa un pago que pagaba una cuota y observa cómo la cuota vuelve a "Pendiente" sin tocar la cuota.
3. Cambia la fecha de una cuota a una pasada con SQL y mira el acuerdo pasar a "Incumplido".
4. Abre dos pestañas e intenta resolver la misma disputa a la vez. ¿Quién gana y qué ve el otro?

### Preguntas de entrevista
- **¿Por qué calcular el estado de una cuota al leer?** Porque depende de algo que cambia (un reverso, el
  calendario). Guardarlo obliga a mantenerlo sincronizado; calcularlo no.
- **¿Cómo evitas que dos personas cierren la misma disputa?** Con la condición de estado dentro del `UPDATE` y
  revisando cuántas filas cambió. No se lee primero y se escribe después: eso deja una ventana de carrera.
- **¿Qué pasa si se reversa un pago que cubría una cuota?** La cuota guarda el id del pago; el pago queda
  reversado, así que la cuota se lee como pendiente y se puede volver a pagar. El historial no se toca.
- **¿Por qué la heurística de transferencias no es óptima y por qué está bien?** Minimizar pagos es NP-difícil;
  con 4 o 5 herederos la diferencia con el óptimo es de, a lo sumo, uno o dos pagos, y la heurística es
  predecible, explicable y rápida.
- **¿Por qué 409 y no 400 al abrir una segunda disputa?** La solicitud es válida; el conflicto es con el estado
  actual de los datos.

### Errores comunes
Guardar estados que se pueden derivar; leer-y-luego-escribir sin condición en el `UPDATE`; tratar cualquier
error de red como cierre de sesión; permitir que el deudor acepte su propio acuerdo.

### Limitaciones conocidas
- Un acuerdo no impide pagos fuera de él ni descuenta intereses o mora: solo ordena cuotas fijas.
- Un acreedor sin cuenta no puede aceptar; hay que invitarlo primero.
- Las disputas no tienen hilo de comentarios: se abre una, se resuelve o se retira.
- La suma de acuerdos abiertos de una persona puede superar su deuda, porque cada propuesta se valida por separado.

## Capítulo 5. Votaciones ponderadas y uso exclusivo

### Teoría
- **Votar por partes, no por cabezas:** en una comunidad el voto pesa lo que pesa la cuota. Con partes 1/2, 1/4 y
  1/4, quien tiene la mitad no basta para una mayoría simple (la mitad no es *más* de la mitad).
- **Umbrales exactos:** se comparan fracciones multiplicando en cruz con `BigInt`. "Más de" y "al menos" son
  comparaciones distintas (`>` y `≥`); confundirlas es el error clásico en votaciones.
- **Decidir antes de tiempo:** una votación se aprueba en cuanto los votos a favor alcanzan el umbral, y se rechaza en
  cuanto lo máximo que aún podría sumar a favor (todo menos lo que votó en contra o se abstuvo) ya no lo alcanza.
  No hace falta esperar al último votante.
- **Congelar el peso:** el reparto vigente al abrir la propuesta se copia a su propia tabla. Una decisión se mide con
  las reglas con que empezó, igual que el libro conserva el reparto de cada movimiento.
- **Estado derivado:** "abierta, aprobada, rechazada o vencida" no se guarda; se calcula con los votos y la fecha.
  Una propuesta decidida sigue decidida aunque pase el plazo.
- **Votar y cerrar sin carreras:** votar toma el mismo bloqueo del bien que usan los movimientos; así nadie cuela un
  voto después de que la votación se decidió.
- **Reutilizar el libro:** el uso exclusivo no inventa un mecanismo de cobro; cada mes es una renta del libro, con su
  reparto exacto, su idempotencia (`uso:<id>:<fecha>`) y la posibilidad de reversarla.
- **Generación bajo demanda, no con cron:** "cobrar los meses pendientes" calcula qué fechas faltan y es seguro
  repetirlo. Un cron sería un proceso más; esto funciona aunque el servidor haya estado apagado un mes.
- **Fechas sin sorpresas:** cada fecha de cobro se calcula desde la de inicio (`inicio + k meses`), no desde la
  anterior; así un 31 de enero da 28 de febrero y vuelve al 31 de marzo.

### Dónde verlo
| Concepto | Archivo |
|---|---|
| Umbrales y decisión anticipada | `api/src/dominio/votacion.ts` y su prueba |
| Peso congelado y bloqueo al votar | `api/src/decisiones/votaciones.service.ts` |
| Fechas de cobro | `api/src/dominio/cobros.ts` |
| Cobro del uso reutilizando el libro | `api/src/decisiones/usos.service.ts` (`liquidar`) |
| `CHECK` de datos de uso por tipo | `api/prisma/migrations/*_decisiones/migration.sql` |
| Barra de votos con la meta | `web/src/decisiones/BarraVotos.tsx` |

### Ejercicios
1. Con partes 1/3, 1/3, 1/6 y 1/6, ¿puede aprobar una mayoría simple alguien con 1/3? ¿Y dos personas con 1/3 y 1/6?
2. Abre una propuesta, cambia el reparto y vota. ¿Cuánto vale tu voto? ¿Por qué?
3. Cobra el uso exclusivo dos veces seguidas y mira el libro: ¿cuántos movimientos hay?
4. Reversa un mes cobrado y vuelve a cobrar. ¿Se vuelve a generar? (Respuesta en las limitaciones.)

### Preguntas de entrevista
- **¿Cómo evitas que alguien vote después de que la votación se decidió?** Con un bloqueo de fila por bien en la misma
  transacción que revisa el estado y escribe el voto.
- **¿Por qué calcular el resultado en vez de guardarlo?** Depende de votos que pueden cambiar mientras está abierta y del
  calendario. Guardar el resultado exigiría mantenerlo sincronizado.
- **¿Por qué no un cron para los cobros?** Un cron es otro proceso que falla en silencio. Un cálculo idempotente "a lo
  que falte" se recupera solo y se puede probar sin tocar el reloj.
- **¿Qué significa que una operación sea idempotente aquí?** Que repetirla, o ejecutarla desde dos pestañas, deja el
  mismo estado: cada mes tiene su propia clave y la base impide duplicarla.
- **¿Por qué `>` para la mayoría simple y `≥` para dos tercios?** "Mayoría simple" es más de la mitad; con exactamente la
  mitad hay empate. "Dos tercios" se cumple en el umbral.

### Errores comunes
Contar personas en vez de partes; confundir `>` con `≥`; recalcular el peso con el reparto actual; guardar un estado que
puede derivarse; programar tareas periódicas cuando basta con un cálculo idempotente.

### Limitaciones conocidas
- Un mes cobrado y luego reversado **no se vuelve a cobrar**: su clave de idempotencia ya existe. Corregirlo exige
  registrar a mano la renta correcta. Es deliberado, pero conviene avisarlo en la pantalla.
- No hay prorrateo de meses parciales ni ajuste anual del canon.
- La votación no tiene delegación ni voto por poder, y no se puede cancelar una vez abierta.
- Aprobar una venta no la ejecuta; es solo constancia.

## Capítulo 6. Venta, compra de una parte e informe

### Teoría
- **Simular y ejecutar con el mismo cálculo:** la simulación y el registro de la venta salen de la misma función
  (`liquidarVenta`). Una prueba exige que lo que queda en el libro coincida con lo simulado; si algún día difieren, falla.
- **Reutilizar el libro de nuevo:** vender no crea una tabla de "pagos de la venta". Anota una renta (el precio) y un gasto
  (los gastos) a nombre de quien recibe el dinero; los saldos y el panel "Para quedar a paz" ya hacen el resto.
- **Pasos idempotentes en vez de transacción global:** registrar la venta son varias escrituras en distintos servicios. Cada una
  tiene su clave (`venta:<propuesta>:precio`, `:gastos`), así que repetir la petición después de un fallo la completa sin duplicar.
- **Transacción cuando hay que cambiar partes:** aceptar una compra cambia las partes, el estado de la oferta y escribe un pago.
  Aquí sí va todo en una transacción con el bien bloqueado: o pasa todo o no pasa nada. Para eso el registro del pago se expuso
  como método que recibe la transacción (`registrarPago(tx, …)`), en lugar de abrir otra y bloquearse a sí mismo.
- **Aritmética exacta de fracciones:** sumar y restar partes con `BigInt` y simplificar con el máximo común divisor; el resultado
  debe seguir sumando exactamente 1.
- **Máquina de estados de la oferta:** `PROPUESTA → ACEPTADA | RECHAZADA | CANCELADA`, con la condición de estado dentro del
  `UPDATE`. Dos aceptaciones simultáneas: una gana y la otra recibe 409.
- **Documentos generados:** el PDF se arma en el servidor y se entrega como descarga (`attachment`, `nosniff`, sin caché), solo a
  quienes participan. Se probó con el archivo real: un error de posición (el cursor se quedaba en la columna de importes)
  solo se vio mirando las coordenadas del texto, no con una prueba que mire la cabecera.

### Dónde verlo
| Concepto | Archivo |
|---|---|
| Liquidación y simulación | `api/src/dominio/venta.ts`, `api/src/ventas/ventas.service.ts` |
| Aceptar una compra en una transacción | `api/src/ventas/compras.service.ts` (`aceptar`) |
| Aritmética de fracciones | `api/src/dominio/fracciones.ts` |
| PDF | `api/src/informe/informe.service.ts` |
| Tabla de liquidación | `web/src/ventas/Venta.tsx` |

### Ejercicios
1. Simula una venta de $3.000.000 en la casa de ejemplo. ¿Quién queda "debiendo poner" y por qué?
2. Propón que Beto le compre 1/8 a Ana y acepta. Revisa las partes antes y después, y el pago en el libro.
3. Intenta aceptar dos veces la misma oferta desde dos pestañas.
4. Descarga el PDF y compáralo con la pantalla: ¿qué falta y por qué?

### Preguntas de entrevista
- **¿Cómo garantizas que lo simulado es lo que se registra?** Un solo cálculo para ambos y una prueba que compara el resultado
  con el libro.
- **¿Por qué la venta usa pasos idempotentes y la compra una transacción?** La venta se apoya en un servicio que ya es
  idempotente y no cambia estructuras; la compra cambia partes, estado y dinero a la vez y no puede quedar a medias.
- **¿Qué problema habría si el pago se registrara con una transacción distinta a la de las partes?** Un fallo entre las dos
  dejaría el dinero movido y las partes sin cambiar, o al revés. Y dos transacciones bloqueando la misma fila se esperan
  la una a la otra (interbloqueo).
- **¿Cómo pruebas un PDF?** Cabecera y cierre válidos, tipo y nombre de archivo, permisos, y —para el diseño— mirar las
  posiciones del texto o la imagen renderizada; una prueba de "devuelve 200" no ve que los títulos estén mal puestos.

### Errores comunes
Calcular dos veces con fórmulas parecidas en vez de una sola; anidar transacciones que bloquean la misma fila; confiar en que
"el archivo se descargó" significa que "se ve bien"; dejar que las fracciones crezcan sin control.

### Limitaciones conocidas
- No hay derecho de preferencia ni avalúo: la compra es un acuerdo entre dos personas.
- Reversar la venta en el libro no "des-vende" el bien (la fila de venta queda); por ahora se corrige a mano.
- El PDF muestra los últimos 60 movimientos y no incluye acuerdos de pago, votaciones ni soportes.

## Capítulo 7. Llevarlo a producción sin engañarse

### Teoría
- **Configuración por entorno, secretos fuera del código:** la API se niega a arrancar sin `JWT_SECRET` de 32 caracteres y sin
  `DATABASE_URL`. En `render.yaml` el secreto de sesión lo genera la plataforma y la base se pega en el panel; el repositorio no
  contiene ninguno real. Las claves de `docker-compose.yml` son solo de desarrollo y están marcadas como tales.
- **Mismo origen para la web y la API:** nginx (en Docker) y los `rewrites` de Vercel reenvían `/api`. Así la cookie de sesión es
  `HttpOnly; SameSite=Strict; Secure` y no hace falta abrir CORS.
- **Cabeceras de seguridad:** `Content-Security-Policy` mínima (solo recursos propios y las tipografías de Google),
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`. Se comprobaron en la pila real y se miró que la web y la documentación de la
  API siguieran funcionando con la política puesta: una CSP que rompe la aplicación no se queda.
- **Imágenes de contenedor en fases:** compilar en una fase y ejecutar en otra, sin el compilador ni las pruebas. Bajó de 1,08 GB a
  816 MB; el resto es la CLI de Prisma que aplica las migraciones al arrancar. El contenedor declara un `HEALTHCHECK`.
- **Dependencias con vulnerabilidades:** `npm audit --omit=dev` marcó `effect` (una dependencia fija de la CLI de Prisma). En vez de
  bajar de versión Prisma, `overrides` fuerza la versión corregida de la misma línea (3.22.6) y se comprobó que las migraciones
  siguen aplicándose. Quedó en 0 vulnerabilidades.
- **Datos de muestra reproducibles:** `scripts/cargar-demo.mjs` crea una casa por la API pública, sin tocar la base. Sirve para
  una demostración y también como prueba de humo de un despliegue nuevo.
- **Lo que no se hizo importa tanto como lo que sí:** no hay prueba de navegador automatizada (Playwright); la interfaz se probó con
  Testing Library y recorridos manuales. El flujo de CI no se ha ejecutado en GitHub porque el repositorio aún es local.

### Dónde verlo
| Concepto | Archivo |
|---|---|
| Despliegue de la API | `render.yaml`, `api/Dockerfile` |
| Web y cabeceras | `web/nginx.conf`, `web/vercel.json.ejemplo` |
| Pasos y límites | `docs/despliegue.md` |
| Datos de muestra | `scripts/cargar-demo.mjs` |
| Integración continua | `.github/workflows/ci.yml` |

### Ejercicios
1. Quita la cabecera `Content-Security-Policy` de nginx y abre la consola del navegador. Luego ponla y rompe a propósito un
   recurso (por ejemplo, carga una imagen de otro sitio). ¿Qué dice el navegador?
2. Arranca la API sin `JWT_SECRET`. ¿Qué mensaje obtienes y por qué es mejor fallar así?
3. Ejecuta el script de muestra contra la pila local y entra con cada una de las cuatro cuentas.
4. Busca en `docs/despliegue.md` tres límites del montaje y explica qué harías para cada uno con usuarios reales.

### Preguntas de entrevista
- **¿Cómo manejas secretos?** Fuera del repositorio; variables de entorno validadas al arrancar; el secreto de sesión generado por la
  plataforma; las claves de desarrollo, marcadas como tales.
- **¿Por qué una cookie `HttpOnly` y un único origen en lugar de un token en `localStorage` con CORS?** Un XSS no puede leer la
  cookie, `SameSite=Strict` frena el CSRF y no hay que abrir CORS.
- **¿Qué es una CSP y qué riesgo tiene ponerla mal?** Una lista de qué recursos puede cargar la página. Si es demasiado estricta
  rompe la aplicación; si es demasiado laxa no protege. Se prueba en el navegador real.
- **¿Qué haces ante una vulnerabilidad en una dependencia transitiva?** Evaluar si el código vulnerable se ejecuta en producción,
  buscar una versión corregida compatible, forzarla con `overrides` y volver a probar; bajar una versión mayor es el último recurso.
- **¿Qué cambiarías para escalar?** Almacenamiento de objetos para los soportes, límite de intentos compartido (Redis), migraciones
  como paso aparte, correo para verificación y recuperación de clave, y pruebas de navegador automatizadas.

### Errores comunes
Probar solo en `localhost`; ignorar el tamaño de la imagen; copiar una CSP de internet sin probarla; dejar claves reales "temporalmente"
en el repositorio; llamar "terminado" a lo que nunca corrió en el entorno real.
