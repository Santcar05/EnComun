import { Module } from '@nestjs/common';
import { BienesModule } from '../bienes/bienes.module.js';
import { InformeController } from './informe.controller.js';
import { InformeService } from './informe.service.js';

@Module({
  imports: [BienesModule],
  controllers: [InformeController],
  providers: [InformeService],
})
export class InformeModule {}
