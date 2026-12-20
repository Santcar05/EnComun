import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { ZodPipe } from '../comun/zod.pipe.js';
import { TipoPropuesta, TipoVoto } from '../generated/prisma/client.js';
import { VotacionesService } from './votaciones.service.js';

const hoyUtc = () => new Date().toISOString().slice(0, 10);

const nuevaPropuesta = z
  .object({
    tipo: z.enum(TipoPropuesta),
    titulo: z.string().trim().min(1).max(120),
    descripcion: z.string().trim().max(1000).optional(),
    mayoria: z.enum(['SIMPLE', 'DOS_TERCIOS', 'UNANIMIDAD']),
    cierra: z.iso
      .date()
      .refine((f) => f >= hoyUtc(), 'El plazo no puede estar en el pasado'),
    uso: z
      .object({
        ocupanteId: z.uuid(),
        canonMensual: z.number().int().positive().max(1_000_000_000_000),
        desde: z.iso.date(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (p) => (p.tipo === 'USO_EXCLUSIVO') === (p.uso !== undefined),
    'Solo las propuestas de uso exclusivo llevan los datos del uso',
  );
const voto = z.object({ voto: z.enum(TipoVoto) }).strict();

@ApiTags('decisiones')
@Controller('bienes/:id/propuestas')
@UseGuards(AuthGuard)
export class VotacionesController {
  constructor(private readonly votaciones: VotacionesService) {}

  @Post()
  crear(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Body(new ZodPipe(nuevaPropuesta)) datos: z.infer<typeof nuevaPropuesta>,
  ) {
    return this.votaciones.crear(id, yo, datos);
  }

  @Get()
  listar(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.votaciones.listar(id, yo);
  }

  @Post(':propuestaId/voto')
  votar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('propuestaId', IdValido) propuestaId: string,
    @Body(new ZodPipe(voto)) datos: z.infer<typeof voto>,
  ) {
    return this.votaciones.votar(id, yo, propuestaId, datos.voto);
  }

  @Post(':propuestaId/aplicar')
  aplicar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('propuestaId', IdValido) propuestaId: string,
  ) {
    return this.votaciones.aplicar(id, yo, propuestaId);
  }
}
