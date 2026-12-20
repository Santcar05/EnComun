import { restante } from '../plano/fracciones.ts';

export type ParteVista = { id: string; numerador: number; denominador: number; orden: number };

/**
 * Vista previa de cómo se repartirá un monto. Repite a propósito el algoritmo de la API
 * (api/src/dominio/reparto.ts): aquí solo sirve para mostrar; el servidor es quien decide y registra.
 */
export function repartoVista(pesos: number, partes: ParteVista[]): Map<string, number> {
  if (restante(partes).numerador !== 0) return new Map();
  const total = BigInt(pesos);
  const filas = partes.map((p) => {
    const bruto = total * BigInt(p.numerador);
    const d = BigInt(p.denominador);
    return { id: p.id, orden: p.orden, d, valor: bruto / d, resto: bruto % d };
  });
  let sobran = total - filas.reduce((s, f) => s + f.valor, 0n);
  const porResto = [...filas].sort((a, b) => {
    const cruz = b.resto * a.d - a.resto * b.d;
    return cruz > 0n ? 1 : cruz < 0n ? -1 : a.orden - b.orden;
  });
  for (const f of porResto) {
    if (sobran === 0n) break;
    f.valor += 1n;
    sobran -= 1n;
  }
  return new Map(filas.map((f) => [f.id, Number(f.valor)]));
}
