import { Module, type DynamicModule } from '@nestjs/common';
import { ASSISTED_CHECK_INS, AssistedCheckInsController } from './assisted-check-ins.controller.js';
import type { AssistedCheckInsService } from './assisted-check-ins.service.js';
import { CHECK_IN_SUMMARY, CheckInSummaryController } from './check-in-summary.controller.js';
import { MONITORING, MonitoringController, SupportFollowUpController } from './monitoring.controller.js';
import type { MonitoringService } from './monitoring.service.js';
import type { CheckInSummaryService } from './support-expansion.service.js';

@Module({})
export class MonitoringModule {
  static forRoot(deps: {
    monitoring: MonitoringService;
    assistance: AssistedCheckInsService;
    checkInSummary: CheckInSummaryService;
  }): DynamicModule {
    return {
      module: MonitoringModule,
      controllers: [MonitoringController, SupportFollowUpController, CheckInSummaryController, AssistedCheckInsController],
      providers: [
        { provide: MONITORING, useValue: deps.monitoring },
        { provide: ASSISTED_CHECK_INS, useValue: deps.assistance },
        { provide: CHECK_IN_SUMMARY, useValue: deps.checkInSummary },
      ],
    };
  }
}
