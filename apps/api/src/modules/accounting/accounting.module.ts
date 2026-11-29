import { Module, type DynamicModule } from '@nestjs/common';
import { RECONCILIATIONS, ReconciliationController } from './reconciliation.controller.js';
import type { ReconciliationService } from './reconciliation.service.js';
import { TRIAL_BALANCES, TrialBalanceController } from './trial-balance.controller.js';
import type { TrialBalanceService } from './trial-balance.service.js';

@Module({})
export class AccountingModule {
  static forRoot(deps: { reconciliations: ReconciliationService; trialBalances: TrialBalanceService }): DynamicModule {
    return {
      module: AccountingModule,
      controllers: [ReconciliationController, TrialBalanceController],
      providers: [
        { provide: RECONCILIATIONS, useValue: deps.reconciliations },
        { provide: TRIAL_BALANCES, useValue: deps.trialBalances },
      ],
    };
  }
}
