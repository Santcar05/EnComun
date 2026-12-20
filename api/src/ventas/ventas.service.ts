import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { BienesService } from '../bienes/bienes.service.js';
import { VotacionesService } from '../decisiones/votaciones.service.js';
import { liquidarVenta } from '../dominio/venta.js';
import { Prisma, Rol, TipoPropuesta } from '../generated/prisma/client.js';
import { LibroService } from '../libro/libro.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type DatosVenta = {
  propuestaId: string;
  recibeId: string;
  precio: number;
  gastosVenta: number;
  fecha: string;
};

@Injectable()
export class VentasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
    private readonly libro: LibroService,
    private readonly votaciones: VotacionesService,
  ) {}

  /** Qué le tocaría a cada heredero con ese precio y esos gastos. No escribe nada. */
  async simular(
    bienId: string,
    usuarioId: string,
    precio: number,
    gastosVenta: number,
  ) {
    await this.bienes.miembro(bienId, usuarioId);
    const herederos = await this.herederosConSaldo(bienId);
    try {
      const r = liquidarVenta(
        BigInt(precio),
        BigInt(gastosVenta),
        herederos.map((h) => ({ ...h, saldo: h.saldo })),
      );
      return {
        precio,
        gastosVenta,
        totalNeto: precio - gastosVenta,
        herederos: r.map((x, i) => ({
          participanteId: x.id,
          nombre: herederos[i].nombre,
          parte: Number(x.parte),
          saldo: Number(x.saldo),
          neto: Number(x.neto),
          debeAlCerrar: x.debeAlCerrar,
        })),
      };
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  /**
   * Registra la venta en el libro: una renta por el precio y, si hay, un gasto por los gastos de venta, ambos a nombre de
   * quien recibe el dinero. Después los saldos reflejan lo que cada uno debe recibir, y el panel "Para quedar a paz" propone los pagos.
   */
  async registrar(bienId: string, usuarioId: string, d: DatosVenta) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol !== Rol.ADMINISTRADOR)
      throw new ForbiddenException('Solo quien administra registra la venta');

    const { tipo, estado } = await this.votaciones.estadoDe(
      bienId,
      d.propuestaId,
    );
    if (tipo !== TipoPropuesta.VENDER)
      throw new ConflictException('Esa propuesta no es de venta');
    if (estado !== 'APROBADA')
      throw new ConflictException(
        'La venta todavía no está aprobada por los herederos',
      );
    if (await this.prisma.venta.findUnique({ where: { bienId } }))
      throw new ConflictException('Este bien ya se vendió');

    const recibe = await this.prisma.participante.findFirst({
      where: { id: d.recibeId, bienId, rol: { not: Rol.ASESOR } },
    });
    if (!recibe)
      throw new BadRequestException(
        'Quien recibe el dinero debe ser un heredero de esta casa',
      );
    await this.simular(bienId, usuarioId, d.precio, d.gastosVenta); // valida precio, gastos y saldos antes de escribir

    // Cada paso es idempotente: si algo falla a la mitad, repetir la solicitud lo completa sin duplicar.
    await this.libro.registrar(bienId, usuarioId, {
      tipo: 'RENTA',
      concepto: 'Venta del bien',
      pesos: d.precio,
      fecha: d.fecha,
      hechoPorId: d.recibeId,
      claveIdempotencia: `venta:${d.propuestaId}:precio`,
    });
    if (d.gastosVenta > 0) {
      await this.libro.registrar(bienId, usuarioId, {
        tipo: 'GASTO',
        concepto: 'Gastos de la venta',
        pesos: d.gastosVenta,
        fecha: d.fecha,
        hechoPorId: d.recibeId,
        claveIdempotencia: `venta:${d.propuestaId}:gastos`,
      });
    }
    try {
      const v = await this.prisma.venta.create({
        data: {
          bienId,
          propuestaId: d.propuestaId,
          recibeId: d.recibeId,
          precio: BigInt(d.precio),
          gastos: BigInt(d.gastosVenta),
          fecha: new Date(`${d.fecha}T00:00:00Z`),
          registradaPorId: yo.id,
        },
      });
      return this.vista(v);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Este bien ya se vendió');
      }
      throw error;
    }
  }

  async ver(bienId: string, usuarioId: string) {
    await this.bienes.miembro(bienId, usuarioId);
    const v = await this.prisma.venta.findUnique({ where: { bienId } });
    return { venta: v ? this.vista(v) : null };
  }

  private async herederosConSaldo(bienId: string) {
    const [vigentes, sumas] = await Promise.all([
      this.prisma.participacion.findMany({
        where: { hasta: null, participante: { bienId } },
        include: { participante: { select: { nombre: true, orden: true } } },
        orderBy: { participante: { orden: 'asc' } },
      }),
      this.prisma.asiento.groupBy({
        by: ['participanteId'],
        where: { movimiento: { bienId } },
        _sum: { pesos: true },
      }),
    ]);
    if (vigentes.length === 0)
      throw new ConflictException('Primero reparte las partes de la casa');
    const saldo = new Map(
      sumas.map((s) => [s.participanteId, s._sum.pesos ?? 0n]),
    );
    return vigentes.map((v) => ({
      id: v.participanteId,
      nombre: v.participante.nombre,
      numerador: v.numerador,
      denominador: v.denominador,
      orden: v.participante.orden,
      saldo: saldo.get(v.participanteId) ?? 0n,
    }));
  }

  private vista(v: {
    id: string;
    propuestaId: string;
    recibeId: string;
    precio: bigint;
    gastos: bigint;
    fecha: Date;
  }) {
    return {
      id: v.id,
      propuestaId: v.propuestaId,
      recibeId: v.recibeId,
      precio: Number(v.precio),
      gastosVenta: Number(v.gastos),
      fecha: v.fecha.toISOString().slice(0, 10),
    };
  }
}
