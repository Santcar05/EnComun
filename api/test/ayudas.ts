import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import type { App } from 'supertest/types.js';

export type Agente = ReturnType<typeof request.agent>;
export type Casa = Awaited<ReturnType<Entorno['casa']>>;
type Prisma = { $executeRawUnsafe: (sql: string) => Promise<number> };

/** Arranca una base PostgreSQL desechable y la aplicación real; ofrece atajos para armar casas y sesiones. */
export class Entorno {
  app!: INestApplication<App>;
  prisma!: Prisma;
  private db!: Awaited<ReturnType<PostgreSqlContainer['start']>>;
  private n = 0;

  async arrancar(): Promise<void> {
    this.db = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env.DATABASE_URL = this.db.getConnectionUri();
    process.env.JWT_SECRET = 'secreto-de-pruebas-con-mas-de-32-caracteres';
    process.env.LIMITE_ACCESO = '1000';
    execSync('npx prisma migrate deploy', { env: process.env, stdio: 'pipe' });
    const { AppModule } = await import('../src/app.module.js');
    const { setupApp } = await import('../src/app.setup.js');
    const { PrismaService } = await import('../src/prisma/prisma.service.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    this.app = setupApp(moduleRef.createNestApplication());
    await this.app.init();
    this.prisma = this.app.get(PrismaService);
  }

  async parar(): Promise<void> {
    await this.app?.close();
    await this.db?.stop();
  }

  async persona(nombre: string): Promise<Agente> {
    const agente = request.agent(this.app.getHttpServer());
    await agente
      .post('/api/auth/registro')
      .send({
        correo: `a${++this.n}@ejemplo.com`,
        nombre,
        clave: 'clave-larga-123',
      })
      .expect(201);
    return agente;
  }

  /** Casa de Ana (administra) con los herederos dados, ya con sesión abierta para cada uno, y las partes repartidas. */
  async casa(partes: Array<[string, number, number]>) {
    const ana = await this.persona('Ana');
    const { body } = await ana
      .post('/api/bienes')
      .send({ nombre: 'Casa', ciudad: 'Bogotá' })
      .expect(201);
    const id = body.id as string;
    const url = `/api/bienes/${id}`;
    const ids: Record<string, string> = { Ana: body.participantes[0].id };
    const sesiones: Record<string, Agente> = { Ana: ana };
    for (const [nombre] of partes.filter(([nom]) => nom !== 'Ana')) {
      const r = await ana
        .post(`${url}/participantes`)
        .send({ nombre, rol: 'HEREDERO' })
        .expect(201);
      ids[nombre] = r.body.id;
      const sesion = await this.persona(nombre);
      const { body: inv } = await ana
        .post(`${url}/participantes/${r.body.id}/invitacion`)
        .expect(201);
      await sesion
        .post('/api/invitaciones/aceptar')
        .send({ codigo: inv.codigo })
        .expect(201);
      sesiones[nombre] = sesion;
    }
    await ana
      .put(`${url}/participaciones`)
      .send({
        partes: partes.map(([nom, numerador, denominador]) => ({
          participanteId: ids[nom],
          numerador,
          denominador,
        })),
      })
      .expect(200);
    return { id, url, ids, ana, sesiones };
  }

  hoy = () => new Date().toISOString().slice(0, 10);
  enDias = (dias: number) =>
    new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);

  movimiento(c: Casa, extra: Record<string, unknown> = {}) {
    return {
      tipo: 'GASTO',
      concepto: 'Impuesto predial',
      pesos: 1000,
      fecha: this.hoy(),
      hechoPorId: c.ids.Ana,
      claveIdempotencia: randomUUID(),
      ...extra,
    };
  }

  pago(
    c: Casa,
    de: string,
    a: string,
    pesos: number,
    extra: Record<string, unknown> = {},
  ) {
    return this.movimiento(c, {
      tipo: 'PAGO',
      concepto: 'Pago',
      pesos,
      hechoPorId: c.ids[de],
      paraId: c.ids[a],
      ...extra,
    });
  }

  async saldos(c: Casa): Promise<Record<string, number>> {
    const { body } = await c.ana.get(`${c.url}/saldos`).expect(200);
    return Object.fromEntries(
      body.map((s: { participanteId: string; pesos: number }) => [
        s.participanteId,
        s.pesos,
      ]),
    );
  }
}
