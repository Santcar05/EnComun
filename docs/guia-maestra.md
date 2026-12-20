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

### Limitación conocida
La imagen de la API conserva las dependencias de desarrollo porque aplica migraciones al arrancar. En la etapa 7
se separa la migración del arranque y se adelgaza la imagen.
