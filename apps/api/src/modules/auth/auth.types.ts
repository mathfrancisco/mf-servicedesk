export const roles = ['ADMIN', 'SUPPORT'] as const;

export type Role = (typeof roles)[number];

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  active: boolean;
};

export type PublicUser = Omit<AuthUser, 'passwordHash' | 'active'>;

export type AuthUserRepository = {
  findByEmail(email: string): Promise<AuthUser | null>;
  findById(id: number): Promise<AuthUser | null>;
};

export type AuthConfig = {
  jwtSecret: string;
  jwtExpiresIn?: string;
  appOrigin?: string;
  cookieSecure?: boolean;
};

export function toPublicUser(user: AuthUser): PublicUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
