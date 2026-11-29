import { Module, type DynamicModule } from '@nestjs/common';
import { WORKFLOW, WorkflowController, type WorkflowServices } from './workflow.controller.js';

@Module({})
export class EvidenceModule {
  static forRoot(workflow: WorkflowServices | null): DynamicModule {
    return {
      module: EvidenceModule,
      controllers: [WorkflowController],
      providers: [{ provide: WORKFLOW, useValue: workflow }],
    };
  }
}
