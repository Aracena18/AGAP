import { Module, type DynamicModule } from '@nestjs/common';
import { CONNECTED_MONEY, ConnectedMoneyController } from './connected-money.controller.js';
import type { ConnectedMoneyService } from './connected-money.service.js';
import { ORIGINATION, OriginationController } from './origination.controller.js';
import type { ServicingService } from './servicing.service.js';

@Module({})
export class ServicingModule {
  static forRoot(deps: { origination: ServicingService | null; connectedMoney: ConnectedMoneyService | null }): DynamicModule {
    return {
      module: ServicingModule,
      controllers: [OriginationController, ConnectedMoneyController],
      providers: [
        { provide: ORIGINATION, useValue: deps.origination },
        { provide: CONNECTED_MONEY, useValue: deps.connectedMoney },
      ],
    };
  }
}
