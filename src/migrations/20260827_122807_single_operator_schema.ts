import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  const existingUsers = (await db.all(
    sql`SELECT \`id\`, \`email\` FROM \`users\` ORDER BY \`id\` ASC;`,
  )) as { email: string; id: number }[]

  let operatorID: number | null = null
  if (existingUsers.length > 0) {
    const operatorEmail = process.env.OPERATOR_EMAIL?.trim().toLowerCase()
    if (!operatorEmail) {
      throw new Error(
        'OPERATOR_EMAIL muss vor dieser Migration auf die bestehende Admin-E-Mail gesetzt sein.',
      )
    }

    const matches = existingUsers.filter((user) => user.email.toLowerCase() === operatorEmail)
    if (matches.length !== 1) {
      throw new Error(
        `OPERATOR_EMAIL stimmt nicht eindeutig mit einem bestehenden Konto überein (${existingUsers.length} Konto/Konten vorhanden).`,
      )
    }
    operatorID = matches[0].id
  }

  await db.run(sql`ALTER TABLE \`users\` ADD \`role\` text DEFAULT 'person' NOT NULL;`)

  // Existing installations are migrated to the single-operator model. Only the
  // explicitly configured operator is promoted; a public person record never is.
  await db.run(sql`UPDATE \`users\` SET \`role\` = 'person';`)
  if (operatorID !== null) {
    await db.run(sql`UPDATE \`users\` SET \`role\` = 'admin' WHERE \`id\` = ${operatorID};`)
  }

  // Persons are assignment targets, not login accounts. Revoke every old session
  // so the operator receives a fresh JWT, then invalidate all person credentials.
  await db.run(sql`DELETE FROM \`users_sessions\`;`)
  await db.run(sql`
    UPDATE \`users\`
    SET
      \`salt\` = NULL,
      \`hash\` = NULL,
      \`reset_password_token\` = NULL,
      \`reset_password_expiration\` = NULL,
      \`login_attempts\` = 0,
      \`lock_until\` = NULL
    WHERE \`role\` = 'person';
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`users\` DROP COLUMN \`role\`;`)
}
