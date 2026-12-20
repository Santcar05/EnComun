import { menorOIgual, restar, sumanUno, sumar } from './fracciones.js';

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

describe('aritmética de fracciones', () => {
  it('suma y resta con resultado reducido', () => {
    expect(sumar(f(1, 3), f(1, 6))).toEqual(f(1, 2));
    expect(restar(f(1, 2), f(1, 6))).toEqual(f(1, 3));
    expect(restar(f(1, 3), f(1, 3))).toEqual(f(0, 1));
  });

  it('compara exactamente', () => {
    expect(menorOIgual(f(1, 3), f(1, 3))).toBe(true);
    expect(menorOIgual(f(1, 6), f(1, 3))).toBe(true);
    expect(menorOIgual(f(1, 2), f(1, 3))).toBe(false);
    expect(menorOIgual(f(333_333, 1_000_000), f(1, 3))).toBe(true);
  });
});
