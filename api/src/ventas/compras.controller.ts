import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { ZodPipe } from '../comun/zod.pipe.js';
import { ComprasService } from './compras.service.js';

const oferta = z
  .object({
    vendedorId: z.uuid(),
    compradorId: z.uuid(),
    fraccion: z
      .object({
        numerador: z.number().int().positive().max(1_000_000),
        denominador: z.number().int().positive().max(1_000_000),
      })
      .strict()
      .refine(
        (f) => f.numerador <= f.denominador,
        'La fracción no puede ser mayor que el bien entero',
      ),
    precio: z.number().int().positive().max(1_000_000_000_000),
  })
  .strict();

@ApiTags('venta')
@Controller('bienes/:id/ofertas')
@UseGuards(AuthGuard)
export class ComprasController {
  constructor(private readonly compras: ComprasService) {}

  @Post()
  crear(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Body(new ZodPipe(oferta)) d: z.infer<typeof oferta>,
  ) {
    return this.compras.crear(id, yo, d);
  }

  @Get()
  listar(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.compras.listar(id, yo);
  }

  @Post(':ofertaId/aceptar')
  aceptar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('ofertaId', IdValido) ofertaId: string,
  ) {
    return this.compras.aceptar(id, yo, ofertaId);
  }

  @Post(':ofertaId/rechazar')
  rechazar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('ofertaId', IdValido) ofertaId: string,
  ) {
    return this.compras.rechazar(id, yo, ofertaId);
  }

  @Post(':ofertaId/cancelar')
  cancelar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('ofertaId', IdValido) ofertaId: string,
  ) {
    return this.compras.cancelar(id, yo, ofertaId);
  }
}
