import { describe, expect, it } from 'vitest';
import { repartoVista } from './repartoVista.ts';

const parte = (id: string, numerador: number, denominador: number, orden: number) => ({ id, numerador, denominador, orden });

describe('repartoVista', () => {
  const casa = [parte('marta', 1, 3, 1), parte('julian', 1, 3, 2), parte('ana', 1, 6, 3), parte('diego', 1, 6, 4)];

  it('coincide con el reparto del servidor: 333.333, 333.333, 166.667 y 166.667', () => {
    expect([...repartoVista(1_000_000, casa).values()]).toEqual([333_333, 333_333, 166_667, 166_667]);
  });

  it('suma siempre el total', () => {
    for (let pesos = 1; pesos < 3000; pesos += 13) {
      const total = [...repartoVista(pesos, casa).values()].reduce((s, v) => s + v, 0);
      expect(total).toBe(pesos);
    }
  });

  it('el empate de restos lo gana quien entró primero', () => {
    const r = repartoVista(100, [parte('c', 1, 3, 3), parte('a', 1, 3, 1), parte('b', 1, 3, 2)]);
    expect([r.get('a'), r.get('b'), r.get('c')]).toEqual([34, 33, 33]);
  });

  it('devuelve vacío si las partes no suman 1', () => {
    expect(repartoVista(100, [parte('a', 1, 2, 1)]).size).toBe(0);
  });
});
