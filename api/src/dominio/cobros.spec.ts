import { fechasDeCobro } from './cobros.js';

describe('fechasDeCobro', () => {
  it('cobra el día que empieza y el mismo día de cada mes, hasta hoy', () => {
    expect(fechasDeCobro('2026-10-15', null, '2026-12-20')).toEqual([
      '2026-10-15',
      '2026-11-15',
      '2026-12-15',
    ]);
  });

  it('no cobra nada antes de que empiece', () => {
    expect(fechasDeCobro('2027-01-10', null, '2026-12-20')).toEqual([]);
  });

  it('cobra el mismo día de hoy si coincide con el aniversario', () => {
    expect(fechasDeCobro('2026-11-20', null, '2026-12-20')).toEqual([
      '2026-11-20',
      '2026-12-20',
    ]);
  });

  it('se detiene en la fecha de fin, aunque ya haya pasado', () => {
    expect(fechasDeCobro('2026-01-05', '2026-03-10', '2026-12-20')).toEqual([
      '2026-01-05',
      '2026-02-05',
      '2026-03-05',
    ]);
  });

  it('un 31 no se desborda: cae el último día de cada mes corto y vuelve al 31', () => {
    expect(fechasDeCobro('2026-01-31', null, '2026-04-30')).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });

  it('un fin anterior al inicio no deja cobros', () => {
    expect(fechasDeCobro('2026-05-01', '2026-04-01', '2026-12-20')).toEqual([]);
  });

  it('pone un tope para que un dato absurdo no cuelgue el servidor', () => {
    expect(
      fechasDeCobro('1900-01-01', null, '2026-12-20').length,
    ).toBeLessThanOrEqual(600);
  });
});
