import { randomUUID } from 'node:crypto';
import { Entorno } from './ayudas.js';

describe('Pagos, disputas y acuerdos', () => {
  const e = new Entorno();
  beforeAll(() => e.arrancar(), 180_000);
  afterAll(() => e.parar());

  /** Casa de dos mitades donde Ana pagó $1.000 y por eso Beto le debe $500. */
  async function conDeuda() {
    const c = await e.casa([
      ['Ana', 1, 2],
      ['Beto', 1, 2],
    ]);
    const { body: gasto } = await c.ana
      .post(`${c.url}/movimientos`)
      .send(e.movimiento(c))
      .expect(201);
    return { c, gasto: gasto.id as string };
  }

  describe('pagos y transferencias', () => {
    it('propone el pago que deja a todos a paz y, al hacerlo, desaparece', async () => {
      const { c } = await conDeuda();
      const { body } = await c.ana.get(`${c.url}/transferencias`).expect(200);
      expect(body).toEqual([{ de: c.ids.Beto, a: c.ids.Ana, pesos: 500 }]);

      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 500))
        .expect(201);
      expect(await e.saldos(c)).toEqual({ [c.ids.Ana]: 0, [c.ids.Beto]: 0 });
      expect(
        (await c.ana.get(`${c.url}/transferencias`).expect(200)).body,
      ).toEqual([]);
    });

    it('un pago parcial deja lo que falta', async () => {
      const { c } = await conDeuda();
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 200))
        .expect(201);
      expect((await c.ana.get(`${c.url}/transferencias`)).body).toEqual([
        { de: c.ids.Beto, a: c.ids.Ana, pesos: 300 },
      ]);
    });

    it('no admite pagarse a uno mismo, pagarle a un asesor ni pagar por otro sin administrar', async () => {
      const { c } = await conDeuda();
      const { body: asesor } = await c.ana
        .post(`${c.url}/participantes`)
        .send({ nombre: 'Abogada', rol: 'ASESOR' })
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Beto', 100))
        .expect(400);
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 100, { paraId: asesor.id }))
        .expect(400);
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Ana', 'Beto', 100))
        .expect(403);
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.movimiento(c, { tipo: 'PAGO', hechoPorId: c.ids.Beto }))
        .expect(400); // sin destinatario
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.movimiento(c, { hechoPorId: c.ids.Beto, paraId: c.ids.Ana }))
        .expect(400); // un gasto no lleva destinatario
    });

    it('repetir el mismo pago no lo duplica y un reverso lo deshace', async () => {
      const { c } = await conDeuda();
      const cuerpo = e.pago(c, 'Beto', 'Ana', 500);
      const { body: p } = await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(cuerpo)
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(cuerpo)
        .expect(200);
      expect((await e.saldos(c))[c.ids.Beto]).toBe(0);
      await c.sesiones.Beto.post(`${c.url}/movimientos/${p.id}/reverso`)
        .send({ motivo: 'No llegó la transferencia' })
        .expect(201);
      expect((await e.saldos(c))[c.ids.Beto]).toBe(-500);
    });

    it('la base impide un pago sin destinatario', async () => {
      const { c } = await conDeuda();
      await expect(
        e.prisma.$executeRawUnsafe(
          `INSERT INTO movimientos (id, bien_id, tipo, pesos, hecho_por_id, registrado_por_id, fecha, concepto, clave_idempotencia)
           VALUES (gen_random_uuid(), '${c.id}', 'PAGO', 10, '${c.ids.Ana}', '${c.ids.Ana}', now(), 'x', 'sin-destino')`,
        ),
      ).rejects.toThrow(/movimientos_destinatario/);
    });
  });

  describe('disputas', () => {
    it('quien discrepa la abre, queda a la vista y quien administra la resuelve', async () => {
      const { c, gasto } = await conDeuda();
      const { body: d } = await c.sesiones.Beto.post(
        `${c.url}/movimientos/${gasto}/disputas`,
      )
        .send({ motivo: 'El predial fue de $800' })
        .expect(201);
      expect(d.estado).toBe('ABIERTA');

      const lista = (await c.ana.get(`${c.url}/movimientos`).expect(200))
        .body as Array<{
        id: string;
        disputas: Array<{ estado: string; motivo: string }>;
      }>;
      expect(lista.find((m) => m.id === gasto)?.disputas).toMatchObject([
        { estado: 'ABIERTA', motivo: 'El predial fue de $800' },
      ]);

      await c.sesiones.Beto.post(`${c.url}/disputas/${d.id}/resolver`)
        .send({ resolucion: 'Yo mismo' })
        .expect(403); // solo quien administra
      await c.ana
        .post(`${c.url}/disputas/${randomUUID()}/resolver`)
        .send({ resolucion: 'x' })
        .expect(404);
      const { body: resuelta } = await c.ana
        .post(`${c.url}/disputas/${d.id}/resolver`)
        .send({ resolucion: 'Se corrigió con un reverso' })
        .expect(201);
      expect(resuelta).toMatchObject({
        estado: 'RESUELTA',
        resolucion: 'Se corrigió con un reverso',
      });
      await c.ana
        .post(`${c.url}/disputas/${d.id}/resolver`)
        .send({ resolucion: 'otra vez' })
        .expect(409);
    });

    it('no se puede abrir dos veces la misma, ni sobre un reverso, ni siendo asesor o extraño', async () => {
      const { c, gasto } = await conDeuda();
      const { body: asesor } = await c.ana
        .post(`${c.url}/participantes`)
        .send({ nombre: 'Abogada', rol: 'ASESOR' })
        .expect(201);
      const { body: inv } = await c.ana
        .post(`${c.url}/participantes/${asesor.id}/invitacion`)
        .expect(201);
      const abogada = await e.persona('Abogada');
      await abogada
        .post('/api/invitaciones/aceptar')
        .send({ codigo: inv.codigo })
        .expect(201);

      await c.sesiones.Beto.post(`${c.url}/movimientos/${gasto}/disputas`)
        .send({ motivo: 'Primera' })
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/movimientos/${gasto}/disputas`)
        .send({ motivo: 'Segunda' })
        .expect(409);
      await abogada
        .post(`${c.url}/movimientos/${gasto}/disputas`)
        .send({ motivo: 'Opino' })
        .expect(403);
      await (
        await e.persona('Extraña')
      )
        .post(`${c.url}/movimientos/${gasto}/disputas`)
        .send({ motivo: 'Hola' })
        .expect(404);
      await c.sesiones.Beto.post(`${c.url}/movimientos/${gasto}/disputas`)
        .send({ motivo: '' })
        .expect(400);

      const { body: reverso } = await c.ana
        .post(`${c.url}/movimientos/${gasto}/reverso`)
        .send({ motivo: 'Corregir' })
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/movimientos/${reverso.id}/disputas`)
        .send({ motivo: 'No' })
        .expect(409);
    });

    it('quien la abrió puede retirarla y nadie más', async () => {
      const { c, gasto } = await conDeuda();
      const { body: d } = await c.sesiones.Beto.post(
        `${c.url}/movimientos/${gasto}/disputas`,
      )
        .send({ motivo: 'Dudas' })
        .expect(201);
      await c.ana.post(`${c.url}/disputas/${d.id}/retirar`).expect(403);
      const { body } = await c.sesiones.Beto.post(
        `${c.url}/disputas/${d.id}/retirar`,
      ).expect(201);
      expect(body.estado).toBe('RETIRADA');
      await c.sesiones.Beto.post(`${c.url}/movimientos/${gasto}/disputas`)
        .send({ motivo: 'Nueva duda' })
        .expect(201); // ya no hay una abierta
    });
  });

  describe('acuerdos de pago', () => {
    const propuesta = (
      c: { ids: Record<string, string> },
      extra: Record<string, unknown> = {},
    ) => ({
      deudorId: c.ids.Beto,
      acreedorId: c.ids.Ana,
      pesos: 500,
      cuotas: 2,
      primerVencimiento: e.enDias(10),
      ...extra,
    });

    it('el deudor propone, el acreedor acepta y el plan reparte exacto', async () => {
      const { c } = await conDeuda();
      const { body: a } = await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { cuotas: 3 }))
        .expect(201);
      expect(a.estado).toBe('PROPUESTO');
      expect(a.cuotas.map((q: { pesos: number }) => q.pesos)).toEqual([
        167, 167, 166,
      ]);
      await c.sesiones.Beto.post(`${c.url}/acuerdos/${a.id}/aceptar`).expect(
        403,
      ); // no puede aceptar su propia propuesta
      const { body: vigente } = await c.ana
        .post(`${c.url}/acuerdos/${a.id}/aceptar`)
        .expect(201);
      expect(vigente.estado).toBe('VIGENTE');
      expect(vigente.situacion).toBe('AL_DIA');
      await c.ana.post(`${c.url}/acuerdos/${a.id}/aceptar`).expect(409);
    });

    it('no admite acuerdos por más de lo que se debe, entre la misma persona, con fechas pasadas o por otros', async () => {
      const { c } = await conDeuda();
      await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { pesos: 502 }))
        .expect(409); // solo debe 500
      await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { acreedorId: c.ids.Beto }))
        .expect(400);
      await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { primerVencimiento: e.enDias(-1) }))
        .expect(400);
      await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { cuotas: 0 }))
        .expect(400);
      await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { pesos: 1, cuotas: 2 }))
        .expect(400);
      await c.ana.post(`${c.url}/acuerdos`).send(propuesta(c)).expect(201); // quien administra sí puede proponer por otro
      await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { deudorId: c.ids.Ana, acreedorId: c.ids.Beto }))
        .expect(403);
    });

    it('una cuota se paga con un PAGO exacto y vuelve a pendiente si ese pago se reversa', async () => {
      const { c } = await conDeuda();
      const { body: a } = await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c))
        .expect(201);
      await c.ana.post(`${c.url}/acuerdos/${a.id}/aceptar`).expect(201);
      const [q1, q2] = a.cuotas as Array<{ id: string }>;

      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 100, { cuotaId: q1.id }))
        .expect(409); // no es el valor
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Ana', 'Beto', 250, { cuotaId: q1.id }))
        .expect(403);
      const { body: p1 } = await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 250, { cuotaId: q1.id }))
        .expect(201);
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 250, { cuotaId: q1.id }))
        .expect(409); // ya está paga

      const leer = async () =>
        (
          (await c.ana.get(`${c.url}/acuerdos`).expect(200)).body as Array<{
            cuotas: Array<{ estado: string }>;
            situacion: string;
          }>
        )[0];
      expect((await leer()).cuotas.map((q) => q.estado)).toEqual([
        'PAGADA',
        'PENDIENTE',
      ]);

      await c.sesiones.Beto.post(`${c.url}/movimientos/${p1.id}/reverso`)
        .send({ motivo: 'Rebotó' })
        .expect(201);
      expect((await leer()).cuotas.map((q) => q.estado)).toEqual([
        'PENDIENTE',
        'PENDIENTE',
      ]);

      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 250, { cuotaId: q1.id }))
        .expect(201); // se puede volver a pagar
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 250, { cuotaId: q2.id }))
        .expect(201);
      const final = await leer();
      expect(final.cuotas.map((q) => q.estado)).toEqual(['PAGADA', 'PAGADA']);
      expect(final.situacion).toBe('CUMPLIDO');
    });

    it('una cuota vencida sin pagar deja el acuerdo incumplido', async () => {
      const { c } = await conDeuda();
      const { body: a } = await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c))
        .expect(201);
      await c.ana.post(`${c.url}/acuerdos/${a.id}/aceptar`).expect(201);
      await e.prisma.$executeRawUnsafe(
        `UPDATE cuotas SET vence = '2020-01-01' WHERE acuerdo_id = '${a.id}' AND numero = 1`,
      );
      const [acuerdo] = (await c.ana.get(`${c.url}/acuerdos`).expect(200)).body;
      expect(acuerdo.situacion).toBe('INCUMPLIDO');
      expect(acuerdo.cuotas[0].estado).toBe('VENCIDA');
    });

    it('un acuerdo cancelado no recibe pagos de cuotas y solo cancela quien administra o lo propuso', async () => {
      const { c } = await conDeuda();
      const { body: a } = await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c))
        .expect(201);
      await c.ana.post(`${c.url}/acuerdos/${a.id}/aceptar`).expect(201);
      const { body: otro } = await c.sesiones.Beto.post(`${c.url}/acuerdos`)
        .send(propuesta(c, { pesos: 100 }))
        .expect(201);
      await (
        await e.persona('Extraña')
      )
        .post(`${c.url}/acuerdos/${otro.id}/cancelar`)
        .expect(404);
      const { body: cancelado } = await c.ana
        .post(`${c.url}/acuerdos/${a.id}/cancelar`)
        .expect(201);
      expect(cancelado.estado).toBe('CANCELADO');
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 250, { cuotaId: a.cuotas[0].id }))
        .expect(409);
      await c.ana.post(`${c.url}/acuerdos/${a.id}/cancelar`).expect(409);
    });

    it('un identificador de cuota que no existe se rechaza', async () => {
      const { c } = await conDeuda();
      await c.sesiones.Beto.post(`${c.url}/movimientos`)
        .send(e.pago(c, 'Beto', 'Ana', 250, { cuotaId: randomUUID() }))
        .expect(404);
    });
  });
});
