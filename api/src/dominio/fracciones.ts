export type Fraccion = { numerador: number; denominador: number };

const mcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : mcd(b, a % b));

const esParte = ({ numerador, denominador }: Fraccion): boolean =>
  Number.isSafeInteger(numerador) &&
  Number.isSafeInteger(denominador) &&
  numerador > 0 &&
  denominador > 0 &&
  numerador <= denominador;

/** Suma exacta con enteros grandes: nada de decimales, que no pueden representar 1/3. */
export function sumanUno(partes: Fraccion[]): boolean {
  if (partes.length === 0 || !partes.every(esParte)) return false;
  let n = 0n;
  let d = 1n;
  for (const p of partes) {
    n = n * BigInt(p.denominador) + BigInt(p.numerador) * d;
    d *= BigInt(p.denominador);
    const comun = mcd(n, d);
    n /= comun;
    d /= comun;
  }
  return n === d;
}
