'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/auth'

export type ActionState = { ok: boolean; error?: string } | null

export async function assignVehicle(formData: FormData): Promise<void> {
  const id = String(formData.get('vehicleId'))
  const userId = String(formData.get('userId') || '')
  const reason = String(formData.get('reason') || '').trim()

  if (!userId) return

  const { payload, user } = await requireAdmin()
  await payload.update({
    collection: 'vehicles',
    id,
    data: {
      currentUser: Number(userId),
      currentReason: reason || null,
    },
    overrideAccess: false,
    user,
  })

  revalidatePath(`/fahrzeuge/${id}`)
  revalidatePath('/fahrzeuge')
  revalidatePath('/')
}

export async function releaseVehicle(formData: FormData): Promise<void> {
  const id = String(formData.get('vehicleId'))

  const { payload, user } = await requireAdmin()
  await payload.update({
    collection: 'vehicles',
    id,
    data: { currentUser: null },
    overrideAccess: false,
    user,
  })

  revalidatePath(`/fahrzeuge/${id}`)
  revalidatePath('/fahrzeuge')
  revalidatePath('/')
}

export async function setMaintenance(formData: FormData): Promise<void> {
  const id = String(formData.get('vehicleId'))
  const enable = String(formData.get('enable')) === 'true'

  const { payload, user } = await requireAdmin()
  await payload.update({
    collection: 'vehicles',
    id,
    data: { status: enable ? 'maintenance' : 'available' },
    overrideAccess: false,
    user,
  })

  revalidatePath(`/fahrzeuge/${id}`)
  revalidatePath('/fahrzeuge')
  revalidatePath('/')
}

export async function createUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const name = String(formData.get('name') || '').trim()
  const email = String(formData.get('email') || '').trim()
  const rank = String(formData.get('rank') || '').trim()
  const unit = String(formData.get('unit') || '').trim()

  if (!name || !email) {
    return { ok: false, error: 'Name und E-Mail sind erforderlich.' }
  }

  const { payload, user } = await requireAdmin()
  try {
    await payload.create({
      collection: 'users',
      data: {
        name,
        email,
        // Payload auth collections require a password. Persons never receive it
        // and are additionally blocked by the beforeLogin hook.
        password: randomBytes(32).toString('base64url'),
        role: 'person',
        ...(rank ? { rank: rank as never } : {}),
        ...(unit ? { unit } : {}),
      },
      overrideAccess: false,
      user,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter Fehler'
    if (/duplicate|unique|already/i.test(message)) {
      return { ok: false, error: 'Diese E-Mail-Adresse ist bereits registriert.' }
    }
    return { ok: false, error: message }
  }

  revalidatePath('/personen')
  return { ok: true }
}

export async function createVehicle(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const mNumber = String(formData.get('mNumber') || '').trim().toUpperCase()
  const name = String(formData.get('name') || '').trim()
  const category = String(formData.get('category') || '').trim()
  const notes = String(formData.get('notes') || '').trim()

  if (!mNumber || !name || !category) {
    return { ok: false, error: 'M-Nummer, Bezeichnung und Kategorie sind erforderlich.' }
  }
  if (!/^M-\d{4,7}$/.test(mNumber)) {
    return { ok: false, error: 'M-Nummer muss dem Format M-XXXXXX entsprechen (z.B. M-312321).' }
  }

  const { payload, user } = await requireAdmin()
  let createdId: number | string | undefined
  try {
    const doc = await payload.create({
      collection: 'vehicles',
      data: {
        mNumber,
        name,
        category: Number(category) as never,
        status: 'available',
        ...(notes ? { notes } : {}),
      },
      overrideAccess: false,
      user,
    })
    createdId = doc.id
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter Fehler'
    if (/duplicate|unique|already/i.test(message)) {
      return { ok: false, error: 'Diese M-Nummer existiert bereits.' }
    }
    return { ok: false, error: message }
  }

  revalidatePath('/fahrzeuge')
  revalidatePath('/')
  redirect(`/fahrzeuge/${createdId}`)
}
