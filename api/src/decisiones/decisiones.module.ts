import { Module } from '@nestjs/common';
import { BienesModule } from '../bienes/bienes.module.js';
import { LibroModule } from '../libro/libro.module.js';
import { UsosController } from './usos.controller.js';
import { UsosService } from './usos.service.js';
import { VotacionesController } from './votaciones.controller.js';
import { VotacionesService } from './votaciones.service.js';

@Module({
  imports: [BienesModule, LibroModule],
  controllers: [VotacionesController, UsosController],
  providers: [VotacionesService, UsosService],
  exports: [VotacionesService],
})
export class DecisionesModule {}
