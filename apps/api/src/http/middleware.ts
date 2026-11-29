import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Response } from 'express';
import helmet from 'helmet';
import type { Pool } from 'pg';
import { operations } from '../../../../packages/contracts/src/operations.js';
import type { Config } from '../platform/config.js';
import { ApiError } from '../platform/errors.js';
import { cookieValue, type IdentityService } from '../modules/identity/identity.service.js';
import { createPresentationSession } from '../modules/identity/local-presentation.js';
import { limitLoginRequest, LoginRateLimitError } from '../modules/identity/login-limit.js';
import { ErrorFilter } from './error-filter.js';
import type { StaffRequest } from './request.js';

const publicPaths = new Set([
  '/api/v1/health',
  '/api/v1/capabilities',
  '/api/v1/openapi.json',
  '/api/v1/auth/login',
  '/api/v1/auth/callback',
  '/api/v1/member/auth/login',
  '/api/v1/member/auth/callback',
]);

export function configureHttpPipeline(
  app: NestExpressApplication,
  deps: { config: Config; identity: IdentityService; identityDatabase: Pool },
) {
  const { config, identity, identityDatabase } = deps;
  app.set('trust proxy', false);
  app.use((request: StaffRequest, response: Response, next: NextFunction) => {
    request.correlationId = randomUUID();
    response.setHeader('X-Request-ID', request.correlationId);
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(helmet());
  app.useBodyParser('json', { limit: '32kb', strict: true });
  app.use(async (request: StaffRequest, response: Response, next: NextFunction) => {
    try {
      if (!publicPaths.has(request.path)) {
        const isMember = request.path.startsWith('/api/v1/member/');
        const cookieName = isMember ? 'agap_member_session' : 'agap_session';
        let token = cookieValue(request.headers.cookie, cookieName, config.LOCAL_PRESENTATION_MODE);
        const sessionRead = request.method === 'GET' && request.path === (isMember ? '/api/v1/member/session' : '/api/v1/session');
        if (config.LOCAL_PRESENTATION_MODE && sessionRead) {
          response.setHeader('X-AGAP-Presentation', 'true');
          if (request.headers.host !== new URL(config.PUBLIC_ORIGIN).host || request.headers.origin && request.headers.origin !== config.PUBLIC_ORIGIN || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress ?? '')) {
            throw new ApiError(403, 'presentation_origin_required', 'Open the local presentation address.');
          }
        }
        const authenticate = async () => {
          if (isMember) request.member = await identity.authenticateMember(token, request.correlationId);
          else request.staff = await identity.authenticate(token, request.correlationId);
        };
        try {
          await authenticate();
        } catch (error) {
          if (!(config.LOCAL_PRESENTATION_MODE && sessionRead && error instanceof ApiError && error.status === 401)) throw error;
          await limitLoginRequest(identityDatabase, config, request);
          token = await createPresentationSession(identityDatabase, config, isMember ? 'member' : 'staff');
          await authenticate();
          response.cookie(cookieName, token, { httpOnly: true, secure: false, sameSite: 'lax', path: isMember ? '/api/v1/member' : '/', maxAge: config.SESSION_TTL_SECONDS * 1000 });
        }
        if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
          identity.verifyCsrf(token!, request.headers['x-csrf-token'], request.headers.origin);
        }
      }
      const pending = operations.find(op => !op.implemented && op.method === request.method && new RegExp(`^/api/v1${op.path.replace(/\{\w+\}/g, '[^/]+')}$`).test(request.path));
      if (pending) throw new ApiError(501, 'module_not_available', `This operation is defined for ${pending.owner}'s module and has not been implemented.`);
      next();
    } catch (error) {
      // Middleware errors must use the same public shape as controller errors.
      const safe = error instanceof ApiError ? error : new ApiError(503, 'identity_unavailable', 'The sign-in service is temporarily unavailable.');
      if (safe instanceof LoginRateLimitError) response.setHeader('Retry-After', safe.retryAfterSeconds);
      response.status(safe.status).json({ error: { code: safe.code, message: safe.message, correlationId: request.correlationId } });
    }
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ErrorFilter());
  if (config.NODE_ENV !== 'test') app.enableShutdownHooks();
}
