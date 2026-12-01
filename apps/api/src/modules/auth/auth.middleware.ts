import jwt from 'jsonwebtoken';
import type { RequestHandler, Response } from 'express';
import { parseDurationSeconds } from '../../shared/duration.js';
import type { AuthConfig, AuthUser, AuthUserRepository, Role } from './auth.types.js';

export const sessionCookieName = 'mf_session';

function cookieOptions(config: AuthConfig) {
  return { httpOnly: true, sameSite: 'strict' as const, secure: config.cookieSecure ?? false, path: '/' };
}

export function setSessionCookie(response: Response, userId: number, config: AuthConfig) {
  const lifetimeSeconds = parseDurationSeconds(config.jwtExpiresIn ?? '8h');
  if (lifetimeSeconds === null) throw new Error('jwtExpiresIn inválido.');
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, { algorithm: 'HS256', expiresIn: lifetimeSeconds });
  // Cookie and JWT share one lifetime.
  response.cookie(sessionCookieName, token, { ...cookieOptions(config), maxAge: lifetimeSeconds * 1000 });
}

export function clearSessionCookie(response: Response, config: AuthConfig) {
  response.clearCookie(sessionCookieName, cookieOptions(config));
}

export type AuthenticatedLocals = { authUser?: AuthUser };

export function getAuthenticatedUser(response: Response): AuthUser | undefined {
  return (response.locals as AuthenticatedLocals).authUser;
}

function unauthenticated(response: Response, requestId: string) {
  response.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Autenticação necessária.', requestId } });
}

export function createAuthMiddleware(users: AuthUserRepository, config: AuthConfig) {
  const authenticate: RequestHandler = async (request, response, next) => {
    const token = request.cookies?.[sessionCookieName];
    if (typeof token !== 'string') {
      unauthenticated(response, request.requestId);
      return;
    }

    let userId: number;
    try {
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      if (typeof payload === 'string' || typeof payload.sub !== 'string' || !/^[1-9]\d{0,9}$/.test(payload.sub) || Number(payload.sub) > 2_147_483_647) {
        throw new Error('Invalid session payload');
      }
      userId = Number(payload.sub);
    } catch {
      unauthenticated(response, request.requestId);
      return;
    }

    try {
      const user = await users.findById(userId);
      if (!user || !user.active) {
        unauthenticated(response, request.requestId);
        return;
      }

      response.locals.authUser = user;
      next();
    } catch (error) {
      next(error);
    }
  };

  const requireRole = (...allowedRoles: Role[]): RequestHandler => (request, response, next) => {
    const user = getAuthenticatedUser(response);
    if (!user || !allowedRoles.includes(user.role)) {
      response.status(403).json({ error: { code: 'FORBIDDEN', message: 'Permissão insuficiente.', requestId: request.requestId } });
      return;
    }
    next();
  };

  return { authenticate, requireRole };
}

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string;
  }
}
