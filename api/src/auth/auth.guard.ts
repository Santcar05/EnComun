import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

type Autenticada = Request & { usuarioId: string };

export const leerSesion = (cookie = ''): string | undefined =>
  /(?:^|;\s*)sesion=([^;]+)/.exec(cookie)?.[1];

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const peticion = contexto.switchToHttp().getRequest<Autenticada>();
    const token = leerSesion(peticion.headers.cookie);
    if (!token) throw new UnauthorizedException();
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      peticion.usuarioId = sub;
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}

export const UsuarioId = createParamDecorator(
  (_: unknown, contexto: ExecutionContext) =>
    contexto.switchToHttp().getRequest<Autenticada>().usuarioId,
);
