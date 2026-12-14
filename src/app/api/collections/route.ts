import { createCollection, listCollections } from "@/lib/server/colectas";
import { readBody, respond } from "@/lib/server/http";
import { requireUser } from "@/lib/server/usuarios";

export function GET(peticion: Request) {
  return respond(async () =>
    listCollections(await requireUser(peticion)),
  );
}

export function POST(peticion: Request) {
  return respond(async () => {
    const usuario = await requireUser(peticion);
    return createCollection(usuario, await readBody(peticion));
  }, 201);
}
