import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BienesService } from '../bienes/bienes.service.js';
import { planDeCuotas } from '../dominio/cuotas.js';
import { EstadoAcuerdo, Rol } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type NuevoAcuerdo = {
  deudorId: string;
  acreedorId: string;
  pesos: number;
  cuotas: number;
  primerVencimiento: string;
};

const incluir = {
  cuotas: {
    orderBy: { numero: 'asc' },
    include: { pago: { select: { reversadoPor: { select: { id: true } } } } },
  },
} as const;

type AcuerdoConCuotas = Awaited<ReturnType<AcuerdosService['cargar']>>;

@Injectable()
export class AcuerdosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
  ) {}

  /** Lo propone el deudor (o quien administra). Nace PROPUESTO: no vale hasta que el acreedor lo acepta. */
  async crear(bienId: string, usuarioId: string, d: NuevoAcuerdo) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol === Rol.ASESOR)
      throw new ForbiddenException('Los asesores solo consultan');
    if (yo.rol !== Rol.ADMINISTRADOR && yo.id !== d.deudorId) {
      throw new ForbiddenException(
        'Solo el deudor o quien administra puede proponer el acuerdo',
      );
    }
    const personas = await this.prisma.participante.count({
      where: {
        bienId,
        id: { in: [d.deudorId, d.acreedorId] },
        rol: { not: Rol.ASESOR },
      },
    });
    if (d.deudorId === d.acreedorId || personas !== 2) {
      throw new BadRequestException(
        'El deudor y el acreedor deben ser dos herederos distintos de esta casa',
      );
    }

    const pesos = BigInt(d.pesos);
    const { _sum } = await this.prisma.asiento.aggregate({
      where: { participanteId: d.deudorId, movimiento: { bienId } },
      _sum: { pesos: true },
    });
    const deuda = -(_sum.pesos ?? 0n);
    if (pesos > deuda)
      throw new ConflictException(
        'El acuerdo supera lo que esa persona debe hoy',
      );

    let plan;
    try {
      plan = planDeCuotas(pesos, d.cuotas, d.primerVencimiento);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
    const creado = await this.prisma.acuerdoPago.create({
      data: {
        bienId,
        deudorId: d.deudorId,
        acreedorId: d.acreedorId,
        creadoPorId: yo.id,
        pesos,
        cuotas: {
          create: plan.map((c) => ({
            numero: c.numero,
            vence: new Date(`${c.vence}T00:00:00Z`),
            pesos: c.pesos,
          })),
        },
      },
      include: incluir,
    });
    return this.presentar(creado);
  }

  /** Solo el acreedor acepta: nadie puede comprometer a otro a recibir pagos en cuotas. */
  async aceptar(bienId: string, usuarioId: string, acuerdoId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const a = await this.buscar(bienId, acuerdoId);
    if (a.estado !== EstadoAcuerdo.PROPUESTO)
      throw new ConflictException('Ese acuerdo ya no está propuesto');
    if (a.acreedorId !== yo.id)
      throw new ForbiddenException('Solo el acreedor acepta el acuerdo');
    return this.cambiar(acuerdoId, [EstadoAcuerdo.PROPUESTO], {
      estado: EstadoAcuerdo.VIGENTE,
      aceptadoEn: new Date(),
    });
  }

  async cancelar(bienId: string, usuarioId: string, acuerdoId: string) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    const a = await this.buscar(bienId, acuerdoId);
    if (yo.rol !== Rol.ADMINISTRADOR && a.creadoPorId !== yo.id) {
      throw new ForbiddenException(
        'Solo quien lo propuso o quien administra puede cancelarlo',
      );
    }
    if (a.estado === EstadoAcuerdo.CANCELADO)
      throw new ConflictException('Ese acuerdo ya está cancelado');
    return this.cambiar(
      acuerdoId,
      [EstadoAcuerdo.PROPUESTO, EstadoAcuerdo.VIGENTE],
      { estado: EstadoAcuerdo.CANCELADO },
    );
  }

  async listar(bienId: string, usuarioId: string) {
    await this.bienes.miembro(bienId, usuarioId);
    const filas = await this.prisma.acuerdoPago.findMany({
      where: { bienId },
      orderBy: { creadoEn: 'desc' },
      include: incluir,
    });
    return filas.map((a) => this.presentar(a));
  }

  private async buscar(bienId: string, acuerdoId: string) {
    const a = await this.prisma.acuerdoPago.findFirst({
      where: { id: acuerdoId, bienId },
    });
    if (!a) throw new NotFoundException('No encontramos ese acuerdo');
    return a;
  }

  /** La condición sobre el estado va en el UPDATE para que dos cambios simultáneos no se pisen. */
  private async cambiar(
    acuerdoId: string,
    desde: EstadoAcuerdo[],
    data: { estado: EstadoAcuerdo; aceptadoEn?: Date },
  ) {
    const { count } = await this.prisma.acuerdoPago.updateMany({
      where: { id: acuerdoId, estado: { in: desde } },
      data,
    });
    if (count === 0)
      throw new ConflictException(
        'Ese acuerdo cambió mientras tanto; revísalo e inténtalo de nuevo',
      );
    return this.presentar(await this.cargar(acuerdoId));
  }

  private cargar(acuerdoId: string) {
    return this.prisma.acuerdoPago.findUniqueOrThrow({
      where: { id: acuerdoId },
      include: incluir,
    });
  }

  /**
   * El estado de cada cuota y la situación del acuerdo se calculan al leer, no se guardan:
   * así no pueden quedar desactualizados si un pago se reversa o si pasa el tiempo.
   */
  private presentar(a: AcuerdoConCuotas) {
    const hoy = new Date().toISOString().slice(0, 10);
    const cuotas = a.cuotas.map((c) => {
      const vence = c.vence.toISOString().slice(0, 10);
      const pagada =
        c.pagoId !== null && c.pago !== null && c.pago.reversadoPor === null;
      return {
        id: c.id,
        numero: c.numero,
        vence,
        pesos: Number(c.pesos),
        estado: pagada ? 'PAGADA' : vence < hoy ? 'VENCIDA' : 'PENDIENTE',
      } as const;
    });
    const situacion =
      a.estado === EstadoAcuerdo.CANCELADO
        ? 'CANCELADO'
        : a.estado === EstadoAcuerdo.PROPUESTO
          ? 'PROPUESTO'
          : cuotas.every((c) => c.estado === 'PAGADA')
            ? 'CUMPLIDO'
            : cuotas.some((c) => c.estado === 'VENCIDA')
              ? 'INCUMPLIDO'
              : 'AL_DIA';
    return {
      id: a.id,
      deudorId: a.deudorId,
      acreedorId: a.acreedorId,
      creadoPorId: a.creadoPorId,
      pesos: Number(a.pesos),
      estado: a.estado,
      situacion,
      cuotas,
    };
  }
}
