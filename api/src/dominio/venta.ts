import { repartir } from './reparto.js';

export type HerederoVenta = {
  id: string;
  numerador: number;
  denominador: number;
  orden: number;
  saldo: bigint;
};
export type Liquidacion = {
  id: string;
  /** Su parte del precio, ya descontados los gastos de venta. */
  parte: bigint;
  saldo: bigint;
  /** Lo que recibe (positivo) o lo que aún debe poner (negativo) al cerrar la venta: parte + saldo. */
  neto: bigint;
  debeAlCerrar: boolean;
};

/**
 * Qué le toca a cada heredero al vender: su parte del precio neto más lo que la comunidad le debe, menos lo que él debe.
 * Como los saldos del libro suman cero, la suma de los netos es exactamente el precio menos los gastos.
 */
export function liquidarVenta(
  precio: bigint,
  gastos: bigint,
  herederos: HerederoVenta[],
): Liquidacion[] {
  if (precio <= 0n) throw new Error('El precio debe ser positivo');
  if (gastos < 0n || gastos > precio)
    throw new Error(
      'Los gastos de venta no pueden ser negativos ni superar el precio',
    );
  if (herederos.reduce((t, h) => t + h.saldo, 0n) !== 0n)
    throw new Error('Los saldos no suman cero');

  const neto = precio - gastos;
  const partes =
    neto === 0n
      ? new Map(herederos.map((h) => [h.id, 0n]))
      : repartir(neto, herederos);
  return herederos.map((h) => {
    const parte = partes.get(h.id)!;
    return {
      id: h.id,
      parte,
      saldo: h.saldo,
      neto: parte + h.saldo,
      debeAlCerrar: parte + h.saldo < 0n,
    };
  });
}
