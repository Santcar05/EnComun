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

/** Fracción reducida, con denominador positivo. Una fracción con numerador 0 es siempre 0/1. */
function reducida(n: bigint, d: bigint): Fraccion {
  if (n === 0n) return { numerador: 0, denominador: 1 };
  const c = mcd(n < 0n ? -n : n, d);
  return { numerador: Number(n / c), denominador: Number(d / c) };
}

export function sumar(a: Fraccion, b: Fraccion): Fraccion {
  const [an, ad, bn, bd] = [BigInt(a.numerador), BigInt(a.denominador), BigInt(b.numerador), BigInt(b.denominador)];
  return reducida(an * bd + bn * ad, ad * bd);
}

export function restar(a: Fraccion, b: Fraccion): Fraccion {
  return sumar(a, { numerador: -b.numerador, denominador: b.denominador });
}

export function menorOIgual(a: Fraccion, b: Fraccion): boolean {
  return BigInt(a.numerador) * BigInt(b.denominador) <= BigInt(b.numerador) * BigInt(a.denominador);
}
