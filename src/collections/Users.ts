import { Forbidden, type CollectionBeforeLoginHook, type CollectionConfig } from 'payload'

import { hasAdminRole } from '../access/admin'
import type { User } from '../payload-types'

const RANKS = [
  'Rekrut',
  'Soldat',
  'Gefreiter',
  'Obergefreiter',
  'Korporal',
  'Wachtmeister',
  'Oberwachtmeister',
  'Feldweibel',
  'Hauptfeldweibel',
  'Leutnant',
  'Oberleutnant',
  'Hauptmann',
  'Major',
  'Oberstleutnant',
  'Oberst',
]

const blockPersonLogin: CollectionBeforeLoginHook<User> = ({ req, user }) => {
  if (user.role !== 'admin') throw new Forbidden(req.t)
  return user
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: {
    singular: { de: 'Person', en: 'User' },
    plural: { de: 'Personen', en: 'Users' },
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'role', 'rank', 'unit', 'email'],
    group: { de: 'Verwaltung', en: 'Administration' },
  },
  access: {
    admin: ({ req }) => hasAdminRole(req.user),
    create: async ({ req }) => {
      if (hasAdminRole(req.user)) return true

      const existing = await req.payload.count({
        collection: 'users',
        overrideAccess: true,
      })
      return existing.totalDocs === 0
    },
    delete: ({ req }) =>
      hasAdminRole(req.user)
        ? {
            role: { equals: 'person' },
          }
        : false,
    read: ({ req }) => hasAdminRole(req.user),
    update: ({ req }) => hasAdminRole(req.user),
    unlock: ({ req }) => hasAdminRole(req.user),
  },
  auth: {
    cookies: {
      sameSite: 'Lax',
      secure: process.env.NODE_ENV === 'production',
    },
    lockTime: 15 * 60 * 1000,
    maxLoginAttempts: 5,
    tokenExpiration: 8 * 60 * 60,
  },
  fields: [
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'person',
      saveToJWT: true,
      access: {
        create: () => false,
        update: () => false,
      },
      label: { de: 'Kontotyp', en: 'Account type' },
      options: [
        { label: { de: 'Administrator', en: 'Administrator' }, value: 'admin' },
        { label: { de: 'Person (kein Login)', en: 'Person (no login)' }, value: 'person' },
      ],
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: {
          de: 'Wird vom System verwaltet. Nur das festgelegte Betreiberkonto ist Administrator.',
          en: 'Managed by the system. Only the designated operator account is an administrator.',
        },
      },
    },
    {
      name: 'name',
      type: 'text',
      required: true,
      label: { de: 'Name', en: 'Name' },
    },
    {
      name: 'rank',
      type: 'select',
      label: { de: 'Grad', en: 'Rank' },
      options: RANKS.map((r) => ({ label: r, value: r })),
    },
    {
      name: 'unit',
      type: 'text',
      label: { de: 'Einheit', en: 'Unit' },
      admin: {
        placeholder: 'z.B. Pz Bat 12',
      },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        if (operation === 'create') {
          const existing = await req.payload.count({
            collection: 'users',
            overrideAccess: true,
          })
          data.role = existing.totalDocs === 0 ? 'admin' : 'person'
        } else if (operation === 'update') {
          // The single-operator role cannot be changed through REST, GraphQL or Admin UI.
          data.role = originalDoc?.role ?? 'person'
        }

        return data
      },
    ],
    beforeLogin: [blockPersonLogin],
  },
  versions: false,
}
