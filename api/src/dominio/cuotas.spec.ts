import { planDeCuotas } from './cuotas.js';

describe('planDeCuotas', () => {
  it('divide en cuotas iguales con vencimientos mensuales', () => {
    expect(planDeCuotas(900_000n, 3, '2027-01-15')).toEqual([
      { numero: 1, vence: '2027-01-15', pesos: 300_000n },
      { numero: 2, vence: '2027-02-15', pesos: 300_000n },
      { numero: 3, vence: '2027-03-15', pesos: 300_000n },
    ]);
  });

  it('los pesos que sobran van a las primeras cuotas y la suma es exacta', () => {
    const plan = planDeCuotas(100n, 3, '2027-01-01');
    expect(plan.map((c) => c.pesos)).toEqual([34n, 33n, 33n]);
    expect(plan.reduce((t, c) => t + c.pesos, 0n)).toBe(100n);
  });

  it('un fin de mes no se desborda al mes siguiente', () => {
    expect(planDeCuotas(300n, 3, '2027-01-31').map((c) => c.vence)).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);
    expect(planDeCuotas(200n, 2, '2028-01-31').map((c) => c.vence)).toEqual([
      '2028-01-31',
      '2028-02-29',
    ]);
  });

  it('cruza el cambio de año', () => {
    expect(planDeCuotas(300n, 3, '2026-11-30').map((c) => c.vence)).toEqual([
      '2026-11-30',
      '2026-12-30',
      '2027-01-30',
    ]);
  });

  it('una sola cuota es el total', () => {
    expect(planDeCuotas(5n, 1, '2027-05-05')).toEqual([
      { numero: 1, vence: '2027-05-05', pesos: 5n },
    ]);
  });

  it('rechaza cuotas más pequeñas que un peso, cantidades inválidas y fechas mal escritas', () => {
    expect(() => planDeCuotas(2n, 3, '2027-01-01')).toThrow(/peso/);
    expect(() => planDeCuotas(100n, 0, '2027-01-01')).toThrow(/cuotas/);
    expect(() => planDeCuotas(100n, 61, '2027-01-01')).toThrow(/cuotas/);
    expect(() => planDeCuotas(100n, 2, '2027-02-30')).toThrow(/fecha/);
  });
});
