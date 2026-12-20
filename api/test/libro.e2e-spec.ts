import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import type { App } from 'supertest/types.js';

describe('Libro de movimientos', () => {
  let db: StartedPostgreSqlContainer;
  let app: INestApplication<App>;
  let prisma: { $executeRawUnsafe: (sql: string) => Promise<number> };

  beforeAll(async () => {
    db = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env.DATABASE_URL = db.getConnectionUri();
    process.env.JWT_SECRET = 'secreto-de-pruebas-con-mas-de-32-caracteres';
    process.env.LIMITE_ACCESO = '1000';
    execSync('npx prisma migrate deploy', { env: process.env, stdio: 'pipe' });

    const { AppModule } = await import('../src/app.module.js');
    const { setupApp } = await import('../src/app.setup.js');
    const { PrismaService } = await import('../src/prisma/prisma.service.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = setupApp(moduleRef.createNestApplication());
    await app.init();
    prisma = app.get(PrismaService);
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    await db?.stop();
  });

  let n = 0;
  async function persona(nombre: string) {
    const agente = request.agent(app.getHttpServer());
    await agente
      .post('/api/auth/registro')
      .send({ correo: `l${++n}@ejemplo.com`, nombre, clave: 'clave-larga-123' })
      .expect(201);
    return agente;
  }
  type Agente = Awaited<ReturnType<typeof persona>>;

  /** Casa con administradora Ana y herederos con las partes dadas; devuelve ids y sesiones. */
  async function casa(partes: Array<[string, number, number]>) {
    const ana = await persona('Ana');
    const { body } = await ana
      .post('/api/bienes')
      .send({ nombre: 'Casa', ciudad: 'Bogotá' })
      .expect(201);
    const id = body.id as string;
    const ids: Record<string, string> = { Ana: body.participantes[0].id };
    for (const [nombre] of partes.filter(([nom]) => nom !== 'Ana')) {
      const r = await ana
        .post(`/api/bienes/${id}/participantes`)
        .send({ nombre, rol: 'HEREDERO' })
        .expect(201);
      ids[nombre] = r.body.id;
    }
    if (partes.length) {
      await ana
        .put(`/api/bienes/${id}/participaciones`)
        .send({
          partes: partes.map(([nom, numerador, denominador]) => ({
            participanteId: ids[nom],
            numerador,
            denominador,
          })),
        })
        .expect(200);
    }
    return { id, ids, ana, url: `/api/bienes/${id}` };
  }

  /** Invita a un participante y devuelve su sesión ya dentro de la casa. */
  async function ingresar(
    c: Awaited<ReturnType<typeof casa>>,
    nombre: string,
  ): Promise<Agente> {
    const sesion = await persona(nombre);
    const { body } = await c.ana
      .post(`${c.url}/participantes/${c.ids[nombre]}/invitacion`)
      .expect(201);
    await sesion
      .post('/api/invitaciones/aceptar')
      .send({ codigo: body.codigo })
      .expect(201);
    return sesion;
  }

  const hoy = () => new Date().toISOString().slice(0, 10);
  const nuevo = (
    c: Awaited<ReturnType<typeof casa>>,
    extra: Record<string, unknown> = {},
  ) => ({
    tipo: 'GASTO',
    concepto: 'Impuesto predial',
    pesos: 1000,
    fecha: hoy(),
    hechoPorId: c.ids.Ana,
    claveIdempotencia: randomUUID(),
    ...extra,
  });
  const saldos = async (
    c: Awaited<ReturnType<typeof casa>>,
    quien: Agente = c.ana,
  ) =>
    Object.fromEntries(
      (await quien.get(`${c.url}/saldos`).expect(200)).body.map(
        (s: { participanteId: string; pesos: number }) => [
          s.participanteId,
          s.pesos,
        ],
      ),
    ) as Record<string, number>;

  it('un gasto de Ana entre dos mitades: ella recupera la parte de Beto', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    await c.ana.post(`${c.url}/movimientos`).send(nuevo(c)).expect(201);
    expect(await saldos(c)).toEqual({ [c.ids.Ana]: 500, [c.ids.Beto]: -500 });
  });

  it('una renta cobrada por Ana le debe a Beto su mitad', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    await c.ana
      .post(`${c.url}/movimientos`)
      .send(nuevo(c, { tipo: 'RENTA', pesos: 1800 }))
      .expect(201);
    expect(await saldos(c)).toEqual({ [c.ids.Ana]: -900, [c.ids.Beto]: 900 });
  });

  it('con tercios y un monto que no divide exacto, los saldos suman cero', async () => {
    const c = await casa([
      ['Ana', 1, 3],
      ['Beto', 1, 3],
      ['Caro', 1, 3],
    ]);
    await c.ana
      .post(`${c.url}/movimientos`)
      .send(nuevo(c, { pesos: 100 }))
      .expect(201);
    const s = await saldos(c);
    expect(Object.values(s).reduce((a, b) => a + b, 0)).toBe(0);
    expect(s[c.ids.Ana]).toBe(100 - 34); // a Ana, que entró primero, le toca el peso sobrante
    expect(s[c.ids.Beto]).toBe(-33);
  });

  it('un cambio de partes no altera lo ya registrado', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    await c.ana.post(`${c.url}/movimientos`).send(nuevo(c)).expect(201);
    await c.ana
      .put(`${c.url}/participaciones`)
      .send({
        partes: [
          { participanteId: c.ids.Ana, numerador: 3, denominador: 4 },
          { participanteId: c.ids.Beto, numerador: 1, denominador: 4 },
        ],
      })
      .expect(200);
    expect((await saldos(c))[c.ids.Beto]).toBe(-500);
    await c.ana.post(`${c.url}/movimientos`).send(nuevo(c)).expect(201);
    expect((await saldos(c))[c.ids.Beto]).toBe(-750);
  });

  it('no registra nada mientras no se hayan repartido las partes', async () => {
    const c = await casa([]);
    await c.ana.post(`${c.url}/movimientos`).send(nuevo(c)).expect(409);
  });

  it('repetir la misma solicitud no duplica el movimiento; con otros datos es un conflicto', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const cuerpo = nuevo(c);
    const primera = await c.ana
      .post(`${c.url}/movimientos`)
      .send(cuerpo)
      .expect(201);
    const segunda = await c.ana
      .post(`${c.url}/movimientos`)
      .send(cuerpo)
      .expect(200);
    expect(segunda.body.id).toBe(primera.body.id);
    await c.ana
      .post(`${c.url}/movimientos`)
      .send({ ...cuerpo, pesos: 2000 })
      .expect(409);
    expect(
      (await c.ana.get(`${c.url}/movimientos`).expect(200)).body,
    ).toHaveLength(1);
    expect((await saldos(c))[c.ids.Beto]).toBe(-500);
  });

  it('dos solicitudes iguales y simultáneas dejan un solo movimiento', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const cuerpo = nuevo(c);
    const respuestas = await Promise.all(
      [1, 2, 3, 4].map(() => c.ana.post(`${c.url}/movimientos`).send(cuerpo)),
    );
    expect(respuestas.every((r) => r.status === 200 || r.status === 201)).toBe(
      true,
    );
    expect(new Set(respuestas.map((r) => r.body.id)).size).toBe(1);
    expect((await c.ana.get(`${c.url}/movimientos`)).body).toHaveLength(1);
  });

  it('rechaza montos, fechas y conceptos inválidos', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const manana = new Date(Date.now() + 2 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const malos: Array<Record<string, unknown>> = [
      { pesos: 0 },
      { pesos: -10 },
      { pesos: 10.5 },
      { pesos: '100' },
      { pesos: Number.MAX_SAFE_INTEGER },
      { fecha: manana },
      { fecha: '2026-13-45' },
      { concepto: '   ' },
      { tipo: 'REVERSO' },
      { hechoPorId: randomUUID() },
    ];
    for (const m of malos)
      await c.ana.post(`${c.url}/movimientos`).send(nuevo(c, m)).expect(400);
  });

  it('un heredero solo anota lo suyo, un asesor no anota y un extraño no ve nada', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const { body: asesora } = await c.ana
      .post(`${c.url}/participantes`)
      .send({ nombre: 'Abogada', rol: 'ASESOR' })
      .expect(201);
    const beto = await ingresar(c, 'Beto');
    await beto.post(`${c.url}/movimientos`).send(nuevo(c)).expect(403); // a nombre de Ana
    await beto
      .post(`${c.url}/movimientos`)
      .send(nuevo(c, { hechoPorId: c.ids.Beto }))
      .expect(201);

    const { body: inv } = await c.ana
      .post(`${c.url}/participantes/${asesora.id}/invitacion`)
      .expect(201);
    const abogada = await persona('Abogada');
    await abogada
      .post('/api/invitaciones/aceptar')
      .send({ codigo: inv.codigo })
      .expect(201);
    await abogada.post(`${c.url}/movimientos`).send(nuevo(c)).expect(403);
    await abogada.get(`${c.url}/movimientos`).expect(200);

    const extrana = await persona('Extraña');
    for (const ruta of ['movimientos', 'saldos'])
      await extrana.get(`${c.url}/${ruta}`).expect(404);
    await extrana.post(`${c.url}/movimientos`).send(nuevo(c)).expect(404);
  });

  it('un reverso deja los saldos como estaban y solo se puede hacer una vez', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const { body: mov } = await c.ana
      .post(`${c.url}/movimientos`)
      .send(nuevo(c))
      .expect(201);
    const { body: reverso } = await c.ana
      .post(`${c.url}/movimientos/${mov.id}/reverso`)
      .send({ motivo: 'Lo anoté dos veces' })
      .expect(201);
    expect(reverso.tipo).toBe('REVERSO');
    expect(await saldos(c)).toEqual({ [c.ids.Ana]: 0, [c.ids.Beto]: 0 });
    await c.ana
      .post(`${c.url}/movimientos/${mov.id}/reverso`)
      .send({ motivo: 'otra vez' })
      .expect(409);
    await c.ana
      .post(`${c.url}/movimientos/${reverso.id}/reverso`)
      .send({ motivo: 'reversar el reverso' })
      .expect(409);

    const lista = (await c.ana.get(`${c.url}/movimientos`).expect(200))
      .body as Array<{ id: string; estado: string }>;
    expect(lista.find((m) => m.id === mov.id)?.estado).toBe('reversado');
    expect(lista.find((m) => m.id === reverso.id)?.estado).toBe('reverso');
  });

  it('quien no administra solo reversa lo que anotó él', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const beto = await ingresar(c, 'Beto');
    const { body: deAna } = await c.ana
      .post(`${c.url}/movimientos`)
      .send(nuevo(c))
      .expect(201);
    const { body: deBeto } = await beto
      .post(`${c.url}/movimientos`)
      .send(nuevo(c, { hechoPorId: c.ids.Beto }))
      .expect(201);
    await beto
      .post(`${c.url}/movimientos/${deAna.id}/reverso`)
      .send({ motivo: 'no es mío' })
      .expect(403);
    await beto
      .post(`${c.url}/movimientos/${deBeto.id}/reverso`)
      .send({ motivo: 'me equivoqué' })
      .expect(201);
  });

  it('la base de datos impide editar o borrar el libro', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    await c.ana.post(`${c.url}/movimientos`).send(nuevo(c)).expect(201);
    await expect(
      prisma.$executeRawUnsafe('UPDATE movimientos SET pesos = 1'),
    ).rejects.toThrow(/reverso/);
    await expect(
      prisma.$executeRawUnsafe('DELETE FROM movimientos'),
    ).rejects.toThrow(/reverso/);
    await expect(
      prisma.$executeRawUnsafe('UPDATE asientos SET pesos = 0'),
    ).rejects.toThrow(/reverso/);
  });

  it('la base de datos impide un movimiento cuyos asientos no suman cero', async () => {
    const c = await casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const { body } = await c.ana
      .post(`${c.url}/movimientos`)
      .send(nuevo(c))
      .expect(201);
    await expect(
      prisma.$executeRawUnsafe(
        `INSERT INTO asientos (id, movimiento_id, participante_id, pesos) VALUES (gen_random_uuid(), '${body.id}', '${c.ids.Ana}', 7)`,
      ),
    ).rejects.toThrow(/suman cero/);
  });

  describe('soportes', () => {
    const pdf = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF',
    );
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(32),
    ]);

    async function conMovimiento() {
      const c = await casa([
        ['Ana', 1, 2],
        ['Beto', 1, 2],
      ]);
      const { body } = await c.ana
        .post(`${c.url}/movimientos`)
        .send(nuevo(c))
        .expect(201);
      return { c, movimiento: body.id as string };
    }

    it('guarda un PDF y lo entrega como descarga segura solo a quienes participan', async () => {
      const { c, movimiento } = await conMovimiento();
      const { body: soporte } = await c.ana
        .post(`${c.url}/movimientos/${movimiento}/soportes`)
        .attach('archivo', pdf, 'recibo.pdf')
        .expect(201);
      const descarga = await c.ana
        .get(`${c.url}/soportes/${soporte.id}`)
        .expect(200);
      expect(descarga.headers['content-type']).toMatch(/application\/pdf/);
      expect(descarga.headers['content-disposition']).toMatch(/^attachment/);
      expect(descarga.headers['x-content-type-options']).toBe('nosniff');
      await (
        await persona('Extraña')
      )
        .get(`${c.url}/soportes/${soporte.id}`)
        .expect(404);
      const lista = (await c.ana.get(`${c.url}/movimientos`)).body as Array<{
        soportes: Array<{ id: string }>;
      }>;
      expect(lista[0].soportes.map((s) => s.id)).toEqual([soporte.id]);
    });

    it('decide el tipo por el contenido y no por la extensión ni por lo que diga el cliente', async () => {
      const { c, movimiento } = await conMovimiento();
      const subir = (contenido: Buffer, nombre: string, tipo?: string) =>
        c.ana
          .post(`${c.url}/movimientos/${movimiento}/soportes`)
          .attach('archivo', contenido, {
            filename: nombre,
            contentType: tipo,
          });
      await subir(
        Buffer.from('<script>alert(1)</script>'),
        'recibo.pdf',
        'application/pdf',
      ).then((r) => expect(r.status).toBe(400));
      await subir(Buffer.from('MZ ejecutable'), 'foto.png', 'image/png').then(
        (r) => expect(r.status).toBe(400),
      );
      const ok = await subir(png, 'foto.pdf', 'application/pdf');
      expect(ok.status).toBe(201);
      expect(ok.body.tipo).toBe('image/png');
    });

    it('rechaza archivos de más de 5 MB y limpia el nombre', async () => {
      const { c, movimiento } = await conMovimiento();
      const grande = Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]);
      await c.ana
        .post(`${c.url}/movimientos/${movimiento}/soportes`)
        .attach('archivo', grande, 'enorme.pdf')
        .expect(413);
      const { body } = await c.ana
        .post(`${c.url}/movimientos/${movimiento}/soportes`)
        .attach('archivo', pdf, '../../etc/pa"sswd\r\n.pdf')
        .expect(201);
      expect(body.nombre).not.toMatch(/[\\/"\r\n]/);
    });

    it('exige sesión y que el movimiento sea de esa casa', async () => {
      const { c, movimiento } = await conMovimiento();
      await request(app.getHttpServer())
        .post(`${c.url}/movimientos/${movimiento}/soportes`)
        .attach('archivo', pdf, 'x.pdf')
        .expect(401);
      const otra = await casa([
        ['Ana', 1, 2],
        ['Beto', 1, 2],
      ]);
      await otra.ana
        .post(`${otra.url}/movimientos/${movimiento}/soportes`)
        .attach('archivo', pdf, 'x.pdf')
        .expect(404);
    });
  });
});
