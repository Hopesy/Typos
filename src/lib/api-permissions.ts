export const permissionGroups = {
  posts: ['read', 'read-private', 'create', 'update', 'publish', 'delete'],
  daily: ['read', 'create', 'update', 'delete'],
  moments: ['read', 'create', 'update', 'delete'],
  comments: ['read', 'reply', 'delete'],
  home: ['read', 'update'],
  analytics: ['read'],
} as const;

type Resource = keyof typeof permissionGroups;
export type Scope = { [K in Resource]: `${K}:${typeof permissionGroups[K][number]}` }[Resource];
export const scopes = Object.entries(permissionGroups).flatMap(([resource, actions]) =>
  actions.map(action => `${resource}:${action}` as Scope));

export type PostRange = 'own' | 'all';
export type Grants = { scopes: Scope[]; postRange: PostRange };
export const presets: Record<string, Grants> = {
  reader: { scopes: ['posts:read', 'daily:read', 'moments:read'], postRange: 'own' },
  writer: { scopes: ['posts:read', 'posts:create', 'posts:update'], postRange: 'own' },
  publisher: { scopes: ['posts:create', 'posts:publish'], postRange: 'own' },
  sync: { scopes: ['posts:read', 'posts:read-private', 'posts:create', 'posts:update', 'posts:publish'], postRange: 'own' },
  manager: { scopes: scopes.filter(s => /^(posts|daily|moments):/.test(s)), postRange: 'all' },
  analyst: { scopes: ['analytics:read'], postRange: 'own' },
};

export const defaultRateLimit = 60;
export const maxRateLimit = 600;
export const maxExpiryDays = 3650;
export const maxNameLength = 80;

export function validScopes(value: unknown): value is Scope[] {
  return Array.isArray(value) && value.length <= scopes.length && value.every(scope => scopes.includes(scope));
}

export type TokenInfo = Grants & {
  id: string;
  name: string;
  tokenPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  isLegacy: boolean;
  rateLimit: number;
};

export type TokenSummary = TokenInfo & { today: number };
export type TokenActivity = {
  events: { operation: string; target: string | null; status: number; createdAt: string }[];
  usage: { day: string; operation: string; status: number; calls: number }[];
};

export function tokenStatus(record: TokenInfo, now: number) {
  if (record.expiresAt && !(Date.parse(record.expiresAt.replace(' ', 'T') + 'Z') > now)) return 'expired';
  return record.isActive ? 'active' : 'paused';
}
