import 'server-only'

import { headers as getHeaders } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@/payload.config'
import type { User } from '@/payload-types'

type AdminUser = User & { role: 'admin' }

export async function requireAdmin(): Promise<{
  payload: Awaited<ReturnType<typeof getPayload>>
  user: AdminUser
}> {
  const payload = await getPayload({ config: await config })
  const { user: tokenUser } = await payload.auth({
    headers: await getHeaders(),
    canSetHeaders: false,
  })

  if (!tokenUser || tokenUser.collection !== 'users') {
    redirect('/admin/login?redirect=%2F')
  }

  let currentUser: User
  try {
    // Reload the user so revoked access or a migrated role takes effect immediately,
    // even when an older session token does not contain the role yet.
    currentUser = await payload.findByID({
      collection: 'users',
      id: tokenUser.id,
      depth: 0,
      overrideAccess: true,
    })
  } catch {
    redirect('/admin/login?redirect=%2F')
  }

  if (currentUser.role !== 'admin') {
    redirect('/admin/login?redirect=%2F')
  }

  return { payload, user: currentUser as AdminUser }
}
