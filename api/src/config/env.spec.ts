import { loadEnv } from './env.js';

describe('loadEnv', () => {
  const url = 'postgresql://u:p@localhost:5433/db';

  it('usa el puerto 3000 si no se indica otro', () => {
    expect(loadEnv({ DATABASE_URL: url })).toEqual({
      DATABASE_URL: url,
      PORT: 3000,
    });
  });

  it('convierte el puerto a número', () => {
    expect(loadEnv({ DATABASE_URL: url, PORT: '4000' }).PORT).toBe(4000);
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
    expect(() => loadEnv({ DATABASE_URL: url, PORT: '70000' })).toThrow(/PORT/);
  });
});
