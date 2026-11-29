import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { expectedVersion } from '../../platform/commands.js';
import { requireStaffActor, type StaffRequest } from '../../http/request.js';
import type { MembersService } from './members.service.js';

export const MEMBERS_SERVICE = Symbol('MEMBERS_SERVICE');

@Controller('members')
export class MembersController {
  constructor(@Inject(MEMBERS_SERVICE) private readonly members: MembersService) {}

  @Get()
  list(@Req() request: StaffRequest, @Query() query: unknown) {
    return this.members.list(requireStaffActor(request), query);
  }

  @Get(':id')
  get(@Req() request: StaffRequest, @Param('id') id: string) {
    return this.members.get(requireStaffActor(request), id);
  }

  @Post()
  create(@Req() request: StaffRequest, @Body() body: unknown) {
    return this.members.create(requireStaffActor(request), body, request.headers['idempotency-key']);
  }

  @Patch(':id')
  update(@Req() request: StaffRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.members.update(requireStaffActor(request), id, body, expectedVersion(request.headers['if-match']), request.headers['idempotency-key']);
  }
}
