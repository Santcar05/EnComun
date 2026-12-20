import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sumanUno } from '../dominio/fracciones.js';
import { Prisma, Rol } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type Parte = {
  participanteId: string;
  numerador: number;
  denominador: number;
};

const SIETE_DIAS = 7 * 24 * 60 * 60 * 1000;
const huella = (codigo: string) =>
  createHash('sha256').update(codigo).digest('hex');

@Injectable()
export class BienesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Toda ruta de un bien pasa por aquí. A un extraño se le responde 404 para no revelar que existe. */
  private async miembro(bienId: string, usuarioId: string) {
    const yo = await this.prisma.participante.findUnique({
      where: { bienId_usuarioId: { bienId, usuarioId } },
    });
    if (!yo) throw new NotFoundException('No encontramos ese bien');
    return yo;
  }

  private async administrador(
    bienId: string,
    usuarioId: string,
  ): Promise<void> {
    const yo = await this.miembro(bienId, usuarioId);
    if (yo.rol !== Rol.ADMINISTRADOR)
      throw new ForbiddenException('Solo quien administra puede hacer esto');
  }

  listar(usuarioId: string) {
    return this.prisma.bien.findMany({
      where: { participantes: { some: { usuarioId } } },
      select: { id: true, nombre: true, ciudad: true },
      orderBy: { creadoEn: 'asc' },
    });
  }

  async crear(usuarioId: string, datos: { nombre: string; ciudad: string }) {
    const usuario = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
    });
    const bien = await this.prisma.bien.create({
      data: {
        ...datos,
        participantes: {
          create: {
            usuarioId,
            nombre: usuario.nombre,
            rol: Rol.ADMINISTRADOR,
            orden: 1,
          },
        },
      },
    });
    return this.ver(bien.id, usuarioId);
  }

  async ver(bienId: string, usuarioId: string) {
    const yo = await this.miembro(bienId, usuarioId);
    const bien = await this.prisma.bien.findUniqueOrThrow({
      where: { id: bienId },
      include: {
        participantes: {
          orderBy: { orden: 'asc' },
          include: { participaciones: { where: { hasta: null } } },
        },
      },
    });
    return {
      id: bien.id,
      nombre: bien.nombre,
      ciudad: bien.ciudad,
      miRol: yo.rol,
      participantes: bien.participantes.map((p) => {
        const actual = p.participaciones[0];
        return {
          id: p.id,
          nombre: p.nombre,
          rol: p.rol,
          conCuenta: p.usuarioId !== null,
          soyYo: p.id === yo.id,
          parte: actual
            ? { numerador: actual.numerador, denominador: actual.denominador }
            : null,
        };
      }),
    };
  }

  async agregar(
    bienId: string,
    usuarioId: string,
    datos: { nombre: string; rol: Rol },
  ) {
    await this.administrador(bienId, usuarioId);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, bienId);
      const { _max } = await tx.participante.aggregate({
        where: { bienId },
        _max: { orden: true },
      });
      return tx.participante.create({
        data: { bienId, ...datos, orden: (_max.orden ?? 0) + 1 },
        select: { id: true, nombre: true, rol: true },
      });
    });
  }

  async repartir(bienId: string, usuarioId: string, partes: Parte[]) {
    await this.administrador(bienId, usuarioId);
    const ids = partes.map((p) => p.participanteId);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('Hay una persona repetida en el reparto');
    if (!sumanUno(partes))
      throw new BadRequestException('Las partes deben sumar exactamente 1');

    await this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, bienId);
      const validos = await tx.participante.count({
        where: { id: { in: ids }, bienId, rol: { not: Rol.ASESOR } },
      });
      if (validos !== ids.length)
        throw new BadRequestException(
          'Solo pueden tener parte las personas de este bien que no son asesoras',
        );
      const ahora = new Date();
      await tx.participacion.updateMany({
        where: { hasta: null, participante: { bienId } },
        data: { hasta: ahora },
      });
      await tx.participacion.createMany({
        data: partes.map((p) => ({ ...p, desde: ahora })),
      });
    });
    return this.ver(bienId, usuarioId);
  }

  async invitar(bienId: string, usuarioId: string, participanteId: string) {
    await this.administrador(bienId, usuarioId);
    const codigo = randomBytes(24).toString('base64url');
    const vence = new Date(Date.now() + SIETE_DIAS);
    const { count } = await this.prisma.participante.updateMany({
      where: { id: participanteId, bienId, usuarioId: null },
      data: { hashInvitacion: huella(codigo), invitacionVence: vence },
    });
    if (count === 0)
      throw new NotFoundException('Esa persona no existe o ya tiene cuenta');
    // El código solo se entrega aquí; en la base queda su huella.
    return { codigo, vence };
  }

  async aceptar(usuarioId: string, codigo: string) {
    const where = {
      hashInvitacion: huella(codigo),
      usuarioId: null,
      invitacionVence: { gt: new Date() },
    };
    const invitado = await this.prisma.participante.findFirst({
      where,
      select: { bienId: true },
    });
    if (!invitado)
      throw new NotFoundException(
        'La invitación no existe, venció o ya se usó',
      );
    try {
      // La condición se repite al escribir: si dos personas aceptan a la vez, solo una lo logra.
      const { count } = await this.prisma.participante.updateMany({
        where,
        data: { usuarioId, hashInvitacion: null, invitacionVence: null },
      });
      if (count === 0)
        throw new NotFoundException(
          'La invitación no existe, venció o ya se usó',
        );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya participas en ese bien');
      }
      throw error;
    }
    return { bienId: invitado.bienId };
  }

  /** Bloquea el bien mientras dure la transacción para que dos cambios no se pisen. */
  private async bloquear(
    tx: Prisma.TransactionClient,
    bienId: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT id FROM bienes WHERE id = ${bienId}::uuid FOR UPDATE`;
  }
}
