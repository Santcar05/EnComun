import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { InformeService } from './informe.service.js';

@ApiTags('informe')
@Controller('bienes/:id/informe')
@UseGuards(AuthGuard)
export class InformeController {
  constructor(private readonly informe: InformeService) {}

  @Get()
  async descargar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Res() res: Response,
  ) {
    const { pdf, nombreArchivo } = await this.informe.generar(id, yo);
    res
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${nombreArchivo}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      })
      .send(pdf);
  }
}
