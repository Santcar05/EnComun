import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { BienesService } from '../bienes/bienes.service.js';
import { transferir } from '../dominio/transferencias.js';
import { Rol, TipoMovimiento } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const peso = (v: number | bigint) =>
  `$${Math.abs(Number(v)).toLocaleString('es-CO')}`;
const fraccion = (n: number, d: number) => (d === 1 ? String(n) : `${n}/${d}`);
const dia = (f: Date) => f.toISOString().slice(0, 10);
const VERBO = {
  GASTO: 'pagó',
  RENTA: 'cobró',
  PAGO: 'pagó a',
  REVERSO: 'reversó',
} as const;

@Injectable()
export class InformeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
  ) {}

  /** Estado de cuentas de la casa en PDF: partes, saldos, pagos para quedar a paz y los últimos movimientos. */
  async generar(
    bienId: string,
    usuarioId: string,
  ): Promise<{ pdf: Buffer; nombreArchivo: string }> {
    await this.bienes.miembro(bienId, usuarioId);
    const [bien, personas, sumas, movimientos] = await Promise.all([
      this.prisma.bien.findUniqueOrThrow({ where: { id: bienId } }),
      this.prisma.participante.findMany({
        where: { bienId },
        orderBy: { orden: 'asc' },
        include: { participaciones: { where: { hasta: null } } },
      }),
      this.prisma.asiento.groupBy({
        by: ['participanteId'],
        where: { movimiento: { bienId } },
        _sum: { pesos: true },
      }),
      this.prisma.movimiento.findMany({
        where: { bienId },
        orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
        take: 60,
        include: {
          hechoPor: { select: { nombre: true } },
          para: { select: { nombre: true } },
          reversadoPor: { select: { id: true } },
        },
      }),
    ]);

    const saldo = new Map(
      sumas.map((s) => [s.participanteId, s._sum.pesos ?? 0n]),
    );
    const herederos = personas.filter((p) => p.rol !== Rol.ASESOR);
    const nombre = (id: string) =>
      personas.find((p) => p.id === id)?.nombre ?? '';
    const pagos = transferir(
      herederos.map((h) => ({ id: h.id, pesos: saldo.get(h.id) ?? 0n })),
    );

    const doc = new PDFDocument({
      size: 'LETTER',
      margin: 54,
      info: { Title: `Estado de cuentas - ${bien.nombre}`, Author: 'EnComún' },
    });
    const trozos: Buffer[] = [];
    doc.on('data', (t: Buffer) => trozos.push(t));
    const terminado = new Promise<Buffer>((ok) =>
      doc.on('end', () => ok(Buffer.concat(trozos))),
    );

    const titulo = (t: string) => {
      if (doc.y > 650) doc.addPage();
      doc.x = 54; // el cursor se queda en la columna de importes después de cada fila
      doc
        .moveDown(1.2)
        .font('Helvetica-Bold')
        .fontSize(12)
        .text(t.toUpperCase(), 54, doc.y);
      doc
        .moveTo(54, doc.y + 2)
        .lineTo(558, doc.y + 2)
        .lineWidth(0.8)
        .stroke('#1d3c78');
      doc.moveDown(0.6).font('Helvetica').fontSize(10).fillColor('#14213a');
    };
    const fila = (izquierda: string, derecha: string) => {
      if (doc.y > 700) doc.addPage();
      const y = doc.y;
      doc.text(izquierda, 54, y, { width: 360 });
      doc.text(derecha, 420, y, { width: 138, align: 'right' });
      doc.x = 54;
      doc.y = Math.max(doc.y, y + 14);
    };

    doc
      .fillColor('#1d3c78')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('Estado de cuentas');
    doc
      .fillColor('#14213a')
      .font('Helvetica')
      .fontSize(11)
      .text(`${bien.nombre} · ${bien.ciudad}`);
    doc
      .fontSize(9)
      .fillColor('#44526e')
      .text(`Generado el ${dia(new Date())}`)
      .fillColor('#14213a')
      .fontSize(10);

    titulo('Partes y saldos');
    if (herederos.length === 0) doc.text('Todavía no hay herederos.');
    for (const h of herederos) {
      const parte = h.participaciones[0];
      const s = saldo.get(h.id) ?? 0n;
      fila(
        `${h.nombre}  (${parte ? fraccion(parte.numerador, parte.denominador) : 'sin parte'})`,
        s === 0n ? 'A paz' : `${s < 0n ? 'Debe' : 'Le deben'} ${peso(s)}`,
      );
    }

    titulo('Para quedar a paz');
    if (pagos.length === 0) doc.text('Todos están a paz.');
    for (const p of pagos)
      fila(`${nombre(p.de)} le paga a ${nombre(p.a)}`, peso(p.pesos));

    titulo('Últimos movimientos');
    if (movimientos.length === 0) doc.text('El libro está vacío.');
    for (const m of movimientos) {
      const quien =
        m.tipo === TipoMovimiento.PAGO
          ? `${m.hechoPor.nombre} pagó a ${m.para?.nombre ?? ''}`
          : `${m.hechoPor.nombre} ${VERBO[m.tipo]}`;
      const marca = m.reversadoPor ? ' (reversado)' : '';
      fila(`${dia(m.fecha)}  ${m.concepto}${marca} · ${quien}`, peso(m.pesos));
    }

    doc
      .moveDown(1.5)
      .fontSize(8)
      .fillColor('#44526e')
      .text(
        'Documento informativo generado por EnComún a partir del libro de movimientos de la casa. No reemplaza la asesoría de un abogado ni sirve por sí solo como prueba legal.',
        54,
        doc.y,
        { width: 504 },
      );
    doc.end();

    const ascii =
      bien.nombre
        .normalize('NFD')
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .toLowerCase() || 'casa';
    return {
      pdf: await terminado,
      nombreArchivo: `estado-de-cuentas-${ascii}.pdf`,
    };
  }
}
