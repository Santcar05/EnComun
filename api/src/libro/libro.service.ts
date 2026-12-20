import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BienesService } from '../bienes/bienes.service.js';
import { repartir } from '../dominio/reparto.js';
import { Prisma, Rol, TipoMovimiento } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type NuevoMovimiento = {
  tipo: 'GASTO' | 'RENTA';
  concepto: string;
  pesos: number;
  fecha: string;
  hechoPorId: string;
  claveIdempotencia: string;
};

const MAX_SOPORTES = 5;

/** Reconoce el tipo por los primeros bytes. Lo que diga el cliente (extensión o Content-Type) no cuenta. */
export function tipoPorContenido(
  b: Buffer,
): 'application/pdf' | 'image/png' | 'image/jpeg' | null {
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (
    b
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'image/png';
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return 'image/jpeg';
  return null;
}

export function limpiarNombre(original: string): string {
  const base = original.split(/[\\/]/).pop() ?? '';
  const prohibidos = '"<>:*?|';
  const sinRaros = base
    .split('')
    .filter((c) => c.charCodeAt(0) > 31 && !prohibidos.includes(c))
    .join('');
  const limpio = sinRaros.replace(/^\.+/, '').trim().slice(0, 120);
  return limpio || 'soporte';
}

@Injectable()
export class LibroService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
  ) {}

  /** Una persona solo anota lo suyo; quien administra puede anotar por cualquiera. Los asesores no anotan. */
  private async quienAnota(
    bienId: string,
    usuarioId: string,
    hechoPorId: string,
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol === Rol.ASESOR)
      throw new ForbiddenException('Los asesores solo consultan');
    if (hechoPorId !== yo.id && yo.rol !== Rol.ADMINISTRADOR) {
      throw new ForbiddenException(
        'Solo quien administra puede anotar a nombre de otra persona',
      );
    }
    return yo;
  }

  async registrar(bienId: string, usuarioId: string, d: NuevoMovimiento) {
    const yo = await this.quienAnota(bienId, usuarioId, d.hechoPorId);
    const pesos = BigInt(d.pesos);
    const fecha = new Date(`${d.fecha}T00:00:00Z`);

    return this.prisma.$transaction(async (tx) => {
      // Un solo registro a la vez por bien: así las solicitudes repetidas se turnan y la segunda ve la primera.
      await tx.$queryRaw`SELECT id FROM bienes WHERE id = ${bienId}::uuid FOR UPDATE`;

      const previo = await tx.movimiento.findUnique({
        where: {
          bienId_claveIdempotencia: {
            bienId,
            claveIdempotencia: d.claveIdempotencia,
          },
        },
      });
      if (previo) {
        const igual =
          previo.tipo === d.tipo &&
          previo.pesos === pesos &&
          previo.hechoPorId === d.hechoPorId &&
          previo.concepto === d.concepto &&
          previo.fecha.getTime() === fecha.getTime();
        if (!igual)
          throw new ConflictException('Esa clave ya se usó con otros datos');
        return { movimiento: this.resumir(previo), creado: false };
      }

      const quien = await tx.participante.findFirst({
        where: { id: d.hechoPorId, bienId, rol: { not: Rol.ASESOR } },
      });
      if (!quien)
        throw new BadRequestException(
          'Esa persona no participa en este bien o es asesora',
        );

      const vigentes = await tx.participacion.findMany({
        where: { hasta: null, participante: { bienId } },
        include: { participante: { select: { orden: true } } },
      });
      if (vigentes.length === 0)
        throw new ConflictException('Primero reparte las partes de la casa');
      const partes = repartir(
        pesos,
        vigentes.map((v) => ({
          id: v.participanteId,
          numerador: v.numerador,
          denominador: v.denominador,
          orden: v.participante.orden,
        })),
      );

      // Gasto: quien pagó pone el total y cada parte se descuenta. Renta: quien cobró debe el total y cada parte se acredita.
      const signo = d.tipo === 'GASTO' ? 1n : -1n;
      const delta = new Map<string, bigint>(
        [...partes].map(([id, v]) => [id, -signo * v]),
      );
      delta.set(d.hechoPorId, (delta.get(d.hechoPorId) ?? 0n) + signo * pesos);

      const mov = await tx.movimiento.create({
        data: {
          bienId,
          tipo: d.tipo,
          pesos,
          hechoPorId: d.hechoPorId,
          registradoPorId: yo.id,
          fecha,
          concepto: d.concepto,
          claveIdempotencia: d.claveIdempotencia,
          asientos: {
            create: [...delta].map(([participanteId, p]) => ({
              participanteId,
              pesos: p,
            })),
          },
        },
      });
      return { movimiento: this.resumir(mov), creado: true };
    });
  }

  async reversar(
    bienId: string,
    usuarioId: string,
    movimientoId: string,
    motivo: string,
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const original = await this.prisma.movimiento.findFirst({
      where: { id: movimientoId, bienId },
      include: { asientos: true },
    });
    if (!original) throw new NotFoundException('No encontramos ese movimiento');
    if (original.tipo === TipoMovimiento.REVERSO)
      throw new ConflictException('Un reverso no se puede reversar');
    if (yo.rol !== Rol.ADMINISTRADOR && original.registradoPorId !== yo.id) {
      throw new ForbiddenException(
        'Solo quien lo anotó o quien administra puede reversarlo',
      );
    }
    try {
      const reverso = await this.prisma.movimiento.create({
        data: {
          bienId,
          tipo: TipoMovimiento.REVERSO,
          pesos: original.pesos,
          hechoPorId: original.hechoPorId,
          registradoPorId: yo.id,
          fecha: new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`),
          concepto: `Reverso: ${motivo}`,
          reversaDeId: original.id,
          claveIdempotencia: `reverso:${original.id}`,
          asientos: {
            create: original.asientos.map((a) => ({
              participanteId: a.participanteId,
              pesos: -a.pesos,
            })),
          },
        },
      });
      return this.resumir(reverso);
    } catch (error) {
      // reversaDeId es único: si dos personas reversan a la vez, solo una lo logra.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ese movimiento ya fue reversado');
      }
      throw error;
    }
  }

  async listar(bienId: string, usuarioId: string) {
    await this.bienes.miembro(bienId, usuarioId);
    const filas = await this.prisma.movimiento.findMany({
      where: { bienId },
      orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
      take: 200,
      include: {
        hechoPor: { select: { nombre: true } },
        registradoPor: { select: { nombre: true } },
        reversadoPor: { select: { id: true } },
        soportes: {
          select: { id: true, nombre: true, tipo: true, tamano: true },
          orderBy: { creadoEn: 'asc' },
        },
      },
    });
    return filas.map((m) => ({
      ...this.resumir(m),
      hechoPor: m.hechoPor.nombre,
      registradoPor: m.registradoPor.nombre,
      registradoPorId: m.registradoPorId,
      estado:
        m.tipo === TipoMovimiento.REVERSO
          ? 'reverso'
          : m.reversadoPor
            ? 'reversado'
            : 'vigente',
      soportes: m.soportes,
    }));
  }

  async saldos(bienId: string, usuarioId: string) {
    await this.bienes.miembro(bienId, usuarioId);
    const [personas, sumas] = await Promise.all([
      this.prisma.participante.findMany({
        where: { bienId, rol: { not: Rol.ASESOR } },
        select: { id: true },
        orderBy: { orden: 'asc' },
      }),
      this.prisma.asiento.groupBy({
        by: ['participanteId'],
        where: { movimiento: { bienId } },
        _sum: { pesos: true },
      }),
    ]);
    const porPersona = new Map(
      sumas.map((s) => [s.participanteId, s._sum.pesos ?? 0n]),
    );
    return personas.map((p) => ({
      participanteId: p.id,
      pesos: Number(porPersona.get(p.id) ?? 0n),
    }));
  }

  async subirSoporte(
    bienId: string,
    usuarioId: string,
    movimientoId: string,
    archivo: Express.Multer.File | undefined,
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const mov = await this.prisma.movimiento.findFirst({
      where: { id: movimientoId, bienId },
      select: { registradoPorId: true },
    });
    if (!mov) throw new NotFoundException('No encontramos ese movimiento');
    if (yo.rol !== Rol.ADMINISTRADOR && mov.registradoPorId !== yo.id) {
      throw new ForbiddenException(
        'Solo quien lo anotó o quien administra puede adjuntar soportes',
      );
    }
    if (!archivo)
      throw new BadRequestException('Falta el archivo (campo "archivo")');
    const tipo = tipoPorContenido(archivo.buffer);
    if (!tipo) throw new BadRequestException('Solo se aceptan PDF, PNG o JPG');
    if (
      (await this.prisma.soporte.count({ where: { movimientoId } })) >=
      MAX_SOPORTES
    ) {
      throw new ConflictException(
        `Un movimiento admite hasta ${MAX_SOPORTES} soportes`,
      );
    }
    return this.prisma.soporte.create({
      data: {
        movimientoId,
        nombre: limpiarNombre(archivo.originalname),
        tipo,
        tamano: archivo.size,
        contenido: Uint8Array.from(archivo.buffer),
      },
      select: { id: true, nombre: true, tipo: true, tamano: true },
    });
  }

  async soporte(bienId: string, usuarioId: string, soporteId: string) {
    await this.bienes.miembro(bienId, usuarioId);
    const s = await this.prisma.soporte.findFirst({
      where: { id: soporteId, movimiento: { bienId } },
    });
    if (!s) throw new NotFoundException('No encontramos ese soporte');
    return s;
  }

  private resumir(m: {
    id: string;
    tipo: TipoMovimiento;
    pesos: bigint;
    fecha: Date;
    concepto: string;
    hechoPorId: string;
  }) {
    return {
      id: m.id,
      tipo: m.tipo,
      pesos: Number(m.pesos),
      fecha: m.fecha.toISOString().slice(0, 10),
      concepto: m.concepto,
      hechoPorId: m.hechoPorId,
    };
  }
}
