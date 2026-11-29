import { Module, type DynamicModule } from '@nestjs/common';
import { DECISIONS, DecisionsController, type DecisionServices } from './decisions.controller.js';

@Module({})
export class DecisionsModule {
  static forRoot(decisions: DecisionServices | null): DynamicModule {
    return {
      module: DecisionsModule,
      controllers: [DecisionsController],
      providers: [{ provide: DECISIONS, useValue: decisions }],
    };
  }
}
