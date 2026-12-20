import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { cifrarClave, claveCorrecta } from './clave.js';

export type Cuenta = { id: string; correo: string; nombre: string };

@Injectable()
export class AuthService {
  // Se compara contra esto cuando el correo no existe, para que tarde lo mismo que una clave equivocada.
  private readonly señuelo = cifrarClave('señuelo');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async registrar(datos: {
    correo: string;
    nombre: string;
    clave: string;
  }): Promise<Cuenta> {
    try {
      return await this.prisma.usuario.create({
        data: {
          correo: datos.correo,
          nombre: datos.nombre,
          hashClave: await cifrarClave(datos.clave),
        },
        select: { id: true, correo: true, nombre: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Ya existe una cuenta con ese correo');
      }
      throw error;
    }
  }

  async entrar(correo: string, clave: string): Promise<Cuenta> {
    const usuario = await this.prisma.usuario.findUnique({ where: { correo } });
    const correcta = await claveCorrecta(
      clave,
      usuario?.hashClave ?? (await this.señuelo),
    );
    if (!usuario || !correcta)
      throw new UnauthorizedException('Correo o clave incorrectos');
    return { id: usuario.id, correo: usuario.correo, nombre: usuario.nombre };
  }

  firmar(cuenta: Cuenta): Promise<string> {
    return this.jwt.signAsync({ sub: cuenta.id });
  }

  async cuenta(id: string): Promise<Cuenta> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: { id: true, correo: true, nombre: true },
    });
    if (!usuario) throw new UnauthorizedException();
    return usuario;
  }
}
