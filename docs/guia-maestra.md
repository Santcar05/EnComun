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
La imagen de la API conserva las dependencias de desarrollo porque aplica migraciones al arrancar. En la etapa 7
se separa la migración del arranque y se adelgaza la imagen.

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
