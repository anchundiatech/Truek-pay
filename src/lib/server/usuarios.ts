import "server-only";
import { getPrivyProfile, verifyToken } from "@/lib/auth/privy";
import type { User } from "@/generated/prisma/client";
import type { PerfilDto } from "@/lib/tipos";
import { db } from "./db";
import { ErrorApi } from "./errores";

/** Vuelve a leer la cuenta en Privy y la guarda. Crea el usuario si no existe. */
export async function syncUser(privyUserId: string): Promise<User> {
  const perfil = await getPrivyProfile(privyUserId);
  return db().user.upsert({
    where: { privyUserId },
    create: { privyUserId, ...perfil },
    update: perfil,
  });
}

function getBearerToken(peticion: Request) {
  return peticion.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
}

export async function requireUser(peticion: Request): Promise<User> {
  const valor = getBearerToken(peticion);
  if (!valor) throw new ErrorApi(401, "Inicia sesión para continuar.");
  const privyUserId = await verifyToken(valor);
  const usuario = await db().user.findUnique({ where: { privyUserId } });
  return usuario ?? syncUser(privyUserId);
}

/** Para rutas públicas que muestran algo más a quien tiene sesión. */
export async function getOptionalUser(peticion: Request): Promise<User | null> {
  if (!getBearerToken(peticion)) return null;
  return requireUser(peticion).catch(() => null);
}

export const toProfileDto = (u: User): PerfilDto => ({
  email: u.email,
  phone: u.phone,
  walletAddress: u.walletAddress,
  displayName: u.displayName,
  createdAt: u.createdAt.toISOString(),
});
