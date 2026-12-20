import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { ZodPipe } from '../comun/zod.pipe.js';
import { DisputasService } from './disputas.service.js';

const motivo = z.object({ motivo: z.string().trim().min(1).max(300) });
const resolucion = z.object({ resolucion: z.string().trim().min(1).max(300) });

@ApiTags('disputas')
@Controller('bienes/:id')
@UseGuards(AuthGuard)
export class DisputasController {
  constructor(private readonly disputas: DisputasService) {}

  @Post('movimientos/:movimientoId/disputas')
  abrir(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('movimientoId', IdValido) movimientoId: string,
    @Body(new ZodPipe(motivo)) datos: z.infer<typeof motivo>,
  ) {
    return this.disputas.abrir(id, yo, movimientoId, datos.motivo);
  }

  @Post('disputas/:disputaId/resolver')
  resolver(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('disputaId', IdValido) disputaId: string,
    @Body(new ZodPipe(resolucion)) datos: z.infer<typeof resolucion>,
  ) {
    return this.disputas.resolver(id, yo, disputaId, datos.resolucion);
  }

  @Post('disputas/:disputaId/retirar')
  retirar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('disputaId', IdValido) disputaId: string,
  ) {
    return this.disputas.retirar(id, yo, disputaId);
  }
}
