# Diseño técnico

## Enfoques considerados
1. **Libro con asientos (elegido).** Cada movimiento genera un asiento por participante; los asientos suman cero.
   El saldo es la suma. Auditable y sin recalcular el pasado cuando cambian las participaciones.
2. Calcular saldos al vuelo desde los gastos. Menos tablas, pero un cambio de participación reescribe la historia.
3. Guardar solo el saldo actual. Rápido, pero no explica de dónde sale el número.

## Modelo de datos
| Entidad | Campos principales |
|---|---|
| Usuario | id, correo, nombre, hashClave |
| Bien | id, nombre, ciudad |
| Participante | id, bienId, usuarioId?, nombre, rol (HEREDERO, ADMINISTRADOR, ASESOR), ordenIngreso |
| Participacion | participanteId, numerador, denominador, vigenteDesde, vigenteHasta? |
| Movimiento | id, bienId, tipo (GASTO, RENTA, PAGO, REVERSO), pesos, hechoPorId, fecha, concepto, reversaDeId?, claveIdempotencia |
| Asiento | movimientoId, participanteId, pesos (con signo) |
| Soporte | movimientoId, archivo, tipo, tamaño |
| Disputa | movimientoId, participanteId, motivo, estado |
| Propuesta, Voto | tipo, mayoría requerida, cierre; peso = participación al abrir |
| AcuerdoPago, Cuota | deudor, acreedor, valor, vencimiento, estado |

Un heredero sin cuenta puede existir como participante (usuarioId vacío).

## Signo del saldo
Positivo: le deben. Negativo: debe.
- **Gasto** pagado por X: X suma el total; cada participante resta su parte.
- **Renta** cobrada por X: X resta el total; cada participante suma su parte.
- **Pago** de X a Y: X suma, Y resta.

## Algoritmos
- **Reparto:** parte entera de `pesos × n / d` para cada uno; los pesos sobrantes van a los mayores restos.
- **Transferencias:** se empareja el mayor deudor con el mayor acreedor hasta saldar. Máximo n−1 transferencias.
  No garantiza el mínimo absoluto, que es un problema mucho más costoso.

## Casos que las pruebas deben cubrir
1. Monto que no divide exacto entre fracciones distintas (suma igual al total).
2. Participaciones que no suman 1: se rechazan.
3. La misma solicitud repetida: un solo movimiento.
4. Reversar dos veces el mismo movimiento: se rechaza.
5. Cambio de participación: los movimientos viejos no cambian.
6. Usuario de otra familia: 404, sin revelar que el bien existe.

## Pantallas
1. **La casa:** barra de participaciones, saldos y cómo quedar a paz.
2. **Registrar:** gasto o renta, con vista previa del reparto antes de guardar.
3. **Libro:** movimientos, soportes, disputas.
4. **Decisiones:** propuestas y votos.
5. **Venta:** simulación y liquidación.

## Criterio de diseño
Ver `bocetos/`. Se califica con los ocho puntos de la skill 10k-websites, adaptados a una app: meta, ninguno bajo 8.

## Calificación visual final
Se usaron los ocho criterios de la skill `10k-websites`, adaptados a una aplicación (tipografía y movimiento se juzgan sobre las
pantallas; la imagen, sobre el plano y las barras como visualización de datos). Es un juicio de diseño, no una certificación.

| Criterio | Nota | Por qué |
|---|---:|---|
| Punto de vista | 8 | El plano proporcional que se llena según los saldos no se confunde con una plantilla |
| Tipografía | 8 | Títulos anchos, cifras en monoespaciada, jerarquía clara |
| Color | 8 | Azul de plano, ocre solo para deuda y amarillo escaso |
| Jerarquía | 7 | La página de la casa ya tiene doce secciones: demasiado larga |
| Imagen | 8 | El plano y la barra de votos son visualizaciones de datos propias |
| Movimiento | 7 | Entrada escalonada, llenado de cuartos y de la barra; poco más |
| Móvil | 8 | Sin desborde horizontal; todo se lee y se alcanza |
| Acabado | 8 | Estados de carga, error y vacío en cada panel |
| **Total** | **62/80** | La meta (ninguno bajo 8) no se alcanzó en jerarquía ni en movimiento |

La mejora más rentable sería dividir la página de la casa en pestañas (Cuentas, Decisiones, Venta) para bajar la longitud.
