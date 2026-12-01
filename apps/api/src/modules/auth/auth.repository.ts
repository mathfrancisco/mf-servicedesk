import type { PrismaClient, User } from '@prisma/client';
import type { AuthUser, AuthUserRepository, Role } from './auth.types.js';

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    passwordHash: user.passwordHash,
    role: user.role as Role,
    active: user.active,
  };
}

export function createPrismaAuthUserRepository(prisma: PrismaClient): AuthUserRepository {
  return {
    async findByEmail(email) {
      const user = await prisma.user.findUnique({ where: { email } });
      return user ? toAuthUser(user) : null;
    },
    async findById(id) {
      const user = await prisma.user.findUnique({ where: { id } });
      return user ? toAuthUser(user) : null;
    },
  };
}
