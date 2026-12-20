import { describe, expect, it } from 'vitest';
import { distribuir } from './distribuir.ts';

const pesos = (...p: number[]) => p.map((peso, i) => ({ id: `p${i}`, peso }));

describe('distribuir', () => {
  it('un solo heredero ocupa toda la casa', () => {
    expect(distribuir(pesos(1))).toEqual([{ id: 'p0', x: 0, y: 0, ancho: 1, alto: 1 }]);
  });

  it('cada cuarto ocupa un área proporcional a su parte', () => {
    const partes = pesos(1 / 3, 1 / 3, 1 / 6, 1 / 6);
    for (const c of distribuir(partes)) {
      const peso = partes.find((p) => p.id === c.id)!.peso;
      expect(c.ancho * c.alto).toBeCloseTo(peso, 9);
    }
  });

  it('los cuartos llenan la casa sin montarse', () => {
    for (let n = 1; n <= 15; n++) {
      const partes = pesos(...Array.from({ length: n }, (_, i) => i + 1));
      const total = partes.reduce((s, p) => s + p.peso, 0);
      const cuartos = distribuir(partes.map((p) => ({ ...p, peso: p.peso / total })));
      expect(cuartos).toHaveLength(n);
      expect(cuartos.reduce((s, c) => s + c.ancho * c.alto, 0)).toBeCloseTo(1, 9);
      for (const c of cuartos) {
        expect(c.x).toBeGreaterThanOrEqual(-1e-9);
        expect(c.y).toBeGreaterThanOrEqual(-1e-9);
        expect(c.x + c.ancho).toBeLessThanOrEqual(1 + 1e-9);
        expect(c.y + c.alto).toBeLessThanOrEqual(1 + 1e-9);
      }
      for (const [i, a] of cuartos.entries()) {
        for (const b of cuartos.slice(i + 1)) {
          const sobreX = Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x);
          const sobreY = Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y);
          expect(sobreX <= 1e-9 || sobreY <= 1e-9, `${n} cuartos: ${a.id} y ${b.id} se montan`).toBe(true);
        }
      }
    }
  });

  it('evita cuartos como ranuras: ninguno es más de 4 veces más largo que ancho con 6 partes iguales', () => {
    for (const c of distribuir(pesos(...Array(6).fill(1 / 6)))) {
      expect(Math.max(c.ancho / c.alto, c.alto / c.ancho)).toBeLessThanOrEqual(4);
    }
  });

  it('es estable: mismos datos, misma distribución', () => {
    const partes = pesos(0.4, 0.3, 0.2, 0.1);
    expect(distribuir(partes)).toEqual(distribuir(partes));
  });

  it('no hay nada que dibujar sin partes', () => {
    expect(distribuir([])).toEqual([]);
  });
});
