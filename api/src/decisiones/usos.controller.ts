import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { UsosService } from './usos.service.js';

@ApiTags('decisiones')
@Controller('bienes/:id/usos')
@UseGuards(AuthGuard)
export class UsosController {
  constructor(private readonly usos: UsosService) {}

  @Get()
  listar(@UsuarioId() yo: string, @Param('id', IdValido) id: string) {
    return this.usos.listar(id, yo);
  }

  @Post(':usoId/liquidar')
  liquidar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('usoId', IdValido) usoId: string,
  ) {
    return this.usos.liquidar(id, yo, usoId);
  }

  @Post(':usoId/terminar')
  terminar(
    @UsuarioId() yo: string,
    @Param('id', IdValido) id: string,
    @Param('usoId', IdValido) usoId: string,
  ) {
    return this.usos.terminar(id, yo, usoId);
  }
}
