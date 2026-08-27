import type { CollectionConfig } from 'payload'

import { adminOnly } from '../access/admin'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: {
    singular: { de: 'Medium', en: 'Media' },
    plural: { de: 'Medien', en: 'Media' },
  },
  admin: {
    group: { de: 'Verwaltung', en: 'Administration' },
  },
  access: {
    create: adminOnly,
    delete: adminOnly,
    read: adminOnly,
    update: adminOnly,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      label: { de: 'Alt-Text', en: 'Alt text' },
    },
  ],
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    pasteURL: false,
  },
}
