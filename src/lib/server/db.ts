import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const global = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is missing.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/** Se crea al primer uso, para que compilar no exija una base de datos. */
export function db(): PrismaClient {
  return (global.prisma ??= createClient());
}
