import type { Access } from 'payload'

type UserWithRole = {
  collection?: string
  role?: string | null
}

export function hasAdminRole(user: unknown): boolean {
  if (!user || typeof user !== 'object') return false

  const candidate = user as UserWithRole
  return candidate.collection === 'users' && candidate.role === 'admin'
}

export const adminOnly: Access = ({ req }) => hasAdminRole(req.user)

