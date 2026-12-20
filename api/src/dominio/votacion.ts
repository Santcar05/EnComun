export type Mayoria = 'SIMPLE' | 'DOS_TERCIOS' | 'UNANIMIDAD';
export type VotoTipo = 'SI' | 'NO' | 'ABSTENCION';
export type Peso = { numerador: number; denominador: number };
/** El peso de cada persona es su participación cuando se abrió la votación; `voto` es null si aún no votó. */
export type Papeleta = { voto: VotoTipo | null; peso: Peso };
export type Conteo = { si: Peso; no: Peso; abstencion: Peso; pendiente: Peso };
export type Decision = 'ABIERTA' | 'APROBADA' | 'RECHAZADA';

type Frac = readonly [bigint, bigint];

const mcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : mcd(b, a % b));
const suma = (a: Frac, b: Frac): Frac => [
  a[0] * b[1] + b[0] * a[1],
  a[1] * b[1],
];
const resta = (a: Frac, b: Frac): Frac => [
  a[0] * b[1] - b[0] * a[1],
  a[1] * b[1],
];
/** Compara a con b multiplicando en cruz (los denominadores son positivos). */
const comparar = (a: Frac, b: Frac): number => {
  const d = a[0] * b[1] - b[0] * a[1];
  return d > 0n ? 1 : d < 0n ? -1 : 0;
};
const simple = ([n, d]: Frac): Peso => {
  const c = mcd(n < 0n ? -n : n, d) || 1n;
  return { numerador: Number(n / c), denominador: Number(d / c) };
};

/**
 * Cuánto del total hace falta a favor. `estricta` significa "más que", no "al menos".
 * Simple: más de la mitad. Dos tercios: al menos 2/3. Unanimidad: todo.
 */
const UMBRAL: Record<Mayoria, { fraccion: Frac; estricta: boolean }> = {
  SIMPLE: { fraccion: [1n, 2n], estricta: true },
  DOS_TERCIOS: { fraccion: [2n, 3n], estricta: false },
  UNANIMIDAD: { fraccion: [1n, 1n], estricta: false },
};

export function decidir(
  papeletas: Papeleta[],
  mayoria: Mayoria,
): { conteo: Conteo; decision: Decision } {
  const cero: Frac = [0n, 1n];
  const grupos = { SI: cero, NO: cero, ABSTENCION: cero, PENDIENTE: cero };
  for (const { voto, peso } of papeletas) {
    const clave = voto ?? 'PENDIENTE';
    grupos[clave] = suma(grupos[clave], [
      BigInt(peso.numerador),
      BigInt(peso.denominador),
    ]);
  }
  const total = suma(
    suma(grupos.SI, grupos.NO),
    suma(grupos.ABSTENCION, grupos.PENDIENTE),
  );
  if (total[0] <= 0n) throw new Error('La votación no tiene pesos');

  const { fraccion, estricta } = UMBRAL[mayoria];
  // Lo que hace falta a favor, medido sobre el total: total × umbral.
  const meta: Frac = [total[0] * fraccion[0], total[1] * fraccion[1]];
  const alcanza = (x: Frac) =>
    estricta ? comparar(x, meta) > 0 : comparar(x, meta) >= 0;

  // Lo máximo que aún podría sumar a favor: todo menos lo que ya está en contra o se abstuvo.
  const maximo = resta(total, suma(grupos.NO, grupos.ABSTENCION));
  const decision: Decision = alcanza(grupos.SI)
    ? 'APROBADA'
    : !alcanza(maximo)
      ? 'RECHAZADA'
      : 'ABIERTA';

  return {
    decision,
    conteo: {
      si: simple(grupos.SI),
      no: simple(grupos.NO),
      abstencion: simple(grupos.ABSTENCION),
      pendiente: simple(grupos.PENDIENTE),
    },
  };
}
