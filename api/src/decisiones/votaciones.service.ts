import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BienesService } from '../bienes/bienes.service.js';
import {
  decidir,
  type Mayoria,
  type Papeleta,
  type VotoTipo,
} from '../dominio/votacion.js';
import { Prisma, Rol, TipoPropuesta } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type NuevaPropuesta = {
  tipo: TipoPropuesta;
  titulo: string;
  descripcion?: string;
  mayoria: Mayoria;
  cierra: string;
  uso?: { ocupanteId: string; canonMensual: number; desde: string };
};

const incluir = {
  pesos: {
    include: { participante: { select: { nombre: true, orden: true } } },
    orderBy: { participante: { orden: 'asc' } },
  },
  votos: true,
  uso: { select: { id: true } },
} satisfies Prisma.PropuestaInclude;
type PropuestaCompleta = Prisma.PropuestaGetPayload<{
  include: typeof incluir;
}>;

const hoy = () => new Date().toISOString().slice(0, 10);

@Injectable()
export class VotacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
  ) {}

  /** Abre una votación. Las partes de cada heredero se congelan en ese momento: el reparto puede cambiar después sin alterarla. */
  async crear(
    bienId: string,
    usuarioId: string,
    d: NuevaPropuesta,
    ahora = hoy(),
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol === Rol.ASESOR)
      throw new ForbiddenException('Los asesores solo consultan');
    if (d.cierra < ahora)
      throw new BadRequestException('El plazo no puede estar en el pasado');

    const id = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bienes WHERE id = ${bienId}::uuid FOR UPDATE`;
      const vigentes = await tx.participacion.findMany({
        where: { hasta: null, participante: { bienId } },
      });
      if (vigentes.length === 0)
        throw new ConflictException('Primero reparte las partes de la casa');
      if (
        d.uso &&
        !vigentes.some((v) => v.participanteId === d.uso!.ocupanteId)
      ) {
        throw new BadRequestException(
          'Quien ocupa debe ser un heredero con parte en esta casa',
        );
      }
      const creada = await tx.propuesta.create({
        data: {
          bienId,
          tipo: d.tipo,
          titulo: d.titulo,
          descripcion: d.descripcion,
          mayoria: d.mayoria,
          cierra: new Date(`${d.cierra}T00:00:00Z`),
          creadaPorId: yo.id,
          usoOcupanteId: d.uso?.ocupanteId,
          usoCanon: d.uso ? BigInt(d.uso.canonMensual) : undefined,
          usoDesde: d.uso ? new Date(`${d.uso.desde}T00:00:00Z`) : undefined,
          pesos: {
            create: vigentes.map((v) => ({
              participanteId: v.participanteId,
              numerador: v.numerador,
              denominador: v.denominador,
            })),
          },
        },
      });
      return creada.id;
    });
    return this.vista(await this.cargar(id), yo.id, ahora);
  }

  async listar(bienId: string, usuarioId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const filas = await this.prisma.propuesta.findMany({
      where: { bienId },
      orderBy: { creadaEn: 'desc' },
      take: 100,
      include: incluir,
    });
    return filas.map((p) => this.vista(p, yo.id));
  }

  async votar(
    bienId: string,
    usuarioId: string,
    propuestaId: string,
    voto: VotoTipo,
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    await this.prisma.$transaction(async (tx) => {
      // Votar y decidir se turnan por bien: nadie puede colar un voto después de que la votación se cerró.
      await tx.$queryRaw`SELECT id FROM bienes WHERE id = ${bienId}::uuid FOR UPDATE`;
      const p = await tx.propuesta.findFirst({
        where: { id: propuestaId, bienId },
        include: incluir,
      });
      if (!p) throw new NotFoundException('No encontramos esa propuesta');
      if (!p.pesos.some((w) => w.participanteId === yo.id)) {
        throw new ForbiddenException(
          'Solo votan quienes tenían parte cuando se abrió la propuesta',
        );
      }
      if (this.vista(p, yo.id).estado !== 'ABIERTA')
        throw new ConflictException('Esa votación ya está cerrada');
      await tx.votoPropuesta.upsert({
        where: {
          propuestaId_participanteId: { propuestaId, participanteId: yo.id },
        },
        create: { propuestaId, participanteId: yo.id, voto },
        update: { voto, emitidoEn: new Date() },
      });
    });
    return this.vista(await this.cargar(propuestaId), yo.id);
  }

  /** Convierte en uso exclusivo una propuesta aprobada. Solo quien administra, y una sola vez. */
  async aplicar(bienId: string, usuarioId: string, propuestaId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol !== Rol.ADMINISTRADOR)
      throw new ForbiddenException('Solo quien administra aplica una decisión');
    const p = await this.prisma.propuesta.findFirst({
      where: { id: propuestaId, bienId },
      include: incluir,
    });
    if (!p) throw new NotFoundException('No encontramos esa propuesta');
    if (p.tipo !== TipoPropuesta.USO_EXCLUSIVO)
      throw new ConflictException(
        'Solo las propuestas de uso exclusivo se aplican',
      );
    if (this.vista(p, yo.id).estado !== 'APROBADA')
      throw new ConflictException('La propuesta todavía no está aprobada');
    try {
      const uso = await this.prisma.usoExclusivo.create({
        data: {
          bienId,
          propuestaId,
          ocupanteId: p.usoOcupanteId!,
          canon: p.usoCanon!,
          desde: p.usoDesde!,
        },
      });
      return {
        id: uso.id,
        propuestaId,
        ocupanteId: uso.ocupanteId,
        canon: Number(uso.canon),
        desde: uso.desde.toISOString().slice(0, 10),
        hasta: null,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Esa propuesta ya se aplicó');
      }
      throw error;
    }
  }

  /** Lo que otros módulos necesitan saber de una propuesta: de qué tipo es y cómo va. */
  async estadoDe(bienId: string, propuestaId: string) {
    const p = await this.prisma.propuesta.findFirst({ where: { id: propuestaId, bienId }, include: incluir });
    if (!p) throw new NotFoundException('No encontramos esa propuesta');
    return { tipo: p.tipo, estado: this.vista(p, '').estado };
  }

  private cargar(id: string) {
    return this.prisma.propuesta.findUniqueOrThrow({
      where: { id },
      include: incluir,
    });
  }

  /**
   * El resultado no se guarda: se calcula con los votos y el plazo. Si una propuesta ya se decidió
   * (aprobada o rechazada) sigue así aunque pase el plazo; si no, al vencer queda "vencida".
   */
  private vista(p: PropuestaCompleta, yoId: string, ahora = hoy()) {
    const votoDe = new Map(p.votos.map((v) => [v.participanteId, v.voto]));
    const papeletas: Papeleta[] = p.pesos.map((w) => ({
      voto: votoDe.get(w.participanteId) ?? null,
      peso: { numerador: w.numerador, denominador: w.denominador },
    }));
    const { conteo, decision } = decidir(papeletas, p.mayoria);
    const estado =
      decision !== 'ABIERTA'
        ? decision
        : p.cierra.toISOString().slice(0, 10) < ahora
          ? 'VENCIDA'
          : 'ABIERTA';
    return {
      id: p.id,
      tipo: p.tipo,
      titulo: p.titulo,
      descripcion: p.descripcion,
      mayoria: p.mayoria,
      cierra: p.cierra.toISOString().slice(0, 10),
      creadaPorId: p.creadaPorId,
      estado,
      conteo,
      miVoto: votoDe.get(yoId) ?? null,
      papeletas: p.pesos.map((w, i) => ({
        participanteId: w.participanteId,
        nombre: w.participante.nombre,
        peso: papeletas[i].peso,
        voto: papeletas[i].voto,
      })),
      uso: p.usoOcupanteId
        ? {
            ocupanteId: p.usoOcupanteId,
            canonMensual: Number(p.usoCanon),
            desde: p.usoDesde!.toISOString().slice(0, 10),
            aplicadoId: p.uso?.id ?? null,
          }
        : null,
    };
  }
}
