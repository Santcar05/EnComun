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
