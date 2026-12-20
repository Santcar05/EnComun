import { describe, expect, it } from 'vitest';
import { formatear, leerPesos } from './dinero.ts';

describe('formatear', () => {
  it('separa los miles con punto y pone el signo de pesos', () => {
    expect(formatear(2_400_000)).toBe('$2.400.000');
    expect(formatear(0)).toBe('$0');
    expect(formatear(950)).toBe('$950');
  });

  it('ignora el signo: el sentido lo dice el texto que lo acompaña', () => {
    expect(formatear(-500_000)).toBe('$500.000');
  });
});

describe('leerPesos', () => {
  it('lee números con o sin separadores de miles', () => {
    expect(leerPesos('2400000')).toBe(2_400_000);
    expect(leerPesos('2.400.000')).toBe(2_400_000);
    expect(leerPesos(' $ 1.800.000 ')).toBe(1_800_000);
    expect(leerPesos('950')).toBe(950);
  });

  it('rechaza decimales, texto, ceros, negativos y montos exagerados', () => {
    for (const malo of ['', 'mucho', '0', '-5', '12,5', '12.5', '1.5.0', '1.2345', '1e6', '1000000000001']) {
      expect(leerPesos(malo), malo).toBeNull();
    }
  });
});
