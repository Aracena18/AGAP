import type { Request } from 'express';
import { ApiError } from '../platform/errors.js';
import type { IdentityService } from '../modules/identity/identity.service.js';
import type { MemberRequest } from '../modules/member-portal/member.controller.js';

export interface StaffRequest extends Request, MemberRequest {
  staff?: Awaited<ReturnType<IdentityService['authenticate']>>;
}

export function requireStaffActor(request: StaffRequest) {
  if (!request.staff) throw new ApiError(401, 'authentication_required', 'Sign in to the staff workspace.');
  return request.staff.actor;
}
