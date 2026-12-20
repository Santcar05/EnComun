export type SaldoPersona = { id: string; pesos: bigint };
export type Transferencia = { de: string; a: string; pesos: bigint };

/**
 * Pagos que dejan a todos a paz. Empareja al que más debe con al que más le deben, y repite.
 * Cada pago salda al menos a una persona, así que hay a lo sumo (personas con saldo − 1) pagos.
 * No garantiza el mínimo absoluto (un problema mucho más costoso), pero sí un resultado corto y repetible.
 */
export function transferir(saldos: SaldoPersona[]): Transferencia[] {
  if (saldos.reduce((t, s) => t + s.pesos, 0n) !== 0n)
    throw new Error('Los saldos no suman cero');
  const debe = saldos.filter((s) => s.pesos < 0n).map((s) => ({ ...s }));
  const recibe = saldos.filter((s) => s.pesos > 0n).map((s) => ({ ...s }));
  // Mayor monto primero; el desempate por identificador hace el resultado independiente del orden de entrada.
  const orden = (a: SaldoPersona, b: SaldoPersona) => {
    const d =
      (a.pesos < 0n ? -a.pesos : a.pesos) - (b.pesos < 0n ? -b.pesos : b.pesos);
    return d !== 0n ? (d > 0n ? -1 : 1) : a.id < b.id ? -1 : 1;
  };
  const resultado: Transferencia[] = [];
  while (debe.length && recibe.length) {
    debe.sort(orden);
    recibe.sort(orden);
    const d = debe[0];
    const r = recibe[0];
    const pesos = -d.pesos < r.pesos ? -d.pesos : r.pesos;
    resultado.push({ de: d.id, a: r.id, pesos });
    d.pesos += pesos;
    r.pesos -= pesos;
    if (d.pesos === 0n) debe.shift();
    if (r.pesos === 0n) recibe.shift();
  }
  return resultado;
}
