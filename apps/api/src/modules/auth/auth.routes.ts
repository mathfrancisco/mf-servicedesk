import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { compare } from 'bcryptjs';
import { z } from 'zod';
import { clearSessionCookie, createAuthMiddleware, getAuthenticatedUser, setSessionCookie } from './auth.middleware.js';
import { toPublicUser, type AuthConfig, type AuthUserRepository } from './auth.types.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(1024),
}).strict();

// bcrypt cost 12, same as the seeded users; the plaintext is irrelevant and matches no account.
const dummyPasswordHash = '$2b$12$BJjr/OHXJQZDIvk8nPUTyOxNy0A2qzK9Qg3UkHVRdTpgdpS8HBB8K';

const genericCredentialsError = { code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha inválidos.' };

export function createAuthRoutes(users: AuthUserRepository, config: AuthConfig) {
  const routes = Router();
  const { authenticate } = createAuthMiddleware(users, config);
  const loginRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (request, response) => {
      response.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Muitas tentativas. Tente novamente mais tarde.', requestId: request.requestId } });
    },
  });

  routes.post('/login', loginRateLimit, async (request, response, next) => {
    const input = loginSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Dados de entrada inválidos.', requestId: request.requestId } });
      return;
    }

    try {
      const user = await users.findByEmail(input.data.email);
      // Unknown/inactive users still pay for one bcrypt comparison so timing does not reveal them.
      const passwordMatches = await compare(input.data.password, user?.active ? user.passwordHash : dummyPasswordHash);
      if (!user || !user.active || !passwordMatches) {
        response.status(401).json({ error: { ...genericCredentialsError, requestId: request.requestId } });
        return;
      }

      setSessionCookie(response, user.id, config);
      response.json({ data: toPublicUser(user) });
    } catch (error) {
      next(error);
    }
  });

  // The cookie is cleared before authenticating, so 401 and 500 responses drop it too.
  routes.post('/logout', (_request, response, next) => {
    clearSessionCookie(response, config);
    next();
  }, authenticate, (_request, response) => {
    response.status(204).end();
  });

  routes.get('/me', authenticate, (_request, response) => {
    response.json({ data: toPublicUser(getAuthenticatedUser(response)!) });
  });

  return routes;
}
