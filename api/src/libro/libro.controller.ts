import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { ZodPipe } from '../comun/zod.pipe.js';
import { LibroService } from './libro.service.js';

const hoyUtc = () => new Date().toISOString().slice(0, 10);

const comun = {
  concepto: z.string().trim().min(1).max(120),
  // Pesos enteros: el servidor nunca recibe decimales de dinero.
  pesos: z.number().int().positive().max(1_000_000_000_000),
  fecha: z.iso
    .date()
    .refine((f) => f <= hoyUtc(), 'La fecha no puede ser futura'),
  hechoPorId: z.uuid(),
  claveIdempotencia: z.uuid(),
};
// Gastos y rentas no llevan destinatario; un pago siempre lo lleva. .strict() rechaza campos que sobren.
const nuevoMovimiento = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.enum(['GASTO', 'RENTA']), ...comun }).strict(),
  z
    .object({
      tipo: z.literal('PAGO'),
      ...comun,
      paraId: z.uuid(),
      cuotaId: z.uuid().optional(),
    })
    .strict()
    .refine((p) => p.paraId !== p.hechoPorId, 'Nadie se paga a sí mismo'),
]);
const reverso = z.object({ motivo: z.string().trim().min(1).max(200) });

const CINCO_MB = 5 * 1024 * 1024;

@ApiTags('libro')
@Controller('bienes/:id')
@UseGuards(AuthGuard)
export class LibroController {
  constructor(private readonly libro: LibroService) {}

  @Post('movimientos')
  async registrar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Body(new ZodPipe(nuevoMovimiento)) datos: z.infer<typeof nuevoMovimiento>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { movimiento, creado } = await this.libro.registrar(id, yo, datos);
    // 201 si se creó; 200 si era una repetición de una solicitud ya atendida.
    res.status(creado ? HttpStatus.CREATED : HttpStatus.OK);
    return movimiento;
  }

  @Get('movimientos')
  listar(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.libro.listar(id, yo);
  }

  @Get('transferencias')
  transferencias(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.libro.transferencias(id, yo);
  }

  @Get('saldos')
  saldos(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.libro.saldos(id, yo);
  }

  @Post('movimientos/:movimientoId/reverso')
  reversar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('movimientoId', IdValido) movimientoId: string,
    @Body(new ZodPipe(reverso)) datos: z.infer<typeof reverso>,
  ) {
    return this.libro.reversar(id, yo, movimientoId, datos.motivo);
  }

  @Post('movimientos/:movimientoId/soportes')
  @UseInterceptors(
    FileInterceptor('archivo', { limits: { fileSize: CINCO_MB, files: 1 } }),
  )
  subir(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('movimientoId', IdValido) movimientoId: string,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ) {
    return this.libro.subirSoporte(id, yo, movimientoId, archivo);
  }

  @Get('soportes/:soporteId')
  async descargar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('soporteId', IdValido) soporteId: string,
    @Res() res: Response,
  ) {
    const s = await this.libro.soporte(id, yo, soporteId);
    res
      .set({
        'Content-Type': s.tipo,
        // Siempre como descarga y sin que el navegador adivine el tipo: un archivo subido nunca se ejecuta en la página.
        'Content-Disposition': `attachment; filename="soporte"; filename*=UTF-8''${encodeURIComponent(s.nombre)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      })
      .send(Buffer.from(s.contenido));
  }
}
