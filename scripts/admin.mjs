import "dotenv/config"
import pg from "pg"
const email = process.argv[2]?.trim().toLowerCase()
if (!email) throw Error("Supply a registered email address.")
const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
try {
  const result = await client.query(
    `WITH promoted AS (
    UPDATE "User" SET role='ADMIN' WHERE email=$1 AND demo=false RETURNING id
  ) INSERT INTO "Audit" (id,"userId",action) SELECT gen_random_uuid()::text,id,'Administrator role granted by system operator' FROM promoted RETURNING "userId"`,
    [email],
  )
  if (!result.rowCount) throw Error("Account not found")
  console.log("Administrator granted.")
} finally {
  await client.end()
}
