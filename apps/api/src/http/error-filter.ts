import { randomUUID } from 'node:crypto';
import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../platform/errors.js';
import { LoginRateLimitError } from '../modules/identity/login-limit.js';
import type { StaffRequest } from './request.js';

@Catch()
export class ErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const request = host.switchToHttp().getRequest<StaffRequest>();
    const response = host.switchToHttp().getResponse<Response>();
    let safe = error instanceof ApiError ? error : new ApiError(500, 'server_error', 'The request could not be completed. Use the reference when contacting staff.');
    if (error instanceof ZodError) safe = new ApiError(422, 'validation_failed', 'Check the submitted fields.', error.issues.map(item => ({ path: item.path.join('.'), message: item.message })));
    else if (error instanceof HttpException) safe = new ApiError(error.getStatus(), error.getStatus() === 404 ? 'not_found' : 'request_failed', error.getStatus() === 404 ? 'This API endpoint is not available.' : 'The request could not be completed.');
    else if (error && typeof error === 'object' && 'code' in error && error.code === '23505') safe = new ApiError(409, 'reference_conflict', 'The reference cannot be used. Check the record or choose another reference.');
    else if (error && typeof error === 'object' && 'status' in error && error.status === 400) safe = new ApiError(400, 'invalid_json', 'Send a valid JSON object.');
    else if (error && typeof error === 'object' && 'status' in error && error.status === 413) safe = new ApiError(413, 'request_too_large', 'The submitted request exceeds the supported size.');
    if (safe.status >= 500) process.stderr.write(`${JSON.stringify({ level: 'error', code: safe.code, correlationId: request.correlationId })}\n`);
    if (safe instanceof LoginRateLimitError) response.setHeader('Retry-After', safe.retryAfterSeconds);
    response.status(safe.status).json({ error: { code: safe.code, message: safe.message, correlationId: request.correlationId ?? randomUUID(), ...(safe.fields ? { fields: safe.fields } : {}) } });
  }
}
