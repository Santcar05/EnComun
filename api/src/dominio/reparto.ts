import { sumanUno } from './fracciones.js';

export type ParteReparto = {
  id: string;
  numerador: number;
  denominador: number;
  orden: number;
};

/**
 * Reparte `pesos` en proporción a las partes. Todos reciben la parte entera de lo que les toca y los pesos
 * sobrantes van, de uno en uno, a quienes tenían el mayor resto; el empate lo gana quien entró primero.
 * Así la suma da exactamente el monto y nadie se aparta más de un peso de su parte exacta.
 */
export function repartir(
  pesos: bigint,
  partes: ParteReparto[],
): Map<string, bigint> {
  if (pesos <= 0n) throw new Error('El monto debe ser positivo');
  if (!sumanUno(partes)) throw new Error('Las partes no suman 1');

  const filas = partes.map((p) => {
    const bruto = pesos * BigInt(p.numerador);
    const d = BigInt(p.denominador);
    return { id: p.id, orden: p.orden, d, valor: bruto / d, resto: bruto % d };
  });
  let sobran = pesos - filas.reduce((s, f) => s + f.valor, 0n);

  // Restos de distinto denominador se comparan multiplicando en cruz: r1/d1 > r2/d2  <=>  r1*d2 > r2*d1.
  const porResto = [...filas].sort((a, b) => {
    const cruz = b.resto * a.d - a.resto * b.d;
    return cruz > 0n ? 1 : cruz < 0n ? -1 : a.orden - b.orden;
  });
  for (const f of porResto) {
    if (sobran === 0n) break;
    f.valor += 1n;
    sobran -= 1n;
  }
  return new Map(filas.map((f) => [f.id, f.valor]));
}
