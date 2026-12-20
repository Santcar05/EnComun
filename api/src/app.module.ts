import { Module } from '@nestjs/common';
import { AcuerdosModule } from './acuerdos/acuerdos.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BienesModule } from './bienes/bienes.module.js';
import { LibroModule } from './libro/libro.module.js';
import { DecisionesModule } from './decisiones/decisiones.module.js';
import { DisputasModule } from './disputas/disputas.module.js';
import { InformeModule } from './informe/informe.module.js';
import { HealthModule } from './health/health.module.js';
import { VentasModule } from './ventas/ventas.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({ imports: [PrismaModule, AuthModule, BienesModule, LibroModule, DisputasModule, AcuerdosModule, DecisionesModule, VentasModule, InformeModule, HealthModule] })
export class AppModule {}
