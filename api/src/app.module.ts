import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { BienesModule } from './bienes/bienes.module.js';
import { LibroModule } from './libro/libro.module.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({ imports: [PrismaModule, AuthModule, BienesModule, LibroModule, HealthModule] })
export class AppModule {}
