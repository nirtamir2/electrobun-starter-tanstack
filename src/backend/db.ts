import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

const globalForPrisma = globalThis as typeof globalThis & {
  __deskraPgPool?: Pool;
  __deskraPrisma?: PrismaClient;
};

const pool =
  globalForPrisma.__deskraPgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
  });

export const prisma =
  globalForPrisma.__deskraPrisma ??
  new PrismaClient({
    adapter: new PrismaPg(pool),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__deskraPgPool = pool;
  globalForPrisma.__deskraPrisma = prisma;
}
