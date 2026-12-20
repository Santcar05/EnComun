import { transferir } from './transferencias.js';

const s = (id: string, pesos: bigint) => ({ id, pesos });

/** Aplica las transferencias a los saldos y devuelve cómo quedan. */
function aplicar(
  saldos: Array<{ id: string; pesos: bigint }>,
  ts: ReturnType<typeof transferir>,
) {
  const m = new Map(saldos.map((x) => [x.id, x.pesos]));
  for (const t of ts) {
    m.set(t.de, (m.get(t.de) ?? 0n) + t.pesos); // quien paga sube hacia cero
    m.set(t.a, (m.get(t.a) ?? 0n) - t.pesos); // quien recibe baja hacia cero
  }
  return m;
}

describe('transferir', () => {
  it('con los saldos de la casa de ejemplo propone tres pagos', () => {
    const saldos = [
      s('marta', -2_300_000n),
      s('julian', 1_900_000n),
      s('ana', 650_000n),
      s('diego', -250_000n),
    ];
    expect(transferir(saldos)).toEqual([
      { de: 'marta', a: 'julian', pesos: 1_900_000n },
      { de: 'marta', a: 'ana', pesos: 400_000n },
      { de: 'diego', a: 'ana', pesos: 250_000n },
    ]);
  });

  it('deja a todos en cero', () => {
    const saldos = [
      s('a', -70n),
      s('b', 30n),
      s('c', 25n),
      s('d', 15n),
      s('e', 0n),
    ];
    expect(
      [...aplicar(saldos, transferir(saldos)).values()].every((v) => v === 0n),
    ).toBe(true);
  });

  it('usa a lo sumo una transferencia menos que las personas con saldo', () => {
    const saldos = [s('a', -10n), s('b', -20n), s('c', 5n), s('d', 25n)];
    expect(transferir(saldos).length).toBeLessThanOrEqual(3);
  });

  it('no propone nada si todos están a paz o no hay nadie', () => {
    expect(transferir([s('a', 0n), s('b', 0n)])).toEqual([]);
    expect(transferir([])).toEqual([]);
  });

  it('es determinista: ante empates ordena por identificador', () => {
    const saldos = [s('z', -50n), s('b', -50n), s('m', 100n)];
    expect(transferir(saldos)).toEqual(transferir([...saldos].reverse()));
  });

  it('rechaza saldos que no suman cero, porque el libro nunca debería producirlos', () => {
    expect(() => transferir([s('a', -10n), s('b', 9n)])).toThrow(/suman cero/);
  });

  it('con saldos aleatorios que suman cero siempre queda a paz', () => {
    let semilla = 12345;
    const azar = () =>
      (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let ronda = 0; ronda < 200; ronda++) {
      const n = 2 + Math.floor(azar() * 8);
      const saldos = Array.from({ length: n - 1 }, (_, i) =>
        s(`p${i}`, BigInt(Math.floor((azar() - 0.5) * 2_000_000))),
      );
      saldos.push(s('cierre', -saldos.reduce((t, x) => t + x.pesos, 0n)));
      const ts = transferir(saldos);
      expect([...aplicar(saldos, ts).values()].every((v) => v === 0n)).toBe(
        true,
      );
      expect(ts.length).toBeLessThanOrEqual(
        Math.max(0, saldos.filter((x) => x.pesos !== 0n).length - 1),
      );
    }
  });
});
