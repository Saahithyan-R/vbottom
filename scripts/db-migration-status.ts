import "dotenv/config";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../lib/prisma";

async function main() {
  const migrations = await prisma.$queryRaw<Array<{ migration_name: string; applied: boolean }>>`
    SELECT migration_name, finished_at IS NOT NULL AND rolled_back_at IS NULL AS applied
    FROM _prisma_migrations
  `;
  const local = (await readdir(path.join(process.cwd(), "prisma", "migrations"), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const applied = new Set(migrations.filter((migration) => migration.applied).map((migration) => migration.migration_name));
  const pending = local.filter((migration) => !applied.has(migration));
  if (pending.length) throw new Error("Pending migrations exist.");
  process.stdout.write(`Migration status: OK (${local.length} applied, 0 pending)\n`);
}

main()
  .catch(() => {
    process.stderr.write("Migration status: FAILED\n");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
