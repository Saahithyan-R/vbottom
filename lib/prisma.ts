import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { readFileSync } from "node:fs";
import path from "node:path";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const connectionString = process.env.DATABASE_URL;

if (!connectionString) throw new Error("DATABASE_URL is not configured.");

const databaseCa = readFileSync(path.join(process.cwd(), "prisma", "certs", "supabase-ca-2021.crt"), "utf8");
const adapter = new PrismaPg({ connectionString, ssl: { rejectUnauthorized: true, ca: databaseCa }, max: 5 });

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
