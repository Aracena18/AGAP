import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { expectedVersion } from '../../platform/commands.js';
import { requireStaffActor, type StaffRequest } from '../../http/request.js';
import type { ApplicationsService } from './applications.service.js';

export const APPLICATIONS_SERVICE = Symbol('APPLICATIONS_SERVICE');

@Controller('applications')
export class ApplicationsController {
  constructor(@Inject(APPLICATIONS_SERVICE) private readonly applications: ApplicationsService) {}

  @Get()
  list(@Req() request: StaffRequest, @Query() query: unknown) {
    return this.applications.list(requireStaffActor(request), query);
  }

  @Get(':id')
  get(@Req() request: StaffRequest, @Param('id') id: string) {
    return this.applications.get(requireStaffActor(request), id);
  }

  @Post()
  create(@Req() request: StaffRequest, @Body() body: unknown) {
    return this.applications.create(requireStaffActor(request), body, request.headers['idempotency-key']);
  }

  @Patch(':id')
  update(@Req() request: StaffRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.applications.update(requireStaffActor(request), id, body, expectedVersion(request.headers['if-match']), request.headers['idempotency-key']);
  }

  @Post(':id/assignments')
  assign(@Req() request: StaffRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.applications.assign(requireStaffActor(request), id, body, expectedVersion(request.headers['if-match']), request.headers['idempotency-key']);
  }
}
