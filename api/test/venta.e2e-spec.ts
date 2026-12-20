import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { Entorno, type Casa } from './ayudas.js';

describe('Venta, compra de una parte e informe', () => {
  const e = new Entorno();
  beforeAll(() => e.arrancar(), 180_000);
  afterAll(() => e.parar());

  /** Ana 1/2, Beto 1/4 y Caro 1/4. Ana pagó $2.000: Ana +1.000, Beto −500, Caro −500. */
  async function trio() {
    const c = await e.casa([
      ['Ana', 1, 2],
      ['Beto', 1, 4],
      ['Caro', 1, 4],
    ]);
    await c.ana
      .post(`${c.url}/movimientos`)
      .send(e.movimiento(c, { pesos: 2000 }))
      .expect(201);
    return c;
  }

  /** Una propuesta votada a favor por todos. */
  async function ventaAprobada(c: Casa, tipo = 'VENDER') {
    const { body } = await c.ana
      .post(`${c.url}/propuestas`)
      .send({
        tipo,
        titulo: 'Vender la casa',
        mayoria: 'UNANIMIDAD',
        cierra: e.enDias(7),
      })
      .expect(201);
    for (const quien of ['Ana', 'Beto', 'Caro'])
      await c.sesiones[quien]
        .post(`${c.url}/propuestas/${body.id}/voto`)
        .send({ voto: 'SI' })
        .expect(201);
    return body.id as string;
  }

  const datosVenta = (
    c: Casa,
    propuestaId: string,
    extra: Record<string, unknown> = {},
  ) => ({
    propuestaId,
    recibeId: c.ids.Ana,
    precio: 400_000,
    gastosVenta: 40_000,
    fecha: e.hoy(),
    ...extra,
  });

  describe('venta', () => {
    it('la simulación dice qué recibe cada heredero sin tocar el libro', async () => {
      const c = await trio();
      const { body } = await c.ana
        .post(`${c.url}/ventas/simulacion`)
        .send({ precio: 400_000, gastosVenta: 40_000 })
        .expect(201);
      const por = Object.fromEntries(
        body.herederos.map((h: { participanteId: string }) => [
          h.participanteId,
          h,
        ]),
      );
      expect(por[c.ids.Ana]).toMatchObject({
        parte: 180_000,
        saldo: 1000,
        neto: 181_000,
        debeAlCerrar: false,
      });
      expect(por[c.ids.Beto]).toMatchObject({
        parte: 90_000,
        saldo: -500,
        neto: 89_500,
      });
      expect(body.totalNeto).toBe(360_000);
      expect((await c.ana.get(`${c.url}/movimientos`)).body).toHaveLength(1); // solo el gasto de antes
    });

    it('registrar la venta deja en el libro exactamente lo que dijo la simulación', async () => {
      const c = await trio();
      const { body: sim } = await c.ana
        .post(`${c.url}/ventas/simulacion`)
        .send({ precio: 400_000, gastosVenta: 40_000 })
        .expect(201);
      const id = await ventaAprobada(c);
      const { body: venta } = await c.ana
        .post(`${c.url}/ventas`)
        .send(datosVenta(c, id))
        .expect(201);
      expect(venta).toMatchObject({
        precio: 400_000,
        gastosVenta: 40_000,
        recibeId: c.ids.Ana,
      });

      const saldos = await e.saldos(c);
      expect(Object.values(saldos).reduce((a, b) => a + b, 0)).toBe(0);
      // Quien no recibió el dinero queda con un saldo igual a lo que la simulación le prometió.
      for (const h of sim.herederos as Array<{
        participanteId: string;
        neto: number;
      }>) {
        if (h.participanteId !== c.ids.Ana)
          expect(saldos[h.participanteId]).toBe(h.neto);
      }
      // Y los pagos propuestos para quedar a paz son lo que cada uno debe recibir de quien tiene el dinero.
      const pagos = (await c.ana.get(`${c.url}/transferencias`)).body as Array<{
        de: string;
        a: string;
        pesos: number;
      }>;
      expect(pagos.every((p) => p.de === c.ids.Ana)).toBe(true);
      const esperado = (
        sim.herederos as Array<{ participanteId: string; neto: number }>
      )
        .filter((h) => h.participanteId !== c.ids.Ana)
        .reduce((t, h) => t + h.neto, 0);
      expect(pagos.reduce((t, p) => t + p.pesos, 0)).toBe(esperado);
    });

    it('exige una votación de venta aprobada, quien administra y que no se haya vendido ya', async () => {
      const c = await trio();
      const { body: sinVotos } = await c.ana
        .post(`${c.url}/propuestas`)
        .send({
          tipo: 'VENDER',
          titulo: 'Vender',
          mayoria: 'UNANIMIDAD',
          cierra: e.enDias(7),
        })
        .expect(201);
      await c.ana
        .post(`${c.url}/ventas`)
        .send(datosVenta(c, sinVotos.id))
        .expect(409); // no está aprobada
      const otra = await ventaAprobada(c, 'REPARAR');
      await c.ana.post(`${c.url}/ventas`).send(datosVenta(c, otra)).expect(409); // no es una propuesta de venta
      await c.ana
        .post(`${c.url}/ventas`)
        .send(datosVenta(c, randomUUID()))
        .expect(404);

      const id = await ventaAprobada(c);
      await c.sesiones.Beto.post(`${c.url}/ventas`)
        .send(datosVenta(c, id))
        .expect(403);
      await c.ana.post(`${c.url}/ventas`).send(datosVenta(c, id)).expect(201);
      await c.ana.post(`${c.url}/ventas`).send(datosVenta(c, id)).expect(409);
      const otraVenta = await ventaAprobada(c);
      await c.ana
        .post(`${c.url}/ventas`)
        .send(datosVenta(c, otraVenta))
        .expect(409); // el bien ya se vendió
      expect(
        (await c.ana.get(`${c.url}/ventas`).expect(200)).body.venta,
      ).toMatchObject({ precio: 400_000 });
    });

    it('rechaza precios, gastos y destinatarios inválidos; un extraño no ve nada', async () => {
      const c = await trio();
      const id = await ventaAprobada(c);
      for (const malo of [
        { precio: 0 },
        { precio: 1000.5 },
        { gastosVenta: -1 },
        { gastosVenta: 500_000 },
        { recibeId: randomUUID() },
      ]) {
        await c.ana
          .post(`${c.url}/ventas`)
          .send(datosVenta(c, id, malo))
          .expect(400);
      }
      const extrana = await e.persona('Extraña');
      await extrana
        .post(`${c.url}/ventas/simulacion`)
        .send({ precio: 1000, gastosVenta: 0 })
        .expect(404);
      await extrana.get(`${c.url}/ventas`).expect(404);
    });
  });

  describe('compra de una parte', () => {
    const oferta = (c: Casa, extra: Record<string, unknown> = {}) => ({
      vendedorId: c.ids.Ana,
      compradorId: c.ids.Beto,
      fraccion: { numerador: 1, denominador: 8 },
      precio: 100_000,
      ...extra,
    });
    const partesDe = async (c: Casa) =>
      Object.fromEntries(
        (
          (await c.ana.get(c.url).expect(200)).body.participantes as Array<{
            id: string;
            parte: unknown;
          }>
        ).map((p) => [p.id, p.parte]),
      );

    it('al aceptar, la parte cambia de manos y el pago queda en el libro', async () => {
      const c = await trio();
      const { body: o } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c))
        .expect(201);
      expect(o.estado).toBe('PROPUESTA');
      await c.ana.post(`${c.url}/ofertas/${o.id}/aceptar`).expect(201);

      const partes = await partesDe(c);
      expect(partes[c.ids.Ana]).toEqual({ numerador: 3, denominador: 8 });
      expect(partes[c.ids.Beto]).toEqual({ numerador: 3, denominador: 8 });
      expect(partes[c.ids.Caro]).toEqual({ numerador: 1, denominador: 4 });
      // Beto pagó $100.000: su saldo sube y el de Ana baja en lo mismo.
      expect(await e.saldos(c)).toEqual({
        [c.ids.Ana]: 1000 - 100_000,
        [c.ids.Beto]: -500 + 100_000,
        [c.ids.Caro]: -500,
      });
    });

    it('quien vende toda su parte sale del reparto y las partes siguen sumando 1', async () => {
      const c = await trio();
      const { body: o } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(
          oferta(c, {
            vendedorId: c.ids.Caro,
            fraccion: { numerador: 1, denominador: 4 },
          }),
        )
        .expect(201);
      await c.sesiones.Caro.post(`${c.url}/ofertas/${o.id}/aceptar`).expect(
        201,
      );
      const partes = await partesDe(c);
      expect(partes[c.ids.Caro]).toBeNull();
      expect(partes[c.ids.Beto]).toEqual({ numerador: 1, denominador: 2 });
      expect(partes[c.ids.Ana]).toEqual({ numerador: 1, denominador: 2 });
    });

    it('un cambio de partes no altera lo ya registrado en el libro', async () => {
      const c = await trio();
      const { body: o } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c))
        .expect(201);
      await c.ana.post(`${c.url}/ofertas/${o.id}/aceptar`).expect(201);
      const antes = await e.saldos(c);
      await c.ana
        .post(`${c.url}/movimientos`)
        .send(e.movimiento(c, { pesos: 800 }))
        .expect(201);
      const despues = await e.saldos(c);
      // Con 3/8, 3/8 y 1/4 el gasto de $800 reparte 300, 300 y 200: Beto baja 300, no 200.
      expect(despues[c.ids.Beto] - antes[c.ids.Beto]).toBe(-300);
    });

    it('solo acepta el vendedor; no se puede ofrecer más de lo que se tiene ni comprarse a uno mismo', async () => {
      const c = await trio();
      const { body: o } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c))
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/ofertas/${o.id}/aceptar`).expect(
        403,
      );
      await c.sesiones.Caro.post(`${c.url}/ofertas/${o.id}/aceptar`).expect(
        403,
      );
      await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c, { fraccion: { numerador: 3, denominador: 4 } }))
        .expect(409); // Ana tiene 1/2
      await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c, { vendedorId: c.ids.Beto }))
        .expect(400);
      await c.sesiones.Caro.post(`${c.url}/ofertas`)
        .send(oferta(c))
        .expect(403); // Caro no es ninguna de las partes
    });

    it('rechazar, cancelar y aceptar son excluyentes y se resuelven una sola vez', async () => {
      const c = await trio();
      const { body: a } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c))
        .expect(201);
      await c.ana.post(`${c.url}/ofertas/${a.id}/rechazar`).expect(201);
      await c.ana.post(`${c.url}/ofertas/${a.id}/aceptar`).expect(409);
      const { body: b } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c))
        .expect(201);
      await c.sesiones.Caro.post(`${c.url}/ofertas/${b.id}/cancelar`).expect(
        403,
      );
      await c.sesiones.Beto.post(`${c.url}/ofertas/${b.id}/cancelar`).expect(
        201,
      );
      await c.ana.post(`${c.url}/ofertas/${b.id}/aceptar`).expect(409);
      expect(
        (await c.ana.get(`${c.url}/ofertas`).expect(200)).body
          .map((x: { estado: string }) => x.estado)
          .sort(),
      ).toEqual(['CANCELADA', 'RECHAZADA']);
    });

    it('dos aceptaciones simultáneas dejan una sola y un solo pago', async () => {
      const c = await trio();
      const { body: o } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c))
        .expect(201);
      const [a, b] = await Promise.all(
        [1, 2].map(() => c.ana.post(`${c.url}/ofertas/${o.id}/aceptar`)),
      );
      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
      expect((await e.saldos(c))[c.ids.Beto]).toBe(-500 + 100_000);
    });

    it('si el vendedor ya no tiene esa fracción al aceptar, la oferta falla sin cambiar nada', async () => {
      const c = await trio();
      const grande = { fraccion: { numerador: 3, denominador: 8 } }; // Ana tiene 1/2
      const { body: o1 } = await c.sesiones.Beto.post(`${c.url}/ofertas`)
        .send(oferta(c, grande))
        .expect(201);
      const { body: o2 } = await c.sesiones.Caro.post(`${c.url}/ofertas`)
        .send(oferta(c, { ...grande, compradorId: c.ids.Caro }))
        .expect(201);
      await c.ana.post(`${c.url}/ofertas/${o1.id}/aceptar`).expect(201); // Ana queda con 1/8
      await c.ana.post(`${c.url}/ofertas/${o2.id}/aceptar`).expect(409); // ya no puede dar 3/8
      expect((await partesDe(c))[c.ids.Caro]).toEqual({
        numerador: 1,
        denominador: 4,
      });
    });
  });

  describe('informe en PDF', () => {
    it('lo descarga quien participa, como archivo PDF', async () => {
      const c = await trio();
      const res = await c.ana
        .get(`${c.url}/informe`)
        .buffer(true)
        .parse((r, cb) => {
          const trozos: Buffer[] = [];
          r.on('data', (t: Buffer) => trozos.push(t));
          r.on('end', () => cb(null, Buffer.concat(trozos)));
        });
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/pdf/);
      expect(res.headers['content-disposition']).toMatch(
        /^attachment; filename/,
      );
      const pdf = res.body as Buffer;
      expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(pdf.subarray(-16).toString('latin1')).toContain('%%EOF');
      expect(pdf.length).toBeGreaterThan(1500);
    });

    it('exige sesión y que se participe en la casa', async () => {
      const c = await trio();
      await request(e.app.getHttpServer()).get(`${c.url}/informe`).expect(401);
      await (await e.persona('Extraña')).get(`${c.url}/informe`).expect(404);
    });

    it('sirve aunque la casa no tenga movimientos ni partes repartidas', async () => {
      const ana = await e.persona('Ana');
      const { body } = await ana
        .post('/api/bienes')
        .send({ nombre: 'Casa vacía', ciudad: 'Cali' })
        .expect(201);
      await ana.get(`/api/bienes/${body.id}/informe`).expect(200);
    });
  });
});
