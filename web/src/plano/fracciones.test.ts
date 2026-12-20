import { describe, expect, it } from 'vitest';
import { leerFraccion, restante, texto } from './fracciones.ts';

const f = (numerador: number, denominador: number) => ({ numerador, denominador });

describe('leerFraccion', () => {
  it('lee fracciones escritas como 1/3, con espacios', () => {
    expect(leerFraccion('1/3')).toEqual(f(1, 3));
    expect(leerFraccion(' 1 / 6 ')).toEqual(f(1, 6));
  });

  it('lee un entero como todo', () => {
    expect(leerFraccion('1')).toEqual(f(1, 1));
  });

  it('rechaza lo que no es una parte válida', () => {
    for (const malo of ['', 'a/b', '1/0', '0/3', '-1/3', '1.5/3', '4/3', '1/3/4', '1/']) {
      expect(leerFraccion(malo), malo).toBeNull();
    }
  });
});

describe('restante', () => {
  it('dice cuánto falta para completar 1', () => {
    expect(restante([f(1, 3), f(1, 3)])).toEqual(f(1, 3));
    expect(restante([f(1, 3), f(1, 3), f(1, 6)])).toEqual(f(1, 6));
  });

  it('devuelve 0 cuando está completo y negativo cuando se pasa', () => {
    expect(restante([f(1, 2), f(1, 2)])).toEqual(f(0, 1));
    expect(restante([f(2, 3), f(2, 3)])).toEqual(f(-1, 3));
  });

  it('con nada repartido falta todo', () => {
    expect(restante([])).toEqual(f(1, 1));
  });
});

describe('texto', () => {
  it('escribe la fracción', () => {
    expect(texto(f(1, 6))).toBe('1/6');
    expect(texto(f(1, 1))).toBe('1');
    expect(texto(f(0, 1))).toBe('0');
    expect(texto(f(-1, 3))).toBe('-1/3');
  });
});
