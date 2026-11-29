import { Module, type DynamicModule } from '@nestjs/common';
import { AUTH_SERVICES, AuthController, type AuthServices } from './auth.controller.js';
import { STAFF_SERVICE, StaffController } from './staff.controller.js';
import type { StaffService } from './staff.service.js';

@Module({})
export class IdentityModule {
  static forRoot(deps: AuthServices & { staff: StaffService }): DynamicModule {
    const { staff, ...auth } = deps;
    return {
      module: IdentityModule,
      controllers: [AuthController, StaffController],
      providers: [
        { provide: AUTH_SERVICES, useValue: auth },
        { provide: STAFF_SERVICE, useValue: staff },
      ],
    };
  }
}
