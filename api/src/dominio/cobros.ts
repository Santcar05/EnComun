import { sumarMeses } from './cuotas.js';

const MAX_COBROS = 600;

/**
 * Fechas en que corresponde cobrar el uso exclusivo: el día que empieza y ese mismo día de cada mes,
 * hasta hoy (o hasta el fin del uso, lo que llegue primero). Cada fecha se calcula desde la de inicio,
 * así un 31 no "se corre" a 28 para siempre después de febrero.
 */
export function fechasDeCobro(
  desde: string,
  hasta: string | null,
  hoy: string,
): string[] {
  const fechas: string[] = [];
  for (let k = 0; k < MAX_COBROS; k++) {
    const fecha = sumarMeses(desde, k);
    if (fecha > hoy || (hasta !== null && fecha > hasta)) break;
    fechas.push(fecha);
  }
  return fechas;
}
