import { Module } from '@nestjs/common';
import { BienesModule } from '../bienes/bienes.module.js';
import { LibroController } from './libro.controller.js';
import { LibroService } from './libro.service.js';

@Module({
  imports: [BienesModule],
  controllers: [LibroController],
  providers: [LibroService],
  exports: [LibroService],
})
export class LibroModule {}
