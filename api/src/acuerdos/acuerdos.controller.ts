import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { ZodPipe } from '../comun/zod.pipe.js';
import { AcuerdosService } from './acuerdos.service.js';

const hoyUtc = () => new Date().toISOString().slice(0, 10);

const nuevoAcuerdo = z
  .object({
    deudorId: z.uuid(),
    acreedorId: z.uuid(),
    pesos: z.number().int().positive().max(1_000_000_000_000),
    cuotas: z.number().int().min(1).max(60),
    primerVencimiento: z.iso
      .date()
      .refine(
        (f) => f >= hoyUtc(),
        'El primer vencimiento no puede estar en el pasado',
      ),
  })
  .strict();

@ApiTags('acuerdos')
@Controller('bienes/:id/acuerdos')
@UseGuards(AuthGuard)
export class AcuerdosController {
  constructor(private readonly acuerdos: AcuerdosService) {}

  @Post()
  crear(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Body(new ZodPipe(nuevoAcuerdo)) datos: z.infer<typeof nuevoAcuerdo>,
  ) {
    return this.acuerdos.crear(id, yo, datos);
  }

  @Get()
  listar(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.acuerdos.listar(id, yo);
  }

  @Post(':acuerdoId/aceptar')
  aceptar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('acuerdoId', IdValido) acuerdoId: string,
  ) {
    return this.acuerdos.aceptar(id, yo, acuerdoId);
  }

  @Post(':acuerdoId/cancelar')
  cancelar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('acuerdoId', IdValido) acuerdoId: string,
  ) {
    return this.acuerdos.cancelar(id, yo, acuerdoId);
  }
}
