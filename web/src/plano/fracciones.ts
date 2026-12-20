export type Fraccion = { numerador: number; denominador: number };

const mcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : mcd(b, a % b));

function reducir(n: bigint, d: bigint): Fraccion {
  const comun = mcd(n, d) || 1n;
  return { numerador: Number(n / comun), denominador: Number(d / comun) };
}

/** Lee "1/3", "1 / 6" o "1". Devuelve null si no es una parte válida (entre 0 y 1, sin incluir 0). */
export function leerFraccion(entrada: string): Fraccion | null {
  const m = /^\s*(\d+)\s*(?:\/\s*(\d+)\s*)?$/.exec(entrada);
  if (!m) return null;
  const numerador = Number(m[1]);
  const denominador = m[2] === undefined ? 1 : Number(m[2]);
  const valida =
    Number.isSafeInteger(numerador) && Number.isSafeInteger(denominador) && numerador > 0 && denominador > 0 && numerador <= denominador;
  return valida ? { numerador, denominador } : null;
}

/** Cuánto falta para completar 1 (negativo si se pasan). Exacto, sin decimales. */
export function restante(partes: Fraccion[]): Fraccion {
  let n = 0n;
  let d = 1n;
  for (const p of partes) {
    n = n * BigInt(p.denominador) + BigInt(p.numerador) * d;
    d *= BigInt(p.denominador);
  }
  return reducir(d - n, d);
}

export const texto = ({ numerador, denominador }: Fraccion): string =>
  numerador === 0 ? '0' : denominador === 1 ? String(numerador) : `${numerador}/${denominador}`;
