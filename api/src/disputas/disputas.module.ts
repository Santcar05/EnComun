import { Module } from '@nestjs/common';
import { BienesModule } from '../bienes/bienes.module.js';
import { DisputasController } from './disputas.controller.js';
import { DisputasService } from './disputas.service.js';

@Module({
  imports: [BienesModule],
  controllers: [DisputasController],
  providers: [DisputasService],
})
export class DisputasModule {}
