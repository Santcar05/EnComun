export type Cuota = { numero: number; vence: string; pesos: bigint };

const MAX_CUOTAS = 60;

/** Suma `meses` a una fecha AAAA-MM-DD sin desbordar: el 31 de enero más un mes es el último día de febrero. */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const indice = m - 1 + meses;
  const anio = a + Math.floor(indice / 12);
  const mes = ((indice % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(anio, mes, Math.min(d, ultimo)))
    .toISOString()
    .slice(0, 10);
}

/** Divide una deuda en cuotas mensuales. Los pesos sobrantes van a las primeras cuotas, de modo que la suma es exacta. */
export function planDeCuotas(
  pesos: bigint,
  cuotas: number,
  primerVencimiento: string,
): Cuota[] {
  if (!Number.isInteger(cuotas) || cuotas < 1 || cuotas > MAX_CUOTAS)
    throw new Error(`Las cuotas deben ser entre 1 y ${MAX_CUOTAS}`);
  const comprobada = new Date(`${primerVencimiento}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(primerVencimiento) ||
    Number.isNaN(comprobada.getTime()) ||
    comprobada.toISOString().slice(0, 10) !== primerVencimiento
  ) {
    throw new Error('La fecha del primer vencimiento no es válida');
  }
  const n = BigInt(cuotas);
  if (pesos < n) throw new Error('Cada cuota debe valer al menos un peso');
  const base = pesos / n;
  const sobran = Number(pesos % n);
  return Array.from({ length: cuotas }, (_, i) => ({
    numero: i + 1,
    vence: sumarMeses(primerVencimiento, i),
    pesos: base + (i < sobran ? 1n : 0n),
  }));
}
