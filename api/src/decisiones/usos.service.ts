import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BienesService } from '../bienes/bienes.service.js';
import { fechasDeCobro } from '../dominio/cobros.js';
import { Rol, TipoMovimiento } from '../generated/prisma/client.js';
import { LibroService } from '../libro/libro.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const hoy = () => new Date().toISOString().slice(0, 10);
const dia = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

@Injectable()
export class UsosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bienes: BienesService,
    private readonly libro: LibroService,
  ) {}

  async listar(bienId: string, usuarioId: string) {
    await this.bienes.miembro(bienId, usuarioId);
    const usos = await this.prisma.usoExclusivo.findMany({
      where: { bienId },
      orderBy: { creadoEn: 'desc' },
      include: { ocupante: { select: { nombre: true } } },
    });
    return Promise.all(usos.map((u) => this.vista(u)));
  }

  /**
   * Cobra al ocupante cada mes que falte, hasta hoy. Cada cobro es una renta que el ocupante "cobró" a nombre de todos:
   * le resta el canon y le devuelve su propia parte; a los demás les suma la suya. Repetirlo no cobra dos veces
   * porque cada mes tiene su propia clave de idempotencia.
   */
  async liquidar(bienId: string, usuarioId: string, usoId: string) {
    const uso = await this.deAdministrador(bienId, usuarioId, usoId);
    const fechas = fechasDeCobro(dia(uso.desde)!, dia(uso.hasta), hoy());
    let generados = 0;
    for (const fecha of fechas) {
      const { creado } = await this.libro.registrar(bienId, usuarioId, {
        tipo: 'RENTA',
        concepto: `Uso exclusivo de ${MESES[Number(fecha.slice(5, 7)) - 1]} de ${fecha.slice(0, 4)}`,
        pesos: Number(uso.canon),
        fecha,
        hechoPorId: uso.ocupanteId,
        claveIdempotencia: `uso:${uso.id}:${fecha}`,
      });
      if (creado) generados += 1;
    }
    return { generados };
  }

  async terminar(bienId: string, usuarioId: string, usoId: string) {
    const uso = await this.deAdministrador(bienId, usuarioId, usoId);
    const ahora = hoy();
    if (uso.hasta) throw new ConflictException('Ese uso ya terminó');
    if (dia(uso.desde)! > ahora)
      throw new ConflictException('Ese uso todavía no empieza');
    // La condición `hasta IS NULL` va en el UPDATE: dos personas terminándolo a la vez no se pisan.
    const { count } = await this.prisma.usoExclusivo.updateMany({
      where: { id: usoId, hasta: null },
      data: { hasta: new Date(`${ahora}T00:00:00Z`) },
    });
    if (count === 0) throw new ConflictException('Ese uso ya terminó');
    return this.vista(
      await this.prisma.usoExclusivo.findUniqueOrThrow({
        where: { id: usoId },
        include: { ocupante: { select: { nombre: true } } },
      }),
    );
  }

  private async deAdministrador(
    bienId: string,
    usuarioId: string,
    usoId: string,
  ) {
    const yo = await this.bienes.miembro(bienId, usuarioId);
    if (yo.rol !== Rol.ADMINISTRADOR)
      throw new ForbiddenException('Solo quien administra hace esto');
    const uso = await this.prisma.usoExclusivo.findFirst({
      where: { id: usoId, bienId },
      include: { ocupante: { select: { nombre: true } } },
    });
    if (!uso) throw new NotFoundException('No encontramos ese uso');
    return uso;
  }

  private async vista(u: {
    id: string;
    propuestaId: string;
    ocupanteId: string;
    canon: bigint;
    desde: Date;
    hasta: Date | null;
    bienId: string;
    ocupante: { nombre: string };
  }) {
    const hechos = await this.prisma.movimiento.count({
      where: {
        bienId: u.bienId,
        tipo: TipoMovimiento.RENTA,
        claveIdempotencia: { startsWith: `uso:${u.id}:` },
      },
    });
    const debidos = fechasDeCobro(dia(u.desde)!, dia(u.hasta), hoy()).length;
    return {
      id: u.id,
      propuestaId: u.propuestaId,
      ocupanteId: u.ocupanteId,
      ocupante: u.ocupante.nombre,
      canon: Number(u.canon),
      desde: dia(u.desde),
      hasta: dia(u.hasta),
      cobrosHechos: hechos,
      cobrosPendientes: Math.max(0, debidos - hechos),
    };
  }
}
