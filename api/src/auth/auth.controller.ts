import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { ZodPipe } from '../comun/zod.pipe.js';
import { loadEnv } from '../config/env.js';
import { AuthGuard, UsuarioId } from './auth.guard.js';
import { AuthService, type Cuenta } from './auth.service.js';

const correo = z.string().trim().toLowerCase().pipe(z.email().max(200));
const registro = z.object({
  correo,
  nombre: z.string().trim().min(1).max(80),
  clave: z.string().min(10).max(200),
});
const ingreso = z.object({ correo, clave: z.string().min(1).max(200) });

const DOCE_HORAS = 12 * 60 * 60 * 1000;

@ApiTags('acceso')
@Controller('auth')
export class AuthController {
  private readonly segura = loadEnv().COOKIE_SEGURA;

  constructor(private readonly auth: AuthService) {}

  @Post('registro')
  @UseGuards(ThrottlerGuard)
  async registrar(
    @Body(new ZodPipe(registro)) datos: z.infer<typeof registro>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.abrir(await this.auth.registrar(datos), res);
  }

  @Post('entrar')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async entrar(
    @Body(new ZodPipe(ingreso)) datos: z.infer<typeof ingreso>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.abrir(await this.auth.entrar(datos.correo, datos.clave), res);
  }

  @Post('salir')
  @HttpCode(204)
  salir(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie('sesion', { path: '/api' });
  }

  @Get('yo')
  @UseGuards(AuthGuard)
  yo(@UsuarioId() id: string) {
    return this.auth.cuenta(id);
  }

  private async abrir(cuenta: Cuenta, res: Response): Promise<Cuenta> {
    res.cookie('sesion', await this.auth.firmar(cuenta), {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.segura,
      path: '/api',
      maxAge: DOCE_HORAS,
    });
    return cuenta;
  }
}
