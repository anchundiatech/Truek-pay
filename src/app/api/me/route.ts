import { cambiosPerfil } from "@/lib/validacion";
import { db } from "@/lib/server/db";
import { readBody, respond } from "@/lib/server/http";
import { toProfileDto, requireUser, syncUser } from "@/lib/server/usuarios";

export function GET(peticion: Request) {
  return respond(async () => toProfileDto(await requireUser(peticion)));
}

/** Tras iniciar sesión: vuelve a leer correo y wallet desde Privy. */
export function POST(peticion: Request) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    return toProfileDto(await syncUser(usuario.privyUserId));
  });
}

export function PATCH(peticion: Request) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    const data = cambiosPerfil.parse(await readBody(peticion));
    return toProfileDto(
      await db().user.update({ where: { id: usuario.id }, data }),
    );
  });
}
