import { loadEnv } from './env.js';

describe('loadEnv', () => {
  const url = 'postgresql://u:p@localhost:5433/db';

  const JWT_SECRET = 'x'.repeat(32);
  const base = { DATABASE_URL: url, JWT_SECRET };

  it('completa los valores por defecto', () => {
    expect(loadEnv(base)).toEqual({
      ...base,
      PORT: 3000,
      COOKIE_SEGURA: false,
      LIMITE_ACCESO: 10,
    });
  });

  it('rechaza un secreto de token corto', () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: 'corto' })).toThrow(/JWT_SECRET/);
  });

  it('convierte el puerto a número', () => {
    expect(loadEnv({ ...base, PORT: '4000' }).PORT).toBe(4000);
  });

  it('falla nombrando la variable que falta', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  it('rechaza una URL que no es de PostgreSQL', () => {
    expect(() => loadEnv({ DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rechaza un puerto fuera de rango', () => {
    expect(() => loadEnv({ ...base, PORT: '70000' })).toThrow(/PORT/);
  });
});
