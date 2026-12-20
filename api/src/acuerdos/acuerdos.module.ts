import { Module } from '@nestjs/common';
import { BienesModule } from '../bienes/bienes.module.js';
import { AcuerdosController } from './acuerdos.controller.js';
import { AcuerdosService } from './acuerdos.service.js';

@Module({
  imports: [BienesModule],
  controllers: [AcuerdosController],
  providers: [AcuerdosService],
})
export class AcuerdosModule {}
