import { execSync } from 'node:child_process';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import type { App } from 'supertest/types.js';

describe('Acceso, bienes y participaciones', () => {
  let db: StartedPostgreSqlContainer;
  let app: INestApplication<App>;

  beforeAll(async () => {
    db = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env.DATABASE_URL = db.getConnectionUri();
    process.env.JWT_SECRET = 'secreto-de-pruebas-con-mas-de-32-caracteres';
    process.env.LIMITE_ACCESO = '1000';
    execSync('npx prisma migrate deploy', { env: process.env, stdio: 'pipe' });

    const { AppModule } = await import('../src/app.module.js');
    const { setupApp } = await import('../src/app.setup.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = setupApp(moduleRef.createNestApplication());
    await app.init();
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    await db?.stop();
  });

  let n = 0;
  /** Persona nueva con su propia sesión (cookie). */
  async function persona(nombre: string) {
    const agente = request.agent(app.getHttpServer());
    const correo = `p${++n}@ejemplo.com`;
    await agente
      .post('/api/auth/registro')
      .send({ correo, nombre, clave: 'clave-larga-123' })
      .expect(201);
    return Object.assign(agente, { correo });
  }

  async function casaDe(dueno: Awaited<ReturnType<typeof persona>>) {
    const { body } = await dueno
      .post('/api/bienes')
      .send({ nombre: 'Casa', ciudad: 'Bogotá' })
      .expect(201);
    return { id: body.id as string, yo: body.participantes[0].id as string };
  }

  it('entrega la sesión en una cookie que el JavaScript no puede leer', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/registro')
      .send({
        correo: 'cookie@ejemplo.com',
        nombre: 'Ana',
        clave: 'clave-larga-123',
      })
      .expect(201);
    expect(res.headers['set-cookie'][0]).toMatch(
      /sesion=.+HttpOnly.+SameSite=Strict/,
    );
    expect(JSON.stringify(res.body)).not.toMatch(/hash|clave/i);
  });

  it('no registra dos veces el mismo correo, aunque cambien las mayúsculas', async () => {
    const ana = await persona('Ana');
    await request(app.getHttpServer())
      .post('/api/auth/registro')
      .send({
        correo: ana.correo.toUpperCase(),
        nombre: 'Otra',
        clave: 'clave-larga-123',
      })
      .expect(409);
  });

  it('responde igual ante correo inexistente y clave equivocada', async () => {
    const ana = await persona('Ana');
    const mala = await request(app.getHttpServer())
      .post('/api/auth/entrar')
      .send({ correo: ana.correo, clave: 'otra-clave-123' })
      .expect(401);
    const nadie = await request(app.getHttpServer())
      .post('/api/auth/entrar')
      .send({ correo: 'no@ejemplo.com', clave: 'otra-clave-123' })
      .expect(401);
    expect(nadie.body).toEqual(mala.body);
  });

  it('exige sesión', async () => {
    await request(app.getHttpServer()).get('/api/bienes').expect(401);
  });

  it('a quien no participa le responde 404, igual que si el bien no existiera', async () => {
    const casa = await casaDe(await persona('Ana'));
    const extrana = await persona('Extraña');
    await extrana.get(`/api/bienes/${casa.id}`).expect(404);
    await extrana
      .post(`/api/bienes/${casa.id}/participantes`)
      .send({ nombre: 'X', rol: 'HEREDERO' })
      .expect(404);
    await extrana.get('/api/bienes/no-es-un-id').expect(404);
    expect((await extrana.get('/api/bienes').expect(200)).body).toEqual([]);
  });

  it('guarda el reparto solo si suma exactamente 1 y conserva el anterior como historia', async () => {
    const ana = await persona('Ana');
    const casa = await casaDe(ana);
    const url = `/api/bienes/${casa.id}`;
    const { body: beto } = await ana
      .post(`${url}/participantes`)
      .send({ nombre: 'Beto', rol: 'HEREDERO' })
      .expect(201);
    const parte = (id: string, numerador: number, denominador: number) => ({
      participanteId: id,
      numerador,
      denominador,
    });

    await ana
      .put(`${url}/participaciones`)
      .send({ partes: [parte(casa.yo, 1, 2), parte(beto.id, 1, 3)] })
      .expect(400);
    await ana
      .put(`${url}/participaciones`)
      .send({ partes: [parte(casa.yo, 1, 2), parte(casa.yo, 1, 2)] })
      .expect(400);
    await ana
      .put(`${url}/participaciones`)
      .send({ partes: [parte(casa.yo, 1, 2), parte(beto.id, 1, 2)] })
      .expect(200);
    const { body } = await ana
      .put(`${url}/participaciones`)
      .send({ partes: [parte(casa.yo, 2, 3), parte(beto.id, 1, 3)] })
      .expect(200);
    expect(body.participantes.map((p: { parte: unknown }) => p.parte)).toEqual([
      { numerador: 2, denominador: 3 },
      { numerador: 1, denominador: 3 },
    ]);
  });

  it('no deja repartir a un asesor ni a alguien de otra casa', async () => {
    const ana = await persona('Ana');
    const casa = await casaDe(ana);
    const otra = await casaDe(ana);
    const url = `/api/bienes/${casa.id}`;
    const { body: asesor } = await ana
      .post(`${url}/participantes`)
      .send({ nombre: 'Abogada', rol: 'ASESOR' })
      .expect(201);
    for (const id of [asesor.id, otra.yo]) {
      await ana
        .put(`${url}/participaciones`)
        .send({
          partes: [{ participanteId: id, numerador: 1, denominador: 1 }],
        })
        .expect(400);
    }
  });

  it('invita una sola vez y el invitado ve la casa sin poder administrarla', async () => {
    const ana = await persona('Ana');
    const casa = await casaDe(ana);
    const url = `/api/bienes/${casa.id}`;
    const { body: beto } = await ana
      .post(`${url}/participantes`)
      .send({ nombre: 'Beto', rol: 'HEREDERO' })
      .expect(201);
    const { body: inv } = await ana
      .post(`${url}/participantes/${beto.id}/invitacion`)
      .expect(201);

    const cuentaBeto = await persona('Beto');
    await cuentaBeto
      .post('/api/invitaciones/aceptar')
      .send({ codigo: inv.codigo })
      .expect(201);
    await cuentaBeto.get(url).expect(200);
    await cuentaBeto
      .post(`${url}/participantes`)
      .send({ nombre: 'Y', rol: 'HEREDERO' })
      .expect(403);
    await (
      await persona('Intrusa')
    )
      .post('/api/invitaciones/aceptar')
      .send({ codigo: inv.codigo })
      .expect(404);
  });

  it('la misma persona no puede ocupar dos puestos en una casa', async () => {
    const ana = await persona('Ana');
    const casa = await casaDe(ana);
    const url = `/api/bienes/${casa.id}`;
    const { body: otro } = await ana
      .post(`${url}/participantes`)
      .send({ nombre: 'Otro', rol: 'HEREDERO' })
      .expect(201);
    const { body: inv } = await ana
      .post(`${url}/participantes/${otro.id}/invitacion`)
      .expect(201);
    await ana
      .post('/api/invitaciones/aceptar')
      .send({ codigo: inv.codigo })
      .expect(409);
  });
});
