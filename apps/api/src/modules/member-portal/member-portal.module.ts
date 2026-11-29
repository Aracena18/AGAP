import { Module, type DynamicModule } from '@nestjs/common';
import { MEMBER_PLATFORM, MemberController, type MemberServices } from './member.controller.js';

@Module({})
export class MemberPortalModule {
  static forRoot(services: MemberServices): DynamicModule {
    return {
      module: MemberPortalModule,
      controllers: [MemberController],
      providers: [{ provide: MEMBER_PLATFORM, useValue: services }],
    };
  }
}
