import { randomUUID } from 'node:crypto';
import { fechasDeCobro } from '../src/dominio/cobros.js';
import { Entorno, type Casa } from './ayudas.js';

describe('Votaciones y uso exclusivo', () => {
  const e = new Entorno();
  beforeAll(() => e.arrancar(), 180_000);
  afterAll(() => e.parar());

  /** Ana 1/2, Beto 1/4 y Caro 1/4. Ana administra. */
  const trio = () =>
    e.casa([
      ['Ana', 1, 2],
      ['Beto', 1, 4],
      ['Caro', 1, 4],
    ]);

  const propuesta = (extra: Record<string, unknown> = {}) => ({
    tipo: 'REPARAR',
    titulo: 'Cambiar la cubierta',
    descripcion: 'La actual gotea',
    mayoria: 'SIMPLE',
    cierra: e.enDias(7),
    ...extra,
  });
  const abrir = async (
    c: Casa,
    quien = 'Ana',
    extra: Record<string, unknown> = {},
  ) =>
    (
      await c.sesiones[quien]
        .post(`${c.url}/propuestas`)
        .send(propuesta(extra))
        .expect(201)
    ).body as { id: string };
  const votar = (c: Casa, quien: string, id: string, voto: string) =>
    c.sesiones[quien].post(`${c.url}/propuestas/${id}/voto`).send({ voto });
  const leer = async (c: Casa, id: string) =>
    (
      (await c.ana.get(`${c.url}/propuestas`).expect(200)).body as Array<{
        id: string;
        estado: string;
        conteo: Record<string, { numerador: number; denominador: number }>;
        miVoto: string | null;
      }>
    ).find((p) => p.id === id)!;

  describe('votaciones', () => {
    it('la mayoría simple se alcanza con más de la mitad de las partes, no de las personas', async () => {
      const c = await trio();
      const { id } = await abrir(c);
      await votar(c, 'Ana', id, 'SI').expect(201);
      expect((await leer(c, id)).estado).toBe('ABIERTA'); // 1/2 no es más de la mitad
      await votar(c, 'Beto', id, 'SI').expect(201);
      const p = await leer(c, id);
      expect(p.estado).toBe('APROBADA');
      expect(p.conteo.si).toEqual({ numerador: 3, denominador: 4 });
      expect(p.conteo.pendiente).toEqual({ numerador: 1, denominador: 4 });
    });

    it('rechaza en cuanto ya no hay forma de aprobar', async () => {
      const c = await trio();
      const { id } = await abrir(c);
      await votar(c, 'Ana', id, 'NO').expect(201);
      expect((await leer(c, id)).estado).toBe('RECHAZADA'); // sin Ana, lo máximo posible es 1/2
    });

    it('con unanimidad basta un voto en contra o una abstención para rechazar', async () => {
      const c = await trio();
      const { id } = await abrir(c, 'Ana', {
        tipo: 'VENDER',
        mayoria: 'UNANIMIDAD',
      });
      await votar(c, 'Ana', id, 'SI').expect(201);
      await votar(c, 'Beto', id, 'SI').expect(201);
      expect((await leer(c, id)).estado).toBe('ABIERTA');
      await votar(c, 'Caro', id, 'ABSTENCION').expect(201);
      expect((await leer(c, id)).estado).toBe('RECHAZADA');
    });

    it('se puede cambiar el voto mientras siga abierta, pero no después de decidirse', async () => {
      const c = await trio();
      const { id } = await abrir(c);
      await votar(c, 'Beto', id, 'NO').expect(201);
      await votar(c, 'Beto', id, 'SI').expect(201);
      expect((await leer(c, id)).miVoto).toBeNull(); // Ana mira, no Beto
      await votar(c, 'Ana', id, 'SI').expect(201); // 3/4 a favor: aprobada
      await votar(c, 'Beto', id, 'NO').expect(409);
      await votar(c, 'Caro', id, 'NO').expect(409);
    });

    it('el peso queda fijado al abrir: cambiar el reparto después no altera la votación', async () => {
      const c = await trio();
      const { id } = await abrir(c);
      await c.ana
        .put(`${c.url}/participaciones`)
        .send({
          partes: [
            { participanteId: c.ids.Ana, numerador: 1, denominador: 10 },
            { participanteId: c.ids.Beto, numerador: 8, denominador: 10 },
            { participanteId: c.ids.Caro, numerador: 1, denominador: 10 },
          ],
        })
        .expect(200);
      await votar(c, 'Beto', id, 'SI').expect(201);
      const p = await leer(c, id);
      expect(p.conteo.si).toEqual({ numerador: 1, denominador: 4 }); // vale 1/4, no 8/10
      expect(p.estado).toBe('ABIERTA');
    });

    it('pasado el plazo sin decisión queda vencida y ya no admite votos', async () => {
      const c = await trio();
      const { id } = await abrir(c);
      await votar(c, 'Beto', id, 'SI').expect(201);
      await e.prisma.$executeRawUnsafe(
        `UPDATE propuestas SET cierra = '2020-01-01' WHERE id = '${id}'`,
      );
      expect((await leer(c, id)).estado).toBe('VENCIDA');
      await votar(c, 'Ana', id, 'SI').expect(409);
    });

    it('una propuesta ya aprobada sigue aprobada aunque pase el plazo', async () => {
      const c = await trio();
      const { id } = await abrir(c);
      await votar(c, 'Ana', id, 'SI').expect(201);
      await votar(c, 'Beto', id, 'SI').expect(201);
      await e.prisma.$executeRawUnsafe(
        `UPDATE propuestas SET cierra = '2020-01-01' WHERE id = '${id}'`,
      );
      expect((await leer(c, id)).estado).toBe('APROBADA');
    });

    it('solo vota quien tiene parte; los asesores y los extraños no', async () => {
      const c = await trio();
      const { body: asesora } = await c.ana
        .post(`${c.url}/participantes`)
        .send({ nombre: 'Abogada', rol: 'ASESOR' })
        .expect(201);
      const { body: inv } = await c.ana
        .post(`${c.url}/participantes/${asesora.id}/invitacion`)
        .expect(201);
      const abogada = await e.persona('Abogada');
      await abogada
        .post('/api/invitaciones/aceptar')
        .send({ codigo: inv.codigo })
        .expect(201);
      const { id } = await abrir(c);

      await abogada
        .post(`${c.url}/propuestas/${id}/voto`)
        .send({ voto: 'SI' })
        .expect(403);
      await abogada.post(`${c.url}/propuestas`).send(propuesta()).expect(403);
      await abogada.get(`${c.url}/propuestas`).expect(200);
      const extrana = await e.persona('Extraña');
      await extrana.get(`${c.url}/propuestas`).expect(404);
      await extrana
        .post(`${c.url}/propuestas/${id}/voto`)
        .send({ voto: 'SI' })
        .expect(404);
      await c.sesiones.Beto.post(`${c.url}/propuestas/${randomUUID()}/voto`)
        .send({ voto: 'SI' })
        .expect(404);
      await c.sesiones.Beto.post(`${c.url}/propuestas/${id}/voto`)
        .send({ voto: 'TAL_VEZ' })
        .expect(400);
    });

    it('no abre propuestas con plazo pasado, sin título o con datos de uso en un tipo que no es', async () => {
      const c = await trio();
      for (const malo of [
        { cierra: e.enDias(-1) },
        { titulo: '  ' },
        { mayoria: 'CASI_TODOS' },
        { uso: { ocupanteId: c.ids.Beto, canonMensual: 100, desde: e.hoy() } },
      ]) {
        await c.ana
          .post(`${c.url}/propuestas`)
          .send(propuesta(malo))
          .expect(400);
      }
    });
  });

  describe('uso exclusivo', () => {
    const usoDe = (
      c: Casa,
      quien: string,
      extra: Record<string, unknown> = {},
    ) => ({
      ocupanteId: c.ids[quien],
      canonMensual: 300_000,
      desde: e.enDias(-70),
      ...extra,
    });
    const aprobada = async (
      c: Casa,
      quien = 'Beto',
      uso: Record<string, unknown> = {},
    ) => {
      const { id } = await abrir(c, 'Ana', {
        tipo: 'USO_EXCLUSIVO',
        titulo: `${quien} ocupa la casa`,
        uso: usoDe(c, quien, uso),
      });
      await votar(c, 'Ana', id, 'SI').expect(201);
      await votar(c, 'Caro', id, 'SI').expect(201);
      expect((await leer(c, id)).estado).toBe('APROBADA');
      return id;
    };

    it('una propuesta de uso exclusivo exige ocupante con parte, canon positivo y fecha', async () => {
      const c = await trio();
      const sinParte = await c.ana
        .post(`${c.url}/participantes`)
        .send({ nombre: 'Dani', rol: 'HEREDERO' })
        .expect(201);
      const base = { tipo: 'USO_EXCLUSIVO', titulo: 'Uso' };
      await c.ana.post(`${c.url}/propuestas`).send(propuesta(base)).expect(400); // sin datos de uso
      await c.ana
        .post(`${c.url}/propuestas`)
        .send(
          propuesta({ ...base, uso: usoDe(c, 'Beto', { canonMensual: 0 }) }),
        )
        .expect(400);
      await c.ana
        .post(`${c.url}/propuestas`)
        .send(
          propuesta({
            ...base,
            uso: usoDe(c, 'Beto', { ocupanteId: sinParte.body.id }),
          }),
        )
        .expect(400);
      await c.ana
        .post(`${c.url}/propuestas`)
        .send(propuesta({ ...base, uso: usoDe(c, 'Beto') }))
        .expect(201);
    });

    it('solo se aplica una vez, con la propuesta aprobada y por quien administra', async () => {
      const c = await trio();
      const { id: sinAprobar } = await abrir(c, 'Ana', {
        tipo: 'USO_EXCLUSIVO',
        uso: usoDe(c, 'Beto'),
      });
      await c.ana.post(`${c.url}/propuestas/${sinAprobar}/aplicar`).expect(409);
      const id = await aprobada(c);
      await c.sesiones.Beto.post(`${c.url}/propuestas/${id}/aplicar`).expect(
        403,
      );
      const { body: uso } = await c.ana
        .post(`${c.url}/propuestas/${id}/aplicar`)
        .expect(201);
      expect(uso).toMatchObject({ ocupanteId: c.ids.Beto, canon: 300_000 });
      await c.ana.post(`${c.url}/propuestas/${id}/aplicar`).expect(409);

      const { id: otra } = await abrir(c); // una propuesta de otro tipo no se aplica
      await votar(c, 'Ana', otra, 'SI').expect(201);
      await votar(c, 'Beto', otra, 'SI').expect(201);
      await c.ana.post(`${c.url}/propuestas/${otra}/aplicar`).expect(409);
    });

    it('liquidar cobra cada mes pendiente al ocupante y reparte el canon entre los demás', async () => {
      const c = await trio();
      const { body: uso } = await c.ana
        .post(`${c.url}/propuestas/${await aprobada(c)}/aplicar`)
        .expect(201);
      const cobros = fechasDeCobro(e.enDias(-70), null, e.hoy()).length;
      expect(cobros).toBeGreaterThanOrEqual(3);

      const { body: r } = await c.ana
        .post(`${c.url}/usos/${uso.id}/liquidar`)
        .expect(201);
      expect(r.generados).toBe(cobros);
      // Beto (1/4) paga $300.000 por mes y se queda con su cuarto: debe $225.000; Ana (1/2) recibe $150.000; Caro, $75.000.
      expect(await e.saldos(c)).toEqual({
        [c.ids.Ana]: 150_000 * cobros,
        [c.ids.Beto]: -225_000 * cobros,
        [c.ids.Caro]: 75_000 * cobros,
      });
    });

    it('liquidar de nuevo no cobra dos veces, ni siquiera dos peticiones a la vez', async () => {
      const c = await trio();
      const { body: uso } = await c.ana
        .post(`${c.url}/propuestas/${await aprobada(c)}/aplicar`)
        .expect(201);
      const [a, b, d] = await Promise.all(
        [1, 2, 3].map(() => c.ana.post(`${c.url}/usos/${uso.id}/liquidar`)),
      );
      expect([a.status, b.status, d.status]).toEqual([201, 201, 201]);
      const cobros = fechasDeCobro(e.enDias(-70), null, e.hoy()).length;
      expect(a.body.generados + b.body.generados + d.body.generados).toBe(
        cobros,
      );
      const { body: otra } = await c.ana
        .post(`${c.url}/usos/${uso.id}/liquidar`)
        .expect(201);
      expect(otra.generados).toBe(0);
      expect(
        ((await c.ana.get(`${c.url}/movimientos`)).body as unknown[]).length,
      ).toBe(cobros);
    });

    it('terminar fija la fecha de fin y no se cobra más allá', async () => {
      const c = await trio();
      const { body: uso } = await c.ana
        .post(
          `${c.url}/propuestas/${await aprobada(c, 'Beto', { desde: e.enDias(-70) })}/aplicar`,
        )
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/usos/${uso.id}/terminar`).expect(
        403,
      );
      const { body: terminado } = await c.ana
        .post(`${c.url}/usos/${uso.id}/terminar`)
        .expect(201);
      expect(terminado.hasta).toBe(e.hoy());
      await c.ana.post(`${c.url}/usos/${uso.id}/terminar`).expect(409);
      const [leido] = (await c.ana.get(`${c.url}/usos`).expect(200)).body;
      expect(leido).toMatchObject({
        hasta: e.hoy(),
        cobrosPendientes: fechasDeCobro(e.enDias(-70), e.hoy(), e.hoy()).length,
      });
    });

    it('solo quien administra liquida y un extraño no ve nada', async () => {
      const c = await trio();
      const { body: uso } = await c.ana
        .post(`${c.url}/propuestas/${await aprobada(c)}/aplicar`)
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/usos/${uso.id}/liquidar`).expect(
        403,
      );
      const extrana = await e.persona('Extraña');
      await extrana.get(`${c.url}/usos`).expect(404);
      await extrana.post(`${c.url}/usos/${uso.id}/liquidar`).expect(404);
      expect(
        (await c.sesiones.Caro.get(`${c.url}/usos`).expect(200)).body,
      ).toHaveLength(1);
    });
  });
});
