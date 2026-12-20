import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthGuard, UsuarioId } from '../auth/auth.guard.js';
import { IdValido } from '../comun/id.pipe.js';
import { ZodPipe } from '../comun/zod.pipe.js';
import { Rol } from '../generated/prisma/client.js';
import { BienesService } from './bienes.service.js';

const texto = z.string().trim().min(1).max(80);
const nuevoBien = z.object({ nombre: texto, ciudad: texto });
const nuevoParticipante = z.object({ nombre: texto, rol: z.enum(Rol) });
const entero = z.number().int().positive().max(1_000_000);
const reparto = z.object({
  partes: z
    .array(
      z.object({
        participanteId: z.uuid(),
        numerador: entero,
        denominador: entero,
      }),
    )
    .min(1)
    .max(100),
});
const aceptacion = z.object({ codigo: z.string().min(10).max(100) });

const Id = IdValido;

@ApiTags('bienes')
@Controller('bienes')
@UseGuards(AuthGuard)
export class BienesController {
  constructor(private readonly bienes: BienesService) {}

  @Get()
  listar(@UsuarioId() yo: string) {
    return this.bienes.listar(yo);
  }

  @Post()
  crear(
    @UsuarioId() yo: string,
    @Body(new ZodPipe(nuevoBien)) datos: z.infer<typeof nuevoBien>,
  ) {
    return this.bienes.crear(yo, datos);
  }

  @Get(':id')
  ver(@UsuarioId() yo: string, @Param('id', Id) id: string) {
    return this.bienes.ver(id, yo);
  }

  @Post(':id/participantes')
  agregar(
    @UsuarioId() yo: string,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(nuevoParticipante))
    datos: z.infer<typeof nuevoParticipante>,
  ) {
    return this.bienes.agregar(id, yo, datos);
  }

  @Put(':id/participaciones')
  repartir(
    @UsuarioId() yo: string,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(reparto)) datos: z.infer<typeof reparto>,
  ) {
    return this.bienes.repartir(id, yo, datos.partes);
  }

  @Post(':id/participantes/:participanteId/invitacion')
  invitar(
    @UsuarioId() yo: string,
    @Param('id', Id) id: string,
    @Param('participanteId', Id) participanteId: string,
  ) {
    return this.bienes.invitar(id, yo, participanteId);
  }
}

@ApiTags('invitaciones')
@Controller('invitaciones')
@UseGuards(AuthGuard)
export class InvitacionesController {
  constructor(private readonly bienes: BienesService) {}

  @Post('aceptar')
  aceptar(
    @UsuarioId() yo: string,
    @Body(new ZodPipe(aceptacion)) datos: z.infer<typeof aceptacion>,
  ) {
    return this.bienes.aceptar(yo, datos.codigo);
  }
}
