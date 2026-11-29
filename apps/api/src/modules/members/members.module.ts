import { Module, type DynamicModule } from '@nestjs/common';
import { MEMBERS_SERVICE, MembersController } from './members.controller.js';
import type { MembersService } from './members.service.js';

@Module({})
export class MembersModule {
  static forRoot(members: MembersService): DynamicModule {
    return {
      module: MembersModule,
      controllers: [MembersController],
      providers: [{ provide: MEMBERS_SERVICE, useValue: members }],
    };
  }
}
