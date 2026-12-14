import { execSync } from "node:child_process";

/** Aplica las migraciones a la base de datos de pruebas, si hay una. */
export default function setupDatabase() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.warn("\nSin TEST_DATABASE_URL: se omiten las pruebas de API.\n");
    return;
  }
  // Las pruebas vacían las tablas: nunca contra otra base.
  if (!new URL(url).pathname.includes("test")) {
    throw new Error("El nombre de TEST_DATABASE_URL debe contener 'test'.");
  }
  execSync("pnpm exec prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
