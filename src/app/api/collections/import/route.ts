import { importCollection } from "@/lib/server/colectas";
import { readBody, respond } from "@/lib/server/http";
import { requireUser } from "@/lib/server/usuarios";

export function POST(peticion: Request) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    return importCollection(usuario, await readBody(peticion));
  }, 201);
}
