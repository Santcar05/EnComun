import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BienesService } from '../bienes/bienes.service.js';
import {
  EstadoDisputa,
  Prisma,
  Rol,
  TipoMovimiento,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const vista = {
  id: true,
  movimientoId: true,
  estado: true,
  motivo: true,
  resolucion: true,
  abiertaPorId: true,
} as const;

@Injectable()
export class DisputasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
  ) {}

  /** Quien discrepa de un movimiento lo deja asentado; no cambia el libro, pero queda a la vista de todos. */
  async abrir(
    bienId: string,
    usuarioId: string,
    movimientoId: string,
    motivo: string,
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol === Rol.ASESOR)
      throw new ForbiddenException('Los asesores solo consultan');
    const mov = await this.prisma.movimiento.findFirst({
      where: { id: movimientoId, bienId },
      select: { tipo: true },
    });
    if (!mov) throw new NotFoundException('No encontramos ese movimiento');
    if (mov.tipo === TipoMovimiento.REVERSO)
      throw new ConflictException(
        'Un reverso no se disputa: disputa el movimiento original',
      );
    try {
      return await this.prisma.disputa.create({
        data: { movimientoId, abiertaPorId: yo.id, motivo },
        select: vista,
      });
    } catch (error) {
      // Índice único parcial en la base: una sola disputa abierta por persona y movimiento.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Ya tienes una disputa abierta sobre ese movimiento',
        );
      }
      throw error;
    }
  }

  async resolver(
    bienId: string,
    usuarioId: string,
    disputaId: string,
    resolucion: string,
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol !== Rol.ADMINISTRADOR)
      throw new ForbiddenException('Solo quien administra resuelve disputas');
    await this.existe(bienId, disputaId);
    return this.cerrar(disputaId, EstadoDisputa.RESUELTA, resolucion);
  }

  async retirar(bienId: string, usuarioId: string, disputaId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const d = await this.existe(bienId, disputaId);
    if (d.abiertaPorId !== yo.id)
      throw new ForbiddenException('Solo quien la abrió puede retirarla');
    return this.cerrar(disputaId, EstadoDisputa.RETIRADA, null);
  }

  private async existe(bienId: string, disputaId: string) {
    const d = await this.prisma.disputa.findFirst({
      where: { id: disputaId, movimiento: { bienId } },
      select: { abiertaPorId: true },
    });
    if (!d) throw new NotFoundException('No encontramos esa disputa');
    return d;
  }

  /** La condición `estado = ABIERTA` va en el UPDATE: si dos personas la cierran a la vez, solo una lo logra. */
  private async cerrar(
    disputaId: string,
    estado: EstadoDisputa,
    resolucion: string | null,
  ) {
    const { count } = await this.prisma.disputa.updateMany({
      where: { id: disputaId, estado: EstadoDisputa.ABIERTA },
      data: { estado, resolucion, cerradaEn: new Date() },
    });
    if (count === 0) throw new ConflictException('Esa disputa ya está cerrada');
    return this.prisma.disputa.findUniqueOrThrow({
      where: { id: disputaId },
      select: vista,
    });
  }
}
