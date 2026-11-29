import { Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { Pool } from 'pg';
import { CONTRACT_VERSION } from '../../../../../packages/contracts/src/schemas.js';
import type { Config } from '../../platform/config.js';
import { ApiError } from '../../platform/errors.js';
import { requireStaffActor, type StaffRequest } from '../../http/request.js';
import { cookieValue, IdentityService, LoginRecoveryError } from './identity.service.js';
import { limitLoginRequest } from './login-limit.js';

export const AUTH_SERVICES = Symbol('AUTH_SERVICES');
export interface AuthServices {
  config: Config;
  identity: IdentityService;
  identityDatabase: Pool;
}

@Controller()
export class AuthController {
  constructor(@Inject(AUTH_SERVICES) private readonly services: AuthServices) {}

  @Get('auth/login')
  async login(@Req() request: StaffRequest, @Res() response: Response) {
    await limitLoginRequest(this.services.identityDatabase, this.services.config, request);
    const result = await this.services.identity.beginLogin('staff', request.query);
    response.cookie('agap_login', result.cookie, { httpOnly: true, secure: this.services.config.NODE_ENV === 'production', sameSite: 'lax', path: '/api/v1/auth', maxAge: 600_000 });
    response.redirect(302, result.url);
  }

  @Get('auth/callback')
  async callback(@Req() request: StaffRequest, @Res() response: Response) {
    const login = cookieValue(request.headers.cookie, 'agap_login');
    const previous = cookieValue(request.headers.cookie, 'agap_session', this.services.config.LOCAL_PRESENTATION_MODE);
    response.clearCookie('agap_login', { path: '/api/v1/auth', httpOnly: true, secure: this.services.config.NODE_ENV === 'production', sameSite: 'lax' });
    let result: Awaited<ReturnType<IdentityService['finishLogin']>>;
    try {
      result = await this.services.identity.finishLogin(login, new URL(request.originalUrl, this.services.config.PUBLIC_ORIGIN), previous);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const target = new URL(error instanceof LoginRecoveryError ? error.returnTo : '/staff', this.services.config.PUBLIC_ORIGIN);
      target.searchParams.set('signin', error.code === 'staff_access_required' ? 'access' : error.code === 'assurance_required' ? 'verification' : 'retry');
      if (error instanceof LoginRecoveryError && error.requireMfa) target.searchParams.set('assurance', 'mfa');
      response.redirect(302, `${this.services.config.PUBLIC_ORIGIN}/#${target.pathname}${target.search}${target.hash}`);
      return;
    }
    response.cookie('agap_session', result.token, { httpOnly: true, secure: this.services.config.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: this.services.config.SESSION_TTL_SECONDS * 1000 });
    response.redirect(302, `${this.services.config.PUBLIC_ORIGIN}/#${result.returnTo}`);
  }

  @Post('auth/logout')
  async logout(@Req() request: StaffRequest, @Res() response: Response) {
    await this.services.identity.logout(cookieValue(request.headers.cookie, 'agap_session', this.services.config.LOCAL_PRESENTATION_MODE)!);
    response.clearCookie('agap_session', { path: '/', httpOnly: true, secure: this.services.config.NODE_ENV === 'production', sameSite: 'lax' });
    response.status(200).json({ signedOut: true });
  }

  @Get('session')
  session(@Req() request: StaffRequest) {
    const current = requireStaffActor(request);
    return {
      user: { id: current.userId, displayName: request.staff!.displayName, organizationId: current.organizationId, branchIds: current.branchIds, branches: request.staff!.branches, roles: current.roles },
      csrfToken: request.staff!.csrfToken,
      expiresAt: request.staff!.expiresAt,
      privacyNoticeVersion: this.services.config.PRIVACY_NOTICE_VERSION,
      contractVersion: CONTRACT_VERSION,
      recordMode: this.services.config.EVIDENCE_RECORD_MODE,
      ...(this.services.config.FICTIONAL_PILOT_ENABLED ? { fictionalPilot: true } : {}),
      ...(this.services.config.CONNECTED_LENDING_ENABLED ? { connectedLending: true } : {}),
    };
  }
}
