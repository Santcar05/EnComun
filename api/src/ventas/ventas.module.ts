import { Module } from '@nestjs/common';
import { BienesModule } from '../bienes/bienes.module.js';
import { DecisionesModule } from '../decisiones/decisiones.module.js';
import { LibroModule } from '../libro/libro.module.js';
import { ComprasController } from './compras.controller.js';
import { ComprasService } from './compras.service.js';
import { VentasController } from './ventas.controller.js';
import { VentasService } from './ventas.service.js';

@Module({
  imports: [BienesModule, LibroModule, DecisionesModule],
  controllers: [VentasController, ComprasController],
  providers: [VentasService, ComprasService],
})
export class VentasModule {}
