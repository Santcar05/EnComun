import { liquidarVenta } from './venta.js';

const heredero = (
  id: string,
  numerador: number,
  denominador: number,
  orden: number,
  saldo: bigint,
) => ({ id, numerador, denominador, orden, saldo });
const suma = (xs: Array<{ neto: bigint }>) =>
  xs.reduce((s, x) => s + x.neto, 0n);

/** La casa de ejemplo con sus saldos: Marta −2.300.000, Julián +1.900.000, Ana +650.000, Diego −250.000. */
const casa = [
  heredero('marta', 1, 3, 1, -2_300_000n),
  heredero('julian', 1, 3, 2, 1_900_000n),
  heredero('ana', 1, 6, 3, 650_000n),
  heredero('diego', 1, 6, 4, -250_000n),
];

describe('liquidarVenta', () => {
  it('cada heredero recibe su parte del precio más lo que le deben, menos lo que debe', () => {
    const r = liquidarVenta(600_000_000n, 0n, casa);
    const por = Object.fromEntries(r.map((x) => [x.id, x]));
    expect(por.marta).toMatchObject({
      parte: 200_000_000n,
      neto: 197_700_000n,
    });
    expect(por.julian).toMatchObject({
      parte: 200_000_000n,
      neto: 201_900_000n,
    });
    expect(por.ana).toMatchObject({ parte: 100_000_000n, neto: 100_650_000n });
    expect(por.diego).toMatchObject({ parte: 100_000_000n, neto: 99_750_000n });
  });

  it('lo que se reparte es exactamente el precio menos los gastos: no se pierde ni se inventa un peso', () => {
    expect(suma(liquidarVenta(600_000_000n, 18_000_000n, casa))).toBe(
      582_000_000n,
    );
    expect(suma(liquidarVenta(1_000_001n, 7n, casa))).toBe(999_994n);
  });

  it('los gastos de venta se reparten por partes, como el precio', () => {
    const sinGastos = liquidarVenta(600_000_000n, 0n, casa);
    const conGastos = liquidarVenta(600_000_000n, 30_000_000n, casa);
    const diferencia = (id: string) =>
      sinGastos.find((x) => x.id === id)!.neto -
      conGastos.find((x) => x.id === id)!.neto;
    expect(diferencia('marta')).toBe(10_000_000n);
    expect(diferencia('ana')).toBe(5_000_000n);
  });

  it('avisa cuando alguien debe más de lo que le toca (su neto queda negativo)', () => {
    const r = liquidarVenta(3_000_000n, 0n, casa);
    expect(r.find((x) => x.id === 'marta')!.neto).toBe(1_000_000n - 2_300_000n);
    expect(r.find((x) => x.id === 'marta')!.debeAlCerrar).toBe(true);
    expect(r.find((x) => x.id === 'julian')!.debeAlCerrar).toBe(false);
  });

  it('rechaza saldos que no suman cero, gastos mayores al precio y precios que no son positivos', () => {
    expect(() => liquidarVenta(100n, 0n, [heredero('a', 1, 1, 1, 5n)])).toThrow(
      /suman cero/,
    );
    expect(() => liquidarVenta(100n, 101n, casa)).toThrow(/gastos/);
    expect(() => liquidarVenta(0n, 0n, casa)).toThrow(/precio/);
    expect(() => liquidarVenta(100n, -1n, casa)).toThrow(/gastos/);
  });
});
