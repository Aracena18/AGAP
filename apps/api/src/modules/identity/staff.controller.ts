import { Body, Controller, Get, Inject, Param, Post, Query, Req } from '@nestjs/common';
import { expectedVersion } from '../../platform/commands.js';
import { requireStaffActor, type StaffRequest } from '../../http/request.js';
import type { StaffService } from './staff.service.js';

export const STAFF_SERVICE = Symbol('STAFF_SERVICE');

@Controller('staff')
export class StaffController {
  constructor(@Inject(STAFF_SERVICE) private readonly staff: StaffService) {}

  @Get()
  list(@Req() request: StaffRequest, @Query() query: unknown) {
    return this.staff.list(requireStaffActor(request), query);
  }

  @Post(':id/revocations')
  revoke(@Req() request: StaffRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.staff.revoke(requireStaffActor(request), id, body, expectedVersion(request.headers['if-match']), request.headers['idempotency-key']);
  }
}
