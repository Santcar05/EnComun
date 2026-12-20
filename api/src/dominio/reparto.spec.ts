import { repartir } from './reparto.js';

const parte = (
  id: string,
  numerador: number,
  denominador: number,
  orden: number,
) => ({ id, numerador, denominador, orden });
const suma = (m: Map<string, bigint>) =>
  [...m.values()].reduce((s, v) => s + v, 0n);

describe('repartir', () => {
  const casa = [
    parte('marta', 1, 3, 1),
    parte('julian', 1, 3, 2),
    parte('ana', 1, 6, 3),
    parte('diego', 1, 6, 4),
  ];

  it('reparte un millón entre 1/3, 1/3, 1/6 y 1/6 sin perder un peso', () => {
    const r = repartir(1_000_000n, casa);
    expect([...r.values()]).toEqual([333_333n, 333_333n, 166_667n, 166_667n]);
    expect(suma(r)).toBe(1_000_000n);
  });

  it('el peso que sobra va a quien tenía el mayor resto', () => {
    const r = repartir(10n, [parte('a', 1, 3, 1), parte('b', 2, 3, 2)]);
    // 10/3 = 3,33 (resto 1/3) y 20/3 = 6,67 (resto 2/3): el peso sobrante es para b.
    expect([...r.values()]).toEqual([3n, 7n]);
  });

  it('en un empate de restos gana quien entró primero al bien', () => {
    const r = repartir(100n, [
      parte('c', 1, 3, 3),
      parte('a', 1, 3, 1),
      parte('b', 1, 3, 2),
    ]);
    expect(r.get('a')).toBe(34n);
    expect(r.get('b')).toBe(33n);
    expect(r.get('c')).toBe(33n);
  });

  it('funciona con montos que no caben en un número normal de JavaScript', () => {
    const monto = 9_007_199_254_740_993n * 1000n;
    expect(suma(repartir(monto, casa))).toBe(monto);
  });

  it('con un solo dueño le da todo', () => {
    expect([...repartir(123n, [parte('solo', 1, 1, 1)]).values()]).toEqual([
      123n,
    ]);
  });

  it('suma siempre el total, para cualquier monto y reparto', () => {
    const repartos = [
      casa,
      [parte('a', 1, 7, 1), parte('b', 2, 7, 2), parte('c', 4, 7, 3)],
      Array.from({ length: 10 }, (_, i) => parte(`p${i}`, 1, 10, i + 1)),
    ];
    for (let pesos = 1n; pesos <= 2000n; pesos += 7n) {
      for (const partes of repartos)
        expect(suma(repartir(pesos, partes))).toBe(pesos);
    }
  });

  it('nadie recibe una diferencia de más de un peso respecto a su parte exacta', () => {
    for (const pesos of [1n, 2n, 3n, 999_999n, 1_000_001n]) {
      for (const [id, v] of repartir(pesos, casa)) {
        const p = casa.find((x) => x.id === id)!;
        const exacto = (pesos * BigInt(p.numerador)) / BigInt(p.denominador);
        expect(v === exacto || v === exacto + 1n).toBe(true);
      }
    }
  });

  it('rechaza un reparto que no suma 1 o un monto que no es positivo', () => {
    expect(() => repartir(100n, [parte('a', 1, 2, 1)])).toThrow(/suman 1/);
    expect(() => repartir(0n, casa)).toThrow(/positivo/);
    expect(() => repartir(-5n, casa)).toThrow(/positivo/);
  });
});
