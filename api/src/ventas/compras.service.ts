import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BienesService } from '../bienes/bienes.service.js';
import {
  type Fraccion,
  menorOIgual,
  restar,
  sumanUno,
  sumar,
} from '../dominio/fracciones.js';
import { EstadoOferta, Rol } from '../generated/prisma/client.js';
import { LibroService } from '../libro/libro.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type NuevaOferta = {
  vendedorId: string;
  compradorId: string;
  fraccion: Fraccion;
  precio: number;
};

/** Para que las partes sigan siendo manejables, no se aceptan fracciones con denominadores enormes. */
const MAX_DENOMINADOR = 1_000_000;

@Injectable()
export class ComprasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
    private readonly libro: LibroService,
  ) {}

  /** La propone el comprador, el vendedor o quien administra. Aún no cambia nada: el vendedor tiene que aceptar. */
  async crear(bienId: string, usuarioId: string, d: NuevaOferta) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol === Rol.ASESOR)
      throw new ForbiddenException('Los asesores solo consultan');
    if (
      yo.id !== d.vendedorId &&
      yo.id !== d.compradorId &&
      yo.rol !== Rol.ADMINISTRADOR
    ) {
      throw new ForbiddenException(
        'Solo el comprador, el vendedor o quien administra puede proponer la compra',
      );
    }
    if (d.vendedorId === d.compradorId)
      throw new BadRequestException('Nadie se compra a sí mismo');
    const personas = await this.prisma.participante.count({
      where: {
        bienId,
        id: { in: [d.vendedorId, d.compradorId] },
        rol: { not: Rol.ASESOR },
      },
    });
    if (personas !== 2)
      throw new BadRequestException(
        'El vendedor y el comprador deben ser herederos de esta casa',
      );

    const tiene = await this.parteDe(this.prisma, bienId, d.vendedorId);
    if (!menorOIgual(d.fraccion, tiene))
      throw new ConflictException(
        'El vendedor no tiene tanta parte para vender',
      );

    const o = await this.prisma.ofertaParte.create({
      data: {
        bienId,
        vendedorId: d.vendedorId,
        compradorId: d.compradorId,
        numerador: d.fraccion.numerador,
        denominador: d.fraccion.denominador,
        precio: BigInt(d.precio),
        creadaPorId: yo.id,
      },
    });
    return this.vista(o);
  }

  async listar(bienId: string, usuarioId: string) {
    await this.bienes.miembro(bienId, usuarioId);
    const filas = await this.prisma.ofertaParte.findMany({
      where: { bienId },
      orderBy: { creadaEn: 'desc' },
      take: 100,
    });
    return filas.map((o) => this.vista(o));
  }

  /**
   * Solo el vendedor acepta. En una sola transacción, con el bien bloqueado: se vuelve a comprobar que aún tiene esa parte,
   * se cierran las partes vigentes, se crean las nuevas y se registra el pago del comprador al vendedor.
   */
  async aceptar(bienId: string, usuarioId: string, ofertaId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const previa = await this.buscar(bienId, ofertaId);
    if (previa.vendedorId !== yo.id)
      throw new ForbiddenException('Solo el vendedor puede aceptar la oferta');

    const resultado = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bienes WHERE id = ${bienId}::uuid FOR UPDATE`;
      const { count } = await tx.ofertaParte.updateMany({
        where: { id: ofertaId, estado: EstadoOferta.PROPUESTA },
        data: { estado: EstadoOferta.ACEPTADA, resueltaEn: new Date() },
      });
      if (count === 0)
        throw new ConflictException('Esa oferta ya fue resuelta');

      const vigentes = await tx.participacion.findMany({
        where: { hasta: null, participante: { bienId } },
      });
      const partes = new Map<string, Fraccion>(
        vigentes.map((v) => [
          v.participanteId,
          { numerador: v.numerador, denominador: v.denominador },
        ]),
      );
      const fraccion = {
        numerador: previa.numerador,
        denominador: previa.denominador,
      };
      const tiene = partes.get(previa.vendedorId);
      if (!tiene || !menorOIgual(fraccion, tiene))
        throw new ConflictException('El vendedor ya no tiene tanta parte');

      partes.set(previa.vendedorId, restar(tiene, fraccion));
      partes.set(
        previa.compradorId,
        sumar(
          partes.get(previa.compradorId) ?? { numerador: 0, denominador: 1 },
          fraccion,
        ),
      );
      const nuevas = [...partes].filter(([, f]) => f.numerador > 0);
      if (!sumanUno(nuevas.map(([, f]) => f)))
        throw new ConflictException('Las partes resultantes no suman 1');
      if (nuevas.some(([, f]) => f.denominador > MAX_DENOMINADOR)) {
        throw new ConflictException(
          'Las partes resultantes serían demasiado complejas; prueba con otra fracción',
        );
      }

      const ahora = new Date();
      await tx.participacion.updateMany({
        where: { hasta: null, participante: { bienId } },
        data: { hasta: ahora },
      });
      await tx.participacion.createMany({
        data: nuevas.map(([participanteId, f]) => ({
          participanteId,
          numerador: f.numerador,
          denominador: f.denominador,
          desde: ahora,
        })),
      });
      await this.libro.registrarPago(tx, bienId, yo.id, previa.precio, ahora, {
        tipo: 'PAGO',
        concepto: 'Compra de una parte del bien',
        pesos: Number(previa.precio),
        fecha: ahora.toISOString().slice(0, 10),
        hechoPorId: previa.compradorId,
        paraId: previa.vendedorId,
        claveIdempotencia: `oferta:${ofertaId}`,
      });
      return tx.ofertaParte.findUniqueOrThrow({ where: { id: ofertaId } });
    });
    return this.vista(resultado);
  }

  async rechazar(bienId: string, usuarioId: string, ofertaId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const o = await this.buscar(bienId, ofertaId);
    if (o.vendedorId !== yo.id)
      throw new ForbiddenException('Solo el vendedor puede rechazar la oferta');
    return this.cerrar(ofertaId, EstadoOferta.RECHAZADA);
  }

  async cancelar(bienId: string, usuarioId: string, ofertaId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const o = await this.buscar(bienId, ofertaId);
    if (o.creadaPorId !== yo.id && yo.rol !== Rol.ADMINISTRADOR)
      throw new ForbiddenException(
        'Solo quien la propuso o quien administra puede cancelarla',
      );
    return this.cerrar(ofertaId, EstadoOferta.CANCELADA);
  }

  /** La condición sobre el estado va en el UPDATE: dos resoluciones simultáneas no se pisan. */
  private async cerrar(ofertaId: string, estado: EstadoOferta) {
    const { count } = await this.prisma.ofertaParte.updateMany({
      where: { id: ofertaId, estado: EstadoOferta.PROPUESTA },
      data: { estado, resueltaEn: new Date() },
    });
    if (count === 0) throw new ConflictException('Esa oferta ya fue resuelta');
    return this.vista(
      await this.prisma.ofertaParte.findUniqueOrThrow({
        where: { id: ofertaId },
      }),
    );
  }

  private async buscar(bienId: string, ofertaId: string) {
    const o = await this.prisma.ofertaParte.findFirst({
      where: { id: ofertaId, bienId },
    });
    if (!o) throw new NotFoundException('No encontramos esa oferta');
    return o;
  }

  private async parteDe(
    db: Pick<PrismaService, 'participacion'>,
    bienId: string,
    participanteId: string,
  ): Promise<Fraccion> {
    const p = await db.participacion.findFirst({
      where: { participanteId, hasta: null, participante: { bienId } },
    });
    return p
      ? { numerador: p.numerador, denominador: p.denominador }
      : { numerador: 0, denominador: 1 };
  }

  private vista(o: {
    id: string;
    vendedorId: string;
    compradorId: string;
    numerador: number;
    denominador: number;
    precio: bigint;
    estado: EstadoOferta;
    creadaPorId: string;
  }) {
    return {
      id: o.id,
      vendedorId: o.vendedorId,
      compradorId: o.compradorId,
      fraccion: { numerador: o.numerador, denominador: o.denominador },
      precio: Number(o.precio),
      estado: o.estado,
      creadaPorId: o.creadaPorId,
    };
  }
}
