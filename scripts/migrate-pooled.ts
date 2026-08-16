import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not configured.");

const databaseCa = readFileSync(path.join(process.cwd(), "prisma", "certs", "supabase-ca-2021.crt"), "utf8");
const client = new Client({ connectionString, ssl: { rejectUnauthorized: true, ca: databaseCa }, connectionTimeoutMillis: 15_000 });
const migrationsPath = path.join(process.cwd(), "prisma", "migrations");

async function main() {
  await client.connect();
  await client.query("SELECT pg_advisory_lock(72707369)");
  await client.query(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" VARCHAR(36) PRIMARY KEY NOT NULL,
      "checksum" VARCHAR(64) NOT NULL,
      "finished_at" TIMESTAMPTZ,
      "migration_name" VARCHAR(255) NOT NULL,
      "logs" TEXT,
      "rolled_back_at" TIMESTAMPTZ,
      "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    )
  `);

  const entries = (await readdir(migrationsPath, { withFileTypes: true }))
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort();
  const applied = await client.query<{ migration_name: string }>(`SELECT "migration_name" FROM "_prisma_migrations" WHERE "rolled_back_at" IS NULL`);
  const appliedNames = new Set(applied.rows.map(row => row.migration_name));

  for (const name of entries) {
    if (appliedNames.has(name)) continue;
    const sql = await readFile(path.join(migrationsPath, name, "migration.sql"), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(
        `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count") VALUES ($1, $2, now(), $3, 1)`,
        [randomUUID(), checksum, name],
      );
      await client.query("COMMIT");
      process.stdout.write(`Applied migration ${name}.\n`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  if (entries.every(name => appliedNames.has(name))) process.stdout.write("All migrations are already applied.\n");
}

main().catch(() => {
  process.stderr.write("Database migration: FAILED\n");
  process.exitCode = 1;
}).finally(async () => {
  await client.query("SELECT pg_advisory_unlock(72707369)").catch(() => undefined);
  await client.end().catch(() => undefined);
});
