import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Igual que Next: .env.local tiene prioridad sobre .env.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` no necesita base de datos.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
