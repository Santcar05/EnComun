import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { ZodPipe } from '../comun/zod.pipe.js';
import { VentasService } from './ventas.service.js';

const hoyUtc = () => new Date().toISOString().slice(0, 10);
const pesos = z.number().int().positive().max(1_000_000_000_000);
const gastos = z.number().int().min(0).max(1_000_000_000_000);

const simulacion = z.object({ precio: pesos, gastosVenta: gastos }).strict();
const venta = z
  .object({
    propuestaId: z.uuid(),
    recibeId: z.uuid(),
    precio: pesos,
    gastosVenta: gastos,
    fecha: z.iso
      .date()
      .refine((f) => f <= hoyUtc(), 'La fecha no puede ser futura'),
  })
  .strict()
  .refine(
    (v) => v.gastosVenta <= v.precio,
    'Los gastos de venta no pueden superar el precio',
  );

@ApiTags('venta')
@Controller('bienes/:id/ventas')
@UseGuards(AuthGuard)
export class VentasController {
  constructor(private readonly ventas: VentasService) {}

  @Post('simulacion')
  simular(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Body(new ZodPipe(simulacion)) d: z.infer<typeof simulacion>,
  ) {
    return this.ventas.simular(id, yo, d.precio, d.gastosVenta);
  }

  @Post()
  registrar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Body(new ZodPipe(venta)) d: z.infer<typeof venta>,
  ) {
    return this.ventas.registrar(id, yo, d);
  }

  @Get()
  ver(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.ventas.ver(id, yo);
  }
}
