import { Module } from '@nestjs/common';
import {
  BienesController,
  InvitacionesController,
} from './bienes.controller.js';
import { BienesService } from './bienes.service.js';

@Module({
  controllers: [BienesController, InvitacionesController],
  providers: [BienesService],
  exports: [BienesService],
})
export class BienesModule {}
