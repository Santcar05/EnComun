# Reglas del negocio

Fuente legal: Código Civil colombiano, copia del Senado
(http://www.secretariasenado.gov.co/senado/basedoc/codigo_civil_pr072.html; art. 2322 en adelante),
consultada el 2026-12-20. Los artículos 1041, 1042 y 1374 se leyeron en la transcripción de Colombia Compra
(https://relatoria.colombiacompra.gov.co/normativa/codigo-civil-ley-84-de-1873/). Confirmar vigencia antes de
usar la app con un caso real.

## Lo que dice la ley
| Art. | Regla | Cómo la usa la app |
|---|---|---|
| 2322 | La comunidad sin contrato es un cuasicontrato | Contexto del modelo |
| 2325 | Quien contrae una deuda en pro de la comunidad puede pedir reembolso | Gastos adelantados |
| 2326 | Cada comunero debe lo que saca de la comunidad | Rentas cobradas por uno |
| 2327 | Obras y reparaciones se pagan en proporción a la cuota | Reparto de gastos |
| 2328 | Los frutos se dividen a prorrata de las cuotas | Reparto de rentas |
| 2329 | La cuota del insolvente grava a los otros | Fuera de alcance en la versión 1 |
| 1042 | Por representación se hereda por estirpes, en partes iguales | Hijos de un heredero fallecido |
| 1374 | Nadie está obligado a seguir en la indivisión; pactarla, máximo 5 años | Aviso en la liquidación |
| 2334 | Cualquier comunero puede pedir división o venta | Aviso en la liquidación |

## Decisiones propias (no son ley)
- La compensación por uso exclusivo es un **acuerdo** registrado. La app no afirma que se deba sin acuerdo.
- Mayorías de votación configurables por tipo de decisión. Por defecto, vender exige unanimidad.
- El dinero va en pesos enteros. Las participaciones son fracciones y deben sumar exactamente 1.
- Redondeo por restos mayores; en empate, por orden de ingreso al bien.
- Nada se borra: un error se corrige con un movimiento inverso.

## Votaciones y uso exclusivo (etapa 5)
La ley civil citada arriba no fija cómo votan los comuneros las decisiones de administración; esto es una decisión
de diseño de la aplicación, no una regla legal. Los acuerdos reales de una familia pueden ser distintos.

| Mayoría | A favor hace falta | Se rechaza cuando |
|---|---|---|
| Simple | más de 1/2 de las partes | lo que aún podría sumar a favor ya no supera 1/2 |
| Dos tercios | al menos 2/3 de las partes | lo que aún podría sumar ya no llega a 2/3 |
| Todos | todas las partes | alguien vota en contra o se abstiene |

- El voto pesa la **parte de cada heredero cuando se abrió la propuesta**; cambiar el reparto después no altera una
  votación en curso.
- Una abstención cuenta como no apoyo. Una votación decidida no se puede reabrir ni cambiar.
- Si vence el plazo sin decisión queda "vencida". Mayoría sugerida por tipo (editable): reparar, arrendar y otras,
  simple; ocupar el bien, dos tercios; vender, todos.
- Que una propuesta de **vender** se apruebe no vende nada ni obliga a nadie: los arts. 1374 y 2334 del Código Civil
  siguen permitiendo a cualquier comunero pedir la división o la venta. La app solo deja constancia del acuerdo.
- **Uso exclusivo:** la compensación es un **acuerdo** de los herederos, no un derecho que la ley fije. Se cobra mes a
  mes (el mismo día del mes en que empieza) como una renta que el ocupante "cobró" a nombre de todos: queda debiendo el
  canon menos su propia parte, y los demás reciben la suya. Los meses ya cobrados no se vuelven a cobrar.
- No hay prorrateo de meses parciales: el primer cobro es el día en que empieza el uso.

## Venta y compra de una parte (etapa 6)
- **Venta:** solo se registra con una propuesta de tipo *vender* **aprobada**, por quien administra, y una sola vez por bien.
  Anota en el libro una renta por el precio y, si hay, un gasto por los gastos de venta, ambos a nombre de quien recibe el
  dinero. A cada heredero le toca *su parte del precio neto, más lo que le deben, menos lo que debe*. La app **no vende ni
  escritura nada**: es el registro de cuentas entre herederos.
- **Simulación:** calcula lo mismo sin escribir nada. Las pruebas comprueban que lo simulado y lo que queda en el libro coinciden.
- **Compra de una parte:** el comprador, el vendedor o quien administra propone; **solo el vendedor acepta**. Al aceptar, en una
  sola transacción, cambian las partes (el vendedor resta, el comprador suma; si el vendedor queda en 0 sale del reparto) y
  se registra un pago del comprador al vendedor. Los movimientos y votaciones anteriores conservan las partes con que nacieron.
- No hay derecho de preferencia de los demás herederos ni avalúo del precio: es un acuerdo entre las dos personas.
- Las partes resultantes no admiten denominadores mayores de 1.000.000, para que sigan siendo legibles.
- **Informe en PDF:** estado de cuentas informativo. No reemplaza la asesoría de un abogado ni es prueba legal por sí solo.
