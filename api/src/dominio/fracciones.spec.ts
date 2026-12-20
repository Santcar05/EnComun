import { sumanUno } from './fracciones.js';

const f = (numerador: number, denominador: number) => ({
  numerador,
  denominador,
});

describe('sumanUno', () => {
  it('acepta 1/3, 1/3, 1/6 y 1/6', () => {
    expect(sumanUno([f(1, 3), f(1, 3), f(1, 6), f(1, 6)])).toBe(true);
  });

  it('acepta diez décimos, que con decimales no daría exactamente 1', () => {
    expect(sumanUno(Array.from({ length: 10 }, () => f(1, 10)))).toBe(true);
  });

  it('rechaza si falta o sobra', () => {
    expect(sumanUno([f(1, 3), f(1, 3)])).toBe(false);
    expect(sumanUno([f(2, 3), f(2, 3)])).toBe(false);
  });

  it('no se deja engañar por una diferencia mínima', () => {
    expect(sumanUno([f(1, 2), f(499_999, 1_000_000)])).toBe(false);
  });

  it('rechaza lista vacía, ceros, negativos, decimales y partes mayores que el todo', () => {
    expect(sumanUno([])).toBe(false);
    expect(sumanUno([f(1, 0)])).toBe(false);
    expect(sumanUno([f(-1, 2), f(3, 2)])).toBe(false);
    expect(sumanUno([f(0.5, 1), f(0.5, 1)])).toBe(false);
    expect(sumanUno([f(0, 1), f(1, 1)])).toBe(false);
  });
});
