import { Module, type DynamicModule } from '@nestjs/common';
import { APPLICATIONS_SERVICE, ApplicationsController } from './applications.controller.js';
import type { ApplicationsService } from './applications.service.js';

@Module({})
export class ApplicationsModule {
  static forRoot(applications: ApplicationsService): DynamicModule {
    return {
      module: ApplicationsModule,
      controllers: [ApplicationsController],
      providers: [{ provide: APPLICATIONS_SERVICE, useValue: applications }],
    };
  }
}
