import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { de } from '@payloadcms/translations/languages/de'
import { en } from '@payloadcms/translations/languages/en'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Vehicles } from './collections/Vehicles'
import { Categories } from './collections/Categories'
import { Branding } from './globals/Branding'
import { healthEndpoint } from './endpoints/health'
import { resetEndpoint } from './endpoints/reset'
import { migrations } from './migrations'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)
const serverURL =
  process.env.SERVER_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://vt.apexai.ch' : 'http://localhost:3010')
const isProduction = process.env.NODE_ENV === 'production'

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      title: 'Fahrzeugverwaltung',
      titleSuffix: '— Schweizer Armee',
    },
    ...(isProduction
      ? {}
      : {
          components: {
            afterDashboard: ['/components/admin/ResetTool#ResetTool'],
          },
        }),
  },
  collections: [Vehicles, Categories, Users, Media],
  globals: [Branding],
  endpoints: isProduction ? [healthEndpoint] : [healthEndpoint, resetEndpoint],
  serverURL,
  cors: [serverURL],
  csrf: [serverURL],
  maxDepth: 2,
  upload: {
    abortOnLimit: true,
    limits: {
      fileSize: 5_000_000,
    },
  },
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: sqliteAdapter({
    busyTimeout: 5000,
    client: {
      url: process.env.DATABASE_URI || 'file:./saf-fleet.db',
    },
    prodMigrations: migrations,
    wal: true,
  }),
  sharp,
  i18n: {
    supportedLanguages: { de, en },
    fallbackLanguage: 'de',
  },
})
