import { decidir, type Papeleta, type VotoTipo } from './votacion.js';

const f = (numerador: number, denominador: number) => ({
  numerador,
  denominador,
});
const p = (
  voto: VotoTipo | null,
  numerador: number,
  denominador: number,
): Papeleta => ({ voto, peso: f(numerador, denominador) });

/** La casa de ejemplo: Marta 1/3, Julián 1/3, Ana 1/6 y Diego 1/6. */
const casa = (
  marta: VotoTipo | null,
  julian: VotoTipo | null,
  ana: VotoTipo | null,
  diego: VotoTipo | null,
) => [p(marta, 1, 3), p(julian, 1, 3), p(ana, 1, 6), p(diego, 1, 6)];

describe('decidir con mayoría simple (más de la mitad)', () => {
  it('aprueba cuando los votos a favor pesan más de 1/2', () => {
    expect(decidir(casa('SI', 'SI', null, null), 'SIMPLE').decision).toBe(
      'APROBADA',
    ); // 2/3
  });

  it('no aprueba con exactamente la mitad: hay que superarla', () => {
    expect(decidir(casa('SI', 'SI', 'NO', null), 'SIMPLE').decision).toBe(
      'APROBADA',
    ); // 2/3 todavía supera 1/2
    const diez = Array.from({ length: 10 }, (_, i) =>
      p(i < 5 ? 'SI' : null, 1, 10),
    );
    expect(decidir(diez, 'SIMPLE').decision).toBe('ABIERTA'); // 5/10 no es más de la mitad
    const seis = Array.from({ length: 10 }, (_, i) =>
      p(i < 6 ? 'SI' : null, 1, 10),
    );
    expect(decidir(seis, 'SIMPLE').decision).toBe('APROBADA');
  });

  it('rechaza en cuanto ya no hay forma de superar la mitad', () => {
    expect(decidir(casa('SI', 'NO', 'NO', null), 'SIMPLE').decision).toBe(
      'RECHAZADA',
    ); // los que faltan no alcanzan
  });

  it('sigue abierta mientras todavía pueda ir para cualquier lado', () => {
    expect(decidir(casa('SI', null, null, null), 'SIMPLE').decision).toBe(
      'ABIERTA',
    );
    expect(decidir(casa(null, null, null, null), 'SIMPLE').decision).toBe(
      'ABIERTA',
    );
  });
});

describe('decidir con dos tercios', () => {
  it('aprueba con exactamente 2/3', () => {
    expect(decidir(casa('SI', 'SI', null, null), 'DOS_TERCIOS').decision).toBe(
      'APROBADA',
    );
  });

  it('con 1/2 a favor y el resto pendiente sigue abierta; con votos en contra de peso se rechaza', () => {
    expect(decidir(casa('SI', null, 'SI', null), 'DOS_TERCIOS').decision).toBe(
      'ABIERTA',
    ); // 1/2 a favor, 1/2 pendiente
    expect(decidir(casa('SI', 'NO', 'NO', null), 'DOS_TERCIOS').decision).toBe(
      'RECHAZADA',
    ); // máximo posible: 1/3 + 1/6 = 1/2 < 2/3
  });
});

describe('decidir por unanimidad', () => {
  it('exige que todos voten a favor', () => {
    expect(decidir(casa('SI', 'SI', 'SI', null), 'UNANIMIDAD').decision).toBe(
      'ABIERTA',
    );
    expect(decidir(casa('SI', 'SI', 'SI', 'SI'), 'UNANIMIDAD').decision).toBe(
      'APROBADA',
    );
  });

  it('un solo voto en contra la rechaza, aunque pese poco', () => {
    expect(decidir(casa('SI', 'SI', 'SI', 'NO'), 'UNANIMIDAD').decision).toBe(
      'RECHAZADA',
    );
  });

  it('una abstención cuenta como no apoyo y también la rechaza', () => {
    expect(
      decidir(casa('SI', 'SI', 'SI', 'ABSTENCION'), 'UNANIMIDAD').decision,
    ).toBe('RECHAZADA');
  });
});

describe('el conteo', () => {
  it('suma exacta por tipo de voto y deja lo pendiente aparte', () => {
    const { conteo } = decidir(casa('SI', 'NO', 'ABSTENCION', null), 'SIMPLE');
    expect(conteo).toEqual({
      si: f(1, 3),
      no: f(1, 3),
      abstencion: f(1, 6),
      pendiente: f(1, 6),
    });
  });

  it('la suma de los cuatro grupos es siempre el total', () => {
    const { conteo } = decidir(casa('SI', 'NO', 'SI', 'ABSTENCION'), 'SIMPLE');
    const partes = [conteo.si, conteo.no, conteo.abstencion, conteo.pendiente];
    const n = partes.reduce((s, x) => s * x.denominador, 1);
    const suma = partes.reduce(
      (s, x) => s + (x.numerador * n) / x.denominador,
      0,
    );
    expect(suma).toBe(n);
  });

  it('rechaza una votación sin pesos', () => {
    expect(() => decidir([], 'SIMPLE')).toThrow(/pesos/);
  });
});
