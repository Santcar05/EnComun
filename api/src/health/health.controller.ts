import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service.js';

@ApiTags('salud')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOkResponse({ description: 'La API y la base de datos responden' })
  @ApiServiceUnavailableResponse({
    description: 'La base de datos no responde',
  })
  async revisar(): Promise<{ estado: 'ok'; base: 'ok' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (error) {
      // El detalle queda en el registro; al cliente no se le expone nada interno.
      this.logger.error(
        'La base de datos no responde',
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException({
        estado: 'error',
        base: 'sin conexión',
      });
    }
    return { estado: 'ok', base: 'ok' };
  }
}
