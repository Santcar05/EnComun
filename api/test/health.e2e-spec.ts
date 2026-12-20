import { execSync } from 'node:child_process';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import type { App } from 'supertest/types.js';

describe('GET /api/health', () => {
  let db: StartedPostgreSqlContainer;
  let app: INestApplication<App>;
  let dbStopped = false;

  beforeAll(async () => {
    db = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env.DATABASE_URL = db.getConnectionUri();
    process.env.JWT_SECRET = 'secreto-de-pruebas-con-mas-de-32-caracteres';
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
    if (!dbStopped) await db?.stop();
  });

  it('responde 200 cuando la base contesta', async () => {
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(200, { estado: 'ok', base: 'ok' });
  });

  it('publica la documentación OpenAPI', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    expect(res.body.paths).toHaveProperty('/api/health');
  });

  it('responde 503 sin filtrar detalles cuando la base se cae', async () => {
    await db.stop();
    dbStopped = true;
    await request(app.getHttpServer())
      .get('/api/health')
      .expect(503, { estado: 'error', base: 'sin conexión' });
  });
});
