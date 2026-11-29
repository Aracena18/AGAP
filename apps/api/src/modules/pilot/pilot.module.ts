import { Module, type DynamicModule } from '@nestjs/common';
import { PILOT, PilotController } from './pilot.controller.js';
import type { PilotService } from './pilot.service.js';

@Module({})
export class PilotModule {
  static forRoot(pilot: PilotService | null): DynamicModule {
    return {
      module: PilotModule,
      controllers: [PilotController],
      providers: [{ provide: PILOT, useValue: pilot }],
    };
  }
}
